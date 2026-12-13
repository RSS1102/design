/**
 * 首页垂直节奏测量（Vertical Rhythm）
 *
 * 量的是真实几何，不是类名：
 *   1. 首屏顶部间距：`<main>` 顶边到第一个 section 内容顶边的净空
 *      （区分 有 Hero / 经典 Personal Brand 两种布局）；
 *   2. 首页各 section 的实际间距：上一 section 内容底边 → 下一 section 内容顶边，
 *      以及分割线位置（区块用 `border-t`，量线的 y）；
 *   3. 最后一个 section 到 Footer 顶边的间距；
 *   4. Footer 内部：nav 的 padding-top / padding-bottom、inner 的 padding-bottom，
 *      以及 footer 底边到视口底边的净空（Dock / 贴底导航避让验证）；
 *   5. 滚到底时 footer 的最后一个可交互元素是否完整可见、有没有被浮标盖住。
 *
 * 有 / 无 Hero 的切换：本地代理改写 theme snippet 响应里的 `homepage.hero`，
 * 每个场景配一个指向代理的独立 dev server——不改用户正在跑的实例，不动后端。
 *
 * 输出：JSON（stdout 或 --json <path>），供修改前后对比。
 * 用法：node scripts/visual/home-rhythm.mjs [--json out.json]
 */

import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchChrome, navigate, openPage, preparePage, settle, sleep, waitUntil } from './cdp.mjs'

const BASE = process.env.FOLIO_BASE_URL ?? 'http://127.0.0.1:3000'
const jsonOut = process.argv.includes('--json')
  ? process.argv[process.argv.indexOf('--json') + 1]
  : null

const VIEWPORTS = [
  { w: 390, h: 844, name: 'mobile-390' },
  { w: 1024, h: 768, name: 'lg-1024' },
  { w: 1440, h: 900, name: 'pc-1440' },
]

const HERO_SNIPPET = {
  title: {
    template: [{ type: 'h1', text: 'Hello' }, { type: 'br' }, { type: 'span', text: 'Folio' }],
  },
  description: '垂直节奏验收用的临时 Hero。',
}

