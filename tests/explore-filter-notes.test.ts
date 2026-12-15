import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { ROOT } from './helpers/design-tokens'

/**
 * 探索页归档便签守卫
 *
 * 背景：这套「便签顶部收进标签线、hover 向下抽出」的样式曾经被整体回退过一次
 * —— 文件回到 HEAD 的「完整露出」版本，但视觉验收时没人察觉，于是
 * 「测试全绿但代码没有改」的情况出现了。
 *
 * 这份测试守三件事：
 *   1. 便签确实收进去了（有负 margin + 遮线片）
 *   2. hover / focus 确实有抽出动画（transform 在 transition 列表里）
 *   3. 遮线片的高度 > 便签圆角半径（否则弧线切点会露在边界上）
 *
 * 数值不做硬比对，只校验「结构关系成立」——和 design-scale 的思路一致。
 */

const CSS_PATH = join(ROOT, 'src/features/explore/explore.css')
const css = readFileSync(CSS_PATH, 'utf8')

/**
 * 取某个选择器所在的声明块内容。
 * 选择器可能是多选择器组合（如 `:hover,\n:focus-visible {`），
 * 所以从选择器出现的位置往后找第一个 `{`，再配对到 `}`。
 */
const block = (selector: string): string => {
  const index = css.indexOf(selector)
  if (index === -1) return ''
  const open = css.indexOf('{', index)
  if (open === -1) return ''
  const close = css.indexOf('}', open)
  return close === -1 ? '' : css.slice(open + 1, close)
}

it('便签收进标签线：tools 有遮线片，filter 有负上边距', () => {
  const mask = block('.explore-tabs__tools::before')
  const filter = block('.explore-filter')
  expect(mask, '.explore-tabs__tools 缺少遮线片（::before）').not.toBe('')
  expect(filter, '.explore-filter 缺少负 margin-top（便签没有上移）').toMatch(
    /margin-top\s*:\s*calc\(\s*-1\s*\*\s*var\(--space-\d+\)\s*\)/,
  )
})

it('遮线片能盖住整个圆角：高度 ≥ 便签圆角半径', () => {
  const mask = block('.explore-tabs__tools::before')
  const option = block('.explore-filter__option')

  const maskHeight = mask.match(/height\s*:\s*var\(--space-(\d+)\)/)?.[1]
  const radiusToken = option.match(/border-radius\s*:\s*var\(--radius-(\w+)\)/)?.[1]
  const paddingTop = option.match(/padding\s*:\s*var\(--space-(\d+)\)/)?.[1]

  expect(maskHeight, '遮线片高度不是 space token').toBeDefined()
  expect(radiusToken, '便签圆角不是 radius token').toBeDefined()

  // --radius-md = 8px = --space-2；圆角越大需要的遮盖越高。
  // 这里只要求「遮盖高度 ≥ 圆角对应的 px」，用 space 档近似换算。
  const radiusPx = radiusToken === 'md' ? 8 : radiusToken === 'sm' ? 4 : 999
  expect(Number(maskHeight) * 4, `遮线片盖不住圆角（${radiusPx}px）`).toBeGreaterThanOrEqual(radiusPx)

  // 遮区不能碰到文字：上内边距必须大于遮盖高度
  expect(Number(paddingTop) * 4, '上内边距不足以容下遮盖区，会切到文字').toBeGreaterThan(
    Number(maskHeight) * 4,
  )
})

it('hover / focus 有抽出动画：transform 在 transition 列表中', () => {
  const option = block('.explore-filter__option')
  expect(option, '便签的 transition 里没有 transform（抽不出动画）').toMatch(
    /transition\s*:[^;]*transform[^;]*;/,
  )
  expect(option, '便签没有 transform 过渡时长').toMatch(/var\(--duration-(?:base|fast)\)/)
})

it('hover / focus 确实声明了位移（不只是过渡属性）', () => {
  const hoverBlock = block('.explore-filter__option:hover')
  expect(hoverBlock, 'hover 状态没有 transform（纸抽不出来）').toMatch(
    /transform\s*:\s*translateY\(/,
  )
})

it('reduced-motion 下关闭便签动画', () => {
  expect(css, '缺少 prefers-reduced-motion 降级').toContain('prefers-reduced-motion')
  const reduced = css.slice(css.indexOf('prefers-reduced-motion'))
  expect(reduced, 'reduced-motion 下仍保留便签 transition').toMatch(
    /\.explore-filter__option[\s\S]*?transition\s*:\s*none/,
  )
})
