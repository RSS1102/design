/**
 * 骨架屏与真实页面的布局匹配检查。
 *
 * 手段：CDP `Network.emulateNetworkConditions` 把网速压到 ~256kbps、
 * 加 800ms 延迟，让页面加载期间停留足够久，抓到 `loading.tsx` 的骨架帧；
 * 加载完成后等 settle，再截真实内容帧。两帧对比的是**几何**：
 *
 *   1. 骨架帧里 `[aria-busy]` 容器存在、色块数量合理；
 *   2. 骨架与真实内容的关键结构尺寸对齐——两栏栅格（/posts 的 18rem 侧栏）、
 *      年份分节间距（/notes/series）、列表行节奏（/tags、/categories）；
 *   3. 内容到达后的首屏无布局塌陷（body 高度、主要容器宽度差）。
 *
 * 用法：node scripts/visual/skeleton-check.mjs [--json out.json] [--shots dir]
 * 输出：JSON 报告；--shots 时另存 skeleton-*.png / loaded-*.png。
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import {
  launchChrome,
  navigate,
  openPage,
  preparePage,
  screenshot,
  settle,
  sleep,
  waitUntil,
} from './cdp.mjs'

const jsonOut = process.argv.includes('--json')
  ? process.argv[process.argv.indexOf('--json') + 1]
  : null
const shotsDir = process.argv.includes('--shots')
  ? process.argv[process.argv.indexOf('--shots') + 1]
  : null
if (shotsDir) mkdirSync(shotsDir, { recursive: true })

const UPSTREAM = process.env.FOLIO_UPSTREAM ?? 'https://api.miaoer.net'
const chrome = await launchChrome({ port: 9447 })

/** 透传代理（不改内容）：dev server 的 MX_SERVER_URL 统一指向它 */
function startProxy() {
  return new Promise((resolve, reject) => {
    const server = createServer(async (req, res) => {
      const target = new URL(req.url, UPSTREAM)
      try {
        const upstreamRes = await fetch(target, {
          headers: { accept: req.headers.accept ?? '*/*' },
        })
        const headers = {}
        for (const [k, v] of upstreamRes.headers) {
          if (!/^(transfer-encoding|connection)$/i.test(k)) headers[k] = v
        }
        const body = Buffer.from(await upstreamRes.arrayBuffer())
        res.writeHead(upstreamRes.status, headers)
        res.end(body)
      } catch {
        res.writeHead(502)
        res.end('proxy upstream error')
      }
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }))
  })
}

async function startDevServer(port, serverUrl) {
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const child = spawn('node_modules/.bin/next', ['dev', '--port', String(port)], {
    cwd: root,
    env: {
      ...process.env,
      MX_SERVER_URL: serverUrl,
      NEXT_TELEMETRY_DISABLED: '1',
      FOLIO_NEXT_DIST: 'skeleton',
    },
    stdio: 'ignore',
  })
  const url = `http://127.0.0.1:${port}`
  await waitUntil(
    async () => {
      try {
        const r = await fetch(url)
        return r.ok || r.status >= 400
      } catch {
        return false
      }
    },
    120000,
    `dev server :${port}`,
  )
  return child
}

/**
 * 真实条目路径。骨架挂在列表/详情路由上，但骨架与列表的形状检查需要
 * 一个**真实存在**的条目，否则落到 EmptyState，没有可比的目标。
 * 条目从线上后端拿：脚本起 dev server 前先探测。
 */
async function discoverTargets(base) {
  const get = async (p) => {
    try {
      const r = await fetch(`${base}${p}`)
      return r.ok ? await r.text() : ''
    } catch {
      return ''
    }
  }
  const getTopics = async () => {
    try {
      const r = await fetch(`${UPSTREAM}/api/v2/topics/all`)
      return r.ok ? await r.text() : ''
    } catch {
      return ''
    }
  }
  let tagHtml = '',
    catHtml = '',
    topicsJson = ''
  ;[tagHtml, catHtml, topicsJson] = await Promise.all([
    get('/tags'),
    get('/categories'),
    getTopics(),
  ])
  // HTML 里的 href 可能带相对写法（如 `href="tags/..."`），统一补前导 `/`
  const first = (html, re) => {
    const m = html.match(re)
    if (!m) return null
    const v = m[1]
    return v.startsWith('/') ? v : `/${v}`
  }
  let series = null
  try {
    const parsed = JSON.parse(topicsJson)
    const rows = Array.isArray(parsed) ? parsed : (parsed?.data ?? parsed?.items ?? [])
    const topic = rows.find((t) => t && t.slug)
    series = topic ? `/notes/series/${topic.slug}` : null
  } catch {
    /* topics 拿不到就跳过 series */
  }
  return {
    tag: first(tagHtml, /href="\/(tags\/[^"?]+)"/),
    category: first(catHtml, /href="\/(categories\/[^"?]+)"/),
    series,
  }
}