const PROBE = `(() => {
  const rect = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1),
             right: +r.right.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }
  }
  const cs = (el, prop) => (el ? getComputedStyle(el)[prop] : null)
  const q = (s) => document.querySelector(s)
  const main = q('#main')
  // 首页区块在 #main > .page-enter > Container 之下，不是 #main 直接子级；
  // 其它页面层级可能不同，向上找「直接子级里 section 最多的容器」兜底。
  const sectionCount = (el) => (el ? el.querySelectorAll(':scope > section').length : 0)
  let root = main
  let probe = main?.querySelector(':scope > *')
  while (probe) {
    if (sectionCount(probe) >= 2) { root = probe; break }
    probe = probe.querySelector(':scope > *')
  }
  const first = root?.querySelector('section')
  const sections = [...(root?.querySelectorAll(':scope > section') ?? [])]
  const footer = q('footer')
  const footerNav = q('.site-footer__nav')
  const inner = q('.site-footer__inner')
  const dock = q('.toolbar-dock')
  const nav = q('.site-nav .nav-card')

  // section 之间：上一个内容底 → 下一个内容顶（跨过 border/pt）
  const sectionGaps = []
  for (let i = 1; i < sections.length; i++) {
    const prev = sections[i - 1].getBoundingClientRect()
    const cur = sections[i].getBoundingClientRect()
    sectionGaps.push(+(cur.top - prev.bottom).toFixed(1))
  }

  const lastSection = sections[sections.length - 1]
  const lastToFooter = lastSection && footer
    ? +(footer.getBoundingClientRect().top - lastSection.getBoundingClientRect().bottom).toFixed(1)
    : null

  // 滚到底时：footer 内最靠下的可交互元素是否完整在视口内
  const interactive = [...(footer?.querySelectorAll('a, button') ?? [])].map((el) => el.getBoundingClientRect())
  const lowest = interactive.length ? Math.max(...interactive.map((r) => r.bottom)) : null
  const area = (a, b) => {
    if (!a || !b) return 0
    const w = Math.min(a.right ?? a.right, b.right) - Math.max(a.left ?? a.left, b.left)
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    return w > 0 && h > 0 ? +(w * h).toFixed(1) : 0
  }
  const coveredByNav = interactive.some((r) => area(r, nav?.getBoundingClientRect()) > 0)
  const coveredByDock = interactive.some((r) => area(r, dock?.getBoundingClientRect()) > 0)

  return {
    viewport: { w: innerWidth, h: innerHeight },
    scrollY: Math.round(scrollY),
    scrollHeight: document.documentElement.scrollHeight,
    heroKind: q('.hero-char') ? 'templated' : first ? 'classic-or-other' : null,
    firstSectionTop: rect(first),
    mainTop: rect(main),
    // 首屏顶部间距 = main 顶边 → 第一个 section 里第一个**内容元素**顶边
    // （section 自身带 pt，量盒顶边永远是 0，量不到留白）
    firstTopGap: (() => {
      const content = first?.querySelector(':scope > *')
      if (!content || !main) return null
      return +(content.getBoundingClientRect().top - main.getBoundingClientRect().top).toFixed(1)
    })(),
    sectionGaps,
    lastSectionToFooterTop: lastToFooter,
    footer: rect(footer),
    footerNav: rect(footerNav),
    footerNavPadding: footerNav ? { top: cs(footerNav, 'padding-top'), bottom: cs(footerNav, 'padding-bottom') } : null,
    footerInnerPadding: inner ? { top: cs(inner, 'padding-top'), bottom: cs(inner, 'padding-bottom') } : null,
    footerMarginTop: cs(footer, 'margin-top'),
    footerBottomToViewport: footer ? +(document.documentElement.scrollHeight - footer.getBoundingClientRect().bottom).toFixed(1) : null,
    lowestInteractiveToViewportBottom: lowest != null ? +(innerHeight - lowest).toFixed(1) : null,
    coveredByNav,
    coveredByDock,
    shellPaddingBottom: cs(q('.site-shell'), 'padding-bottom'),
  }
})()`

/**
 * 起一个本地代理，转发到真实后端，同时改写 theme snippet 的 `homepage.hero`。
 *
 * 为什么不选 CDP Fetch 拦截：首页数据在服务端渲染，snippet 由 Next 服务端
 * fetch，浏览器侧拦截赶不上首帧，实测拦不住。代理只改这一个响应，
 * 其余请求原样透传；每个场景配一个 `MX_SERVER_URL` 指向代理的独立 dev server。
 *
 * 后端对 YAML Snippet 返回的是 **已解析的 JSON 对象**（见 repository.ts 协议注释），
 * 所以直接在 JSON 上操作。
 */
