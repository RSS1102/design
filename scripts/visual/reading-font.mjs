/** 朱雀正文/首页摘要的字体命中、回退与断点检查；截图与报告仅保存在本地。 */
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  applyTheme,
  launchChrome,
  navigate,
  openPage,
  preparePage,
  screenshot,
  scrollTo,
  settle,
} from './cdp.mjs'

const BASE = process.env.FOLIO_BASE_URL ?? 'http://127.0.0.1:3021'
const OUT = process.env.FOLIO_FONT_OUT ?? 'docs/audits/assets/zhuque-reading'
mkdirSync(OUT, { recursive: true })

async function fontAt(client, selector) {
  const { root } = await client.send('DOM.getDocument')
  const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector })
  assert(nodeId, `Missing element: ${selector}`)
  const { fonts } = await client.send('CSS.getPlatformFontsForNode', { nodeId })
  return fonts
}

const chrome = await launchChrome({ port: 9348 })
const results = []
try {
  const client = await openPage(chrome.port)
  await client.send('DOM.enable')
  await client.send('CSS.enable')
  for (const width of [1280, 820, 390]) {
    for (const theme of ['light', 'dark']) {
      for (const page of [
        { key: 'home', path: '/', selector: '[data-excerpt="summary"]' },
        { key: 'article', path: '/posts/essay/dorm-network', selector: '.prose--article > p' },
      ]) {
        await preparePage(client, { width, height: 960, theme })
        await navigate(client, BASE + page.path, 120000)
        await applyTheme(client, theme)
        await scrollTo(client, page.selector)
        await settle(client)
        const fonts = await fontAt(client, page.selector)
        assert(fonts.some((font) => /zhuque/i.test(font.familyName) && font.isCustomFont))
        let quoteFonts
        if (page.key === 'article') {
          quoteFonts = await fontAt(client, '.prose--article blockquote p')
          assert(quoteFonts.some((font) => /zhuque/i.test(font.familyName) && font.isCustomFont))
        }
        const titleFonts = await fontAt(client, page.key === 'home' ? '.article-row h3 a' : 'h1')
        assert(!titleFonts.some((font) => /zhuque/i.test(font.familyName)))
        const layout = await client.evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(page.selector)})
          const style = getComputedStyle(el)
          return {
            family: style.fontFamily, size: style.fontSize, lineHeight: style.lineHeight,
            overflow: document.documentElement.scrollWidth > innerWidth,
            rect: el.getBoundingClientRect().toJSON(),
          }
        })()`)
        assert.equal(layout.overflow, false, `${page.key} overflows at ${width}`)
        const name = `${page.key}-${width}-${theme}.png`
        writeFileSync(join(OUT, name), await screenshot(client))
        results.push({
          page: page.key,
          width,
          theme,
          fonts,
          quoteFonts,
          titleFonts,
          layout,
          screenshot: name,
        })
      }
    }
  }

  // Scope stays opt-in: the unmodified full Markdown specimen keeps its sans body.
  await navigate(client, BASE + '/visual-tests/markdown', 120000)
  await settle(client)
  const specimenFonts = await fontAt(client, '.prose > p')
  assert(!specimenFonts.some((font) => /zhuque/i.test(font.familyName)))
  results.push({ page: 'unscoped-markdown', fonts: specimenFonts })
  client.close()

  // Fresh tab and disabled cache exercise the actual missing-font path.
  const fallback = await openPage(chrome.port)
  await preparePage(fallback, { width: 390, height: 960, theme: 'light' })
  await fallback.send('DOM.enable')
  await fallback.send('CSS.enable')
  await fallback.send('Network.setCacheDisabled', { cacheDisabled: true })
  await fallback.send('Network.setBlockedURLs', { urls: ['*zhuque-fangsong*'] })
  await navigate(fallback, BASE + '/posts/essay/dorm-network', 120000)
  await scrollTo(fallback, '.prose--article > p')
  await settle(fallback)
  const fallbackFonts = await fontAt(fallback, '.prose--article > p')
  assert(fallbackFonts.some((font) => /Noto Serif SC/.test(font.familyName) && font.isCustomFont))
  assert(!fallbackFonts.some((font) => /zhuque/i.test(font.familyName)))
  results.push({ page: 'blocked-zhuque-fallback', fonts: fallbackFonts })
  writeFileSync(join(OUT, 'fallback-390.png'), await screenshot(fallback))
  fallback.close()
} finally {
  await chrome.close()
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(results, null, 2) + '\n')
}
console.log(`Verified ${results.length} cases; local evidence: ${OUT}`)