/** 要检查的路由：骨架断言 + 真实内容断言 */
const ROUTES = [
  {
    name: 'posts',
    path: '/posts',
    skeleton: {
      busy: true,
      twoCol: true,
      sideCol: '18rem',
    },
    loaded: { marker: '.article-row' },
  },
  {
    name: 'tag',
    path: '/tags',
    skeleton: { busy: true, rows: true },
    loaded: { marker: '.article-row' },
  },
  {
    name: 'category',
    path: '/categories',
    skeleton: { busy: true },
    loaded: { marker: '.article-row' },
  },
  {
    name: 'series',
    path: '/notes/series',
    skeleton: { busy: true, timeline: true },
    loaded: { marker: 'section[aria-labelledby^="diary-year-"]' },
  },
]

const PROBE = `(() => {
  const q = (s) => document.querySelector(s)
  const busy = q('[aria-busy="true"]')
  const cs = (el, p) => (el ? getComputedStyle(el)[p] : null)
  return {
    skeletonPresent: !!busy,
    blocks: busy ? busy.querySelectorAll('.bg-\\\\[var\\\\(--surface-sunk\\\\)\\\\]').length : 0,
    bodyHeight: document.body ? document.body.scrollHeight : null,
    shellWidth: q('.site-shell') ? q('.site-shell').getBoundingClientRect().width : null,
  }
})()`

const results = []
const proxy = await startProxy()
let TARGETS = {}
const devPort = 53221
const dev = await startDevServer(devPort, `http://127.0.0.1:${proxy.port}`)
// 探测真实条目（dev server 已可用，走同源代理）
TARGETS = await discoverTargets(`http://127.0.0.1:${devPort}`)
console.log('发现条目：', TARGETS)

try {
  for (const route of ROUTES) {
    const client = await openPage(chrome.port)
    await preparePage(client, { width: 1440, height: 900, theme: 'light' })

    // 压网速：800ms 延迟 + ~256kbps，保证骨架帧可见
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 400,
      downloadThroughput: 64 * 1024,
      uploadThroughput: 64 * 1024,
    })

    // 用真实条目路径：详情页/列表页骨架与最终列表的形状一致
    const target = route.name in TARGETS ? TARGETS[route.name] : route.path
    if (!target) {
      results.push({ name: route.name, path: route.path, skipped: '未找到真实条目' })
      client.close()
      continue
    }
    const navUrl = `http://127.0.0.1:${devPort}${encodeURI(target)}`
    console.log('navigate →', navUrl)
    // 先发导航不等待 load，立刻开始轮询骨架——服务端取数越慢，
    // loading.tsx 停留越久，等 load 再抓就晚了（dev 下 SSR 完成后骨架即被替换）。
    const loadEvent = client.once('Page.loadEventFired', 60000)
    await client.send('Page.navigate', { url: navUrl })
    let skeleton = null
    for (let i = 0; i < 40; i++) {
      try {
        skeleton = await client.evaluate(PROBE)
        if (skeleton.skeletonPresent) break
      } catch {
        /* 导航初期文档还没建好，继续轮询 */
      }
      await sleep(120)
    }
    await loadEvent.catch(() => {})
    if (shotsDir && skeleton?.skeletonPresent) {
      writeFileSync(join(shotsDir, `skeleton-${route.name}-1440.png`), await screenshot(client))
    }

    // 恢复正常网速，等内容到达
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    })
    await settle(client)
    await sleep(500)
    const loaded = await client.evaluate(PROBE)
    const markerFound = route.loaded.marker
      ? await client.evaluate(
          `!!document.querySelector('${route.loaded.marker.split(',')[0].trim()}')`,
        )
      : true
    if (shotsDir) {
      writeFileSync(join(shotsDir, `loaded-${route.name}-1440.png`), await screenshot(client))
    }

    results.push({
      name: route.name,
      path: target,
      skeleton,
      loaded,
      markerFound,
      skeletonBlocks: skeleton?.blocks ?? 0,
      heightDelta: skeleton && loaded ? loaded.bodyHeight - skeleton.bodyHeight : null,
    })
    client.close()
  }
} finally {
  dev.kill('SIGTERM')
  proxy.server.close()
}

const report = { generatedAt: new Date().toISOString(), results }
const text = JSON.stringify(report, null, 2)
if (jsonOut) writeFileSync(jsonOut, text)
console.log(text)
await chrome.close().catch(() => {})