function startProxy({ upstream, mutate }) {
  return new Promise((resolve, reject) => {
    const server = createServer(async (req, res) => {
      const target = new URL(req.url, upstream)
      try {
        const upstreamRes = await fetch(target, {
          headers: { accept: req.headers.accept ?? '*/*' },
        })
        const headers = {}
        for (const [k, v] of upstreamRes.headers) {
          if (!/^(transfer-encoding|connection)$/i.test(k)) headers[k] = v
        }
        let body = Buffer.from(await upstreamRes.arrayBuffer())
        if (target.pathname.includes('/snippets/theme/') && mutate) {
          try {
            const data = JSON.parse(body.toString('utf8'))
            if (data && typeof data === 'object') {
              mutate(data)
              body = Buffer.from(JSON.stringify(data))
              headers['content-length'] = String(body.length)
            }
          } catch {
            /* 非 JSON 原样透传 */
          }
        }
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

/**
 * 用给定 env 起一个独立 dev server（独立端口 + 独立 .next 缓存目录，不碰用户实例）。
 *
 * 缓存目录隔离靠 next.config.ts 的 `FOLIO_NEXT_DIST` 钩子：不设置时行为不变。
 */
async function startDevServer({ port, serverUrl, distName }) {
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const child = spawn('node_modules/.bin/next', ['dev', '--port', String(port)], {
    cwd: root,
    env: {
      ...process.env,
      MX_SERVER_URL: serverUrl,
      NEXT_TELEMETRY_DISABLED: '1',
      // next.config.ts 会把它拼成 `.next-<name>`（必须在应用目录内）
      FOLIO_NEXT_DIST: distName,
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

/** 找一个空闲端口（bind :0 再释放） */
function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

const results = []
const chrome = await launchChrome({ port: 9447 })

const UPSTREAM = process.env.FOLIO_UPSTREAM ?? 'https://api.miaoer.net'
const scenarios = []
for (const [mode, mutate] of [
  ['no-hero', (data) => delete data.homepage.hero],
  [
    'with-hero',
    (data) => {
      data.homepage.hero = HERO_SNIPPET
    },
  ],
  [
    'no-footer-nav',
    (data) => {
      delete data.homepage.hero
      data.footer.linkSections = []
    },
  ],
]) {
  const hero = mode === 'with-hero' ? HERO_SNIPPET : null
  const proxy = await startProxy({ upstream: UPSTREAM, mutate })
  const port = await freePort()
  const distName = `rhythm-${mode}`
  const dev = await startDevServer({ port, serverUrl: `http://127.0.0.1:${proxy.port}`, distName })
  scenarios.push({ mode, base: `http://127.0.0.1:${port}`, proxy, dev, distName })
}

try {
  for (const { mode, base } of scenarios) {
    for (const vp of VIEWPORTS) {
      const client = await openPage(chrome.port)
      await preparePage(client, { width: vp.w, height: vp.h, theme: 'light' })
      await navigate(client, base)
      await settle(client)

      // 滚到底再量 footer 遮挡关系
      await client.evaluate(`(() => {
        document.documentElement.style.scrollBehavior = 'auto'
        scrollTo(0, document.documentElement.scrollHeight)
      })()`)
      await sleep(400)
      const bottom = await client.evaluate(PROBE)

      // 回到顶部量首屏（rect 不受滚动影响的部分已在 bottom 里含 scrollY；
      // 间距类指标全是相对差值，滚动位置不影响）
      await client.evaluate(`scrollTo(0, 0)`)
      await sleep(200)
      const top = await client.evaluate(PROBE)

      results.push({
        mode,
        viewport: vp.name,
        top: {
          firstTopGap: top.firstTopGap,
          heroKind: top.heroKind,
          shellPaddingBottom: top.shellPaddingBottom,
        },
        sections: { gaps: top.sectionGaps, lastToFooter: top.lastSectionToFooterTop },
        footer: {
          navPadding: bottom.footerNavPadding,
          innerPadding: bottom.footerInnerPadding,
          marginTop: bottom.footerMarginTop,
        },
        dock: {
          coveredByNav: bottom.coveredByNav,
          coveredByDock: bottom.coveredByDock,
          lowestClearance: bottom.lowestInteractiveToViewportBottom,
          shellPaddingBottom: bottom.shellPaddingBottom,
          scrollYAtBottom: bottom.scrollY,
          scrollHeight: bottom.scrollHeight,
        },
      })
      console.error(`✓ ${mode} @ ${vp.name}`)
      client.close()
    }
  }
} finally {
  await chrome.close()
  const root = fileURLToPath(new URL('../../', import.meta.url))
  for (const { proxy, dev, distName } of scenarios) {
    dev?.kill('SIGKILL')
    proxy.server.close()
    // 清掉本场景的构建缓存（.next-rhythm-<mode>），不碰用户的 .next
    try {
      rmSync(join(root, `.next-${distName}`), { recursive: true, force: true })
    } catch {}
  }
}

const out = JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2)
if (jsonOut) writeFileSync(jsonOut, out)
else console.log(out)
