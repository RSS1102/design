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
  settle,
} from './cdp.mjs'

const base = process.env.FOLIO_BASE_URL ?? 'http://127.0.0.1:3035'
const out = 'docs/audits/assets/reading-size'
mkdirSync(out, { recursive: true })
const chrome = await launchChrome({ port: 9354 })
const results = []
try {
  const c = await openPage(chrome.port)
  const url = base + '/posts/essay/dorm-network'
  const inspect = () =>
    c.evaluate(`(() => {
   const style = s => getComputedStyle(document.querySelector(s))
   const input=document.querySelector('[name=reading-size]:checked')
   const prose=style('.prose--article > p')
   return {size:input?.value, visible:input && getComputedStyle(input).visibility, font:prose.fontSize, leading:prose.lineHeight,
     quote:style('.prose--article blockquote p').fontSize,
     heading:style('.prose--article h2').fontSize,
     title:style('h1').fontSize,
     overflow:document.documentElement.scrollWidth>innerWidth}
 })()`)
  for (const width of [390, 820, 1280]) {
    for (const theme of ['light', 'dark']) {
      await preparePage(c, { width, height: 960, theme })
      await navigate(c, url, 120000)
      await applyTheme(c, theme)
      await settle(c)
      const initial = await inspect()
      assert.equal(initial.size, results.length ? 'large' : 'medium')
      await c.evaluate("document.querySelector('[name=reading-size][value=small]').click()")
      await c.evaluate("document.querySelector('[name=reading-size]:checked').focus()")
      for (const [size, px] of Object.entries({
        small: 15,
        medium: width < 640 ? 16 : 17,
        large: width < 640 ? 18 : 19,
      })) {
        if (size !== 'small') {
          for (const type of ['keyDown', 'keyUp'])
            await c.send('Input.dispatchKeyEvent', {
              type,
              key: 'ArrowRight',
              code: 'ArrowRight',
              windowsVirtualKeyCode: 39,
            })
        }
        await settle(c)
        const state = await inspect()
        assert.equal(state.size, size)
        assert.equal(state.visible, 'visible')
        assert.equal(state.leading, px * (size === 'large' ? 1.75 : 1.8) + 'px')
        assert.equal(state.font, px + 'px')
        assert.equal(state.quote, state.font)
        assert.equal(state.heading, px * 1.375 + 'px')
        assert.equal(state.title, initial.title)
        assert.equal(state.overflow, false)
        results.push({ width, theme, ...state })
        writeFileSync(join(out, `${width}-${theme}-${size}.png`), await screenshot(c))
      }
    }
  }
  c.close()
} finally {
  await chrome.close()
  writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 2))
}
console.log('Verified', results.length, 'reading layouts')
