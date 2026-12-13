/**
 * Markdown 真实 DOM ↔ CSS 选择器契约
 *
 * 这里检查的不是「某个字符串存在」，而是两条可证伪的对应关系：
 *   正向 —— 渲染器/增强组件真实产出的类名，样式表里必须有能命中的选择器；
 *   反向 —— 样式表里的 md-* 类，必须能在渲染器或增强组件里找到生产者。
 *
 * 边界：这是静态契约检查。CSS 优先级、color-mix()/backdrop-filter 的最终计算样式、
 * 亮暗主题下的实际观感仍需浏览器截图验收，本文件不声称覆盖那部分。
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { renderMarkdown } from '@/lib/content/markdown'
import { SRC, contrast, normalizeEol, palette, stripCssComments } from './helpers/design-tokens'

const STYLES = join(SRC, 'design-system/styles')
const STYLE_FILES = [
  'prose.css',
  'media.css',
  'containers.css',
  'footnotes.css',
  'mentions.css',
  'material.css',
] as const

/**
 * 去掉注释后的样式原文；注释里的说明文字不得参与选择器判定。
 *
 * 这里同时把 CRLF 归一成 LF：本文件多处用 `'.md-callout,\n.md-banner'` 这样带换行的
 * 选择器去 `indexOf`。仓库存 LF、`core.autocrlf=true` 的 Windows 检出是 CRLF，不归一的话
 * 这些断言在 Windows 上恒 miss —— 报「样式里找不到某选择器」，而它其实就在那儿。
 */
const cssText = new Map<string, string>(
  STYLE_FILES.map((name) => [
    name,
    normalizeEol(stripCssComments(readFileSync(join(STYLES, name), 'utf8'))),
  ]),
)
const allCss = [...cssText.values()].join('\n')

/** 取出 CSS 里每条规则的选择器部分（跳过 @media / @keyframes 头部与声明块） */
function selectorsIn(css: string): string[] {
  const result: string[] = []
  let buffer = ''
  for (const char of css) {
    if (char === '{') {
      const candidate = buffer.trim()
      if (candidate && !candidate.startsWith('@')) result.push(candidate)
      buffer = ''
    } else if (char === '}') {
      buffer = ''
    } else {
      buffer += char
    }
  }
  return result
}

function classNamesInSelector(selector: string): string[] {
  return [...selector.matchAll(/\.(-?[a-zA-Z_][a-zA-Z0-9_-]*)/g)].map((match) => match[1])
}

function classesInCss(css: string): Set<string> {
  const result = new Set<string>()
  for (const selector of selectorsIn(css)) {
    for (const name of classNamesInSelector(selector)) result.add(name)
  }
  return result
}

function classesInHtml(html: string): Set<string> {
  const result = new Set<string>()
  for (const match of html.matchAll(/\bclass="([^"]*)"/g)) {
    for (const token of match[1].split(/\s+/)) if (token) result.add(token)
  }
  return result
}

/**
 * 取某个精确选择器的声明块，用于验证属性确实挂在该组件上。
 *
 * 入参选择器也过一遍行尾归一：调用方写的是 `'.md-callout,\n.md-banner'` 这种
 * 源码形态，在 CRLF 文件上用编辑器复制过来的可能是 `\r\n`，两边必须先对齐。
 */
function declarationsFor(css: string, selector: string): string | null {
  const head = `${normalizeEol(selector)} {`
  const at = css.indexOf(head)
  if (at < 0) return null
  const open = css.indexOf('{', at)
  const close = css.indexOf('}', open)
  return close < 0 ? null : css.slice(open + 1, close)
}

/** 渲染器 + 客户端增强组件的全部源码，作为「类名生产者」的证据 */
let producerSource = ''
for (const dir of [join(SRC, 'lib/content'), join(SRC, 'components/markdown')]) {
  for (const file of readdirSync(dir)) {
    const full = join(dir, file)
    if (statSync(full).isFile()) producerSource += `${readFileSync(full, 'utf8')}\n`
  }
}

const MARKDOWN_SAMPLES = [
  '这里 ||隐藏内容|| 结尾',
  '::: info 标题\n正文\n:::',
  '::: warning 注意\n正文\n:::',
  '::: banner{info}\n通栏提示\n:::',
  '::: details 概要\n- 一\n- 二\n:::',
  '> [!NOTE]\n> 正文',
  '联系 [Innei]{GH@Innei} 谢谢',
  '::: gallery\n![一](https://a.test/1.webp)\n:::',
  '::: carousel\n![一](https://a.test/1.webp)\n:::',
  '![普通图](https://a.test/x.webp)',
]

const CORE_CLASSES = [
  'md-spoiler',
  'md-callout',
  'md-banner',
  'md-details',
  'md-gallery',
  'md-mention',
] as const

const produced = new Set<string>()
const allSelectors = selectorsIn(allCss)
const styledClasses = classesInCss(allCss)

beforeAll(async () => {
  for (const sample of MARKDOWN_SAMPLES) {
    const { html } = await renderMarkdown(sample)
    for (const name of classesInHtml(html)) produced.add(name)
  }
})

describe('Markdown 真实 DOM 与 CSS 选择器契约', () => {
  it('样例确实渲染出各扩展块，避免空跑导致假通过', () => {
    for (const name of CORE_CLASSES) {
      expect(produced.has(name), `渲染样例没有产出 ${name}，请检查语法是否已变更`).toBe(true)
    }
  })

  it('渲染器产出的扩展基础类都能被样式选择器命中', () => {
    const coreFromDom = [...produced].filter(
      (name) => name.startsWith('md-') && !name.includes('__') && !name.includes('--'),
    )
    const missing = coreFromDom.filter((name) => !styledClasses.has(name))
    expect(missing, `以下真实类名在样式表中没有选择器:\n${missing.join('\n')}`).toEqual([])
  })

  it('已确认失效的旧规则不再出现在任何样式选择器里', () => {
    // 注释里保留了历史说明，因此这里只检查剥离注释后的选择器文本
    const legacy = allSelectors.filter((selector) =>
      /(?:^|\s)\.prose\s+\.(?:spoiler|callout)\b|\.spoiler\.is-revealed|\.is-revealed\b/.test(
        selector,
      ),
    )
    expect(legacy, `仍存在无法命中真实 DOM 的旧规则:\n${legacy.join('\n')}`).toEqual([])

    // 裸类名同样不允许：Renderer 只输出 md-* 前缀
    expect(styledClasses.has('spoiler')).toBe(false)
    expect(styledClasses.has('callout')).toBe(false)
    expect(styledClasses.has('is-revealed')).toBe(false)
  })

  it('扩展块样式只有一份实现，且 Spoiler 渐进增强状态机完整', () => {
    const containers = cssText.get('containers.css') as string
    const prose = cssText.get('prose.css') as string
    const containerClasses = classesInCss(containers)

    for (const name of ['md-spoiler', 'md-callout', 'md-banner', 'md-details']) {
      expect(containerClasses.has(name), `containers.css 缺少 ${name} 规则`).toBe(true)
    }
    expect(classesInCss(prose).has('md-spoiler'), 'prose.css 不应重复实现扩展块').toBe(false)
    expect(classesInCss(prose).has('md-callout'), 'prose.css 不应重复实现扩展块').toBe(false)

    for (const state of ["[data-spoiler-ready='true']", "[data-revealed='true']"]) {
      expect(containers, `Spoiler 状态机选择器缺失: ${state}`).toContain(state)
    }
  })

  it('Callout 文字色与装饰色分离：标题不取描边色', () => {
    const containers = cssText.get('containers.css') as string
    const title = declarationsFor(containers, '.md-callout__title')

    expect(title, '找不到 .md-callout__title 声明块').not.toBeNull()
    expect(title, '标题色必须走 --notice-ink').toContain('var(--notice-ink)')
    expect(title, '标题色不得回退到装饰色 --notice-tone（4D-1 的 1.5:1 事故）').not.toContain(
      'var(--notice-tone)',
    )

    // 五种语气（中性 + info / success / warning / error）都必须同时定义 tone 与 ink
    for (const token of ['--notice-tone', '--notice-ink']) {
      const declared = (containers.match(new RegExp(`${token}:`, 'g')) ?? []).length
      expect(declared, `${token} 应声明 5 次（中性 + 4 种功能色）`).toBe(5)
    }

    const neutral = declarationsFor(containers, '.md-callout,\n.md-banner')
    expect(neutral, '找不到中性提示的类型映射').not.toBeNull()
    expect(neutral, '中性提示的描边保持边框色').toContain('--notice-tone: var(--edge-strong)')
    expect(neutral, '中性提示的标题必须用正文墨色').toContain('--notice-ink: var(--text-primary)')
  })

  it('表格对齐：单元格不写 text-align，对齐交给 align 属性', async () => {
    const prose = cssText.get('prose.css') as string
    const cells = declarationsFor(prose, '.prose :is(th, td)')

    expect(cells, '找不到 .prose :is(th, td) 声明块').not.toBeNull()
    // 作者样式里的 text-align 会压过浏览器对 align 属性的默认样式，
    // 把 GFM 的居中 / 右对齐整列压平成左对齐。
    expect(cells, 'th / td 不得声明 text-align，否则会压平 align 属性').not.toContain('text-align')

    // 数字列的对齐增强：只按 align 属性挂 tabular-nums，不按内容猜列
    const numeric = declarationsFor(
      prose,
      ".prose :is(td, th):is([align='right'], [align='center'])",
    )
    expect(numeric, '数字列的对齐增强选择器缺失').not.toBeNull()
    expect(numeric, '对齐列应使用 tabular-nums').toContain('tabular-nums')

    // 渲染链路：对齐语法真实产出 align 属性（sanitize 白名单放行），
    // 未写对齐的列不产出属性——浏览器默认即左对齐。
    const { html } = await renderMarkdown(
      '| 左 | 中 | 右 |\n| :--- | :---: | ---: |\n| a | b | c |',
    )
    expect(html).toContain('<th align="left">')
    expect(html).toContain('<th align="center">')
    expect(html).toContain('<th align="right">')
    expect(html).toContain('<td align="center">b</td>')
    expect(html).toContain('<td align="right">c</td>')
  })

  it('Mermaid 未渲染态不再框中框：裸 pre 兜底排除 .mermaid-block（0.7 D1）', () => {
    const prose = cssText.get('prose.css') as string
    // 兜底选择器必须在排除 __content 之外再排除 .mermaid-block：
    // Mermaid 未渲染态是「容器虚线框 + 可读源码」，源码再套一层边框就是双框。
    expect(prose).toContain(':not(.code-block__content, .mermaid-block) > pre')
    // 历史写法（只排除 __content）不允许回来
    expect(prose).not.toContain(':not(.code-block__content) > pre')
  })

  it('引用竖线归 prose.css 唯一所有：globals 不再画 blockquote::before（0.7 D4）', () => {
    const globals = normalizeEol(
      stripCssComments(readFileSync(join(SRC, 'app/globals.css'), 'utf8')),
    )
    // 竖线的 ::before 画线挂钩必须只剩 .ai-gen / .comment__replies；
    // .prose blockquote 一旦回来，prose.css 里改颜色又会静默失效。
    expect(globals).not.toMatch(/\.rounded-rule-left[^\n]*,\n\.prose blockquote/)
    expect(globals).not.toContain('.prose blockquote::before')
    // prose.css 侧用 border-left 直接实现
    const prose = cssText.get('prose.css') as string
    const bq = declarationsFor(prose, '.prose blockquote')
    expect(bq, '找不到 .prose blockquote 声明块').not.toBeNull()
    expect(bq).toContain('border-left: 2px solid var(--accent-soft)')
  })

  it('提示块正文字号统一 --text-body（0.7 D3）', () => {
    const containers = cssText.get('containers.css') as string
    const calloutBody = declarationsFor(containers, '.md-callout__body')
    const bannerBody = declarationsFor(containers, '.md-banner__body')
    expect(calloutBody).toContain('font-size: var(--text-body)')
    expect(bannerBody).toContain('font-size: var(--text-body)')
    expect(bannerBody).not.toContain('var(--text-small)')
  })

  it('0.7 Markdown 样式定案的 CSS 契约（字号 / 间距阶 / Token 改名）', () => {
    const prose = cssText.get('prose.css') as string
    const tokens = normalizeEol(
      stripCssComments(readFileSync(join(SRC, 'design-system/tokens/tokens.css'), 'utf8')),
    )
    const containers = cssText.get('containers.css') as string

    // 四档间距阶在 .prose 作用域声明（0.7 C3/D6），规则只消费变量
    for (const gap of [
      '--prose-gap-tight: 0.5em',
      '--prose-gap: 1.35em',
      '--prose-gap-wide: 1.9em',
      '--prose-gap-section: 2.6em',
    ]) {
      expect(prose, `缺少间距阶 ${gap}`).toContain(gap)
    }
    expect(containers).toContain('var(--prose-gap, 1.9em)')

    // em 只允许乘一层（0.7 B4）：引用与正文同字号，blockquote p 二次放大不得回来
    expect(prose).not.toContain('1.04em')
    expect(prose).not.toContain('1.02em')

    // h4 与正文以字号 + 字重双维区分（0.7 C1）：字号 1rem 定值在本条，
    // 字重 600 由 .prose :is(h1–h6) 共享规则给出（globals 与 prose.css 的标题基线）
    const h4 = declarationsFor(prose, '.prose :is(h4, h5, h6)')
    expect(h4).toContain('font-size: 1rem')
    expect(prose).toMatch(/\.prose :is\(h1, h2, h3, h4, h5, h6\)\s*\{[^}]*font-weight: 600/)

    // h3 消费自己的伴生行高（0.7 C2）
    const h3 = declarationsFor(prose, '.prose h3')
    expect(h3).toContain('var(--text-h3--line-height)')

    // 行内 code / kbd 与代码块同字形同字号（0.7 B1/B3）
    expect(prose).toMatch(/\.prose code\s*\{[^}]*var\(--font-code\)/)
    expect(prose).toMatch(/\.prose kbd\s*\{[^}]*var\(--font-code\)/)

    // mark 底色消费 --mark-bg（0.7 D2），不再与 --accent-wash 平行定义
    expect(prose).toMatch(/\.prose mark\s*\{[^}]*var\(--mark-bg\)/)

    // .math-block 显式间距（0.7 E1）
    expect(prose).toMatch(/\.prose \.math-block\s*\{[^}]*--prose-gap-wide/)

    // scroll-margin-top 由导航 Token 派生（0.7 C4）
    expect(prose).toContain('scroll-margin-top: calc(var(--nav-topbar-height) + var(--space-6))')
    expect(prose).not.toContain('scroll-margin-top: 6rem')

    // compact 窄屏倒挂覆盖已删除（0.7 B5）
    expect(prose).not.toContain('0.9375rem')

    // 遮罩墨色按真实用途命名（0.7 D9），旧名不允许回来
    expect(tokens).toContain('--scrim-ink:')
    expect(tokens).not.toContain('--inline-code-ink')
  })

  it('日记首行缩进：作用于全部顶层段落，且日记页真实消费该变体', () => {
    const prose = cssText.get('prose.css') as string
    const indent = declarationsFor(prose, '.prose--diary > p')

    expect(indent, '找不到日记首行缩进声明块').not.toBeNull()
    expect(indent, '首行缩进应为 2em（两个全角字）').toContain('text-indent: 2em')

    // 只挂直接子段落 `>`：引用 / 列表 / callout 内的段落有自己的结构线，
    // 不能被日记变体带着缩进。断言选择器里确实是 `>` 且没有后代形式。
    expect(selectorsIn(prose).some((s) => s.includes('.prose--diary > p'))).toBe(true)
    expect(
      selectorsIn(prose).some((s) => /\.prose--diary\s+p(?!:)/.test(s) && !s.includes('>')),
    ).toBe(false)

    // 引用内部回到不缩进：通栏引用自带结构，缩进会双重错位
    expect(declarationsFor(prose, '.prose--diary blockquote > p')).toContain('text-indent: 0')

    // 文章正文不得吃缩进：Prose 变体只在日记页显式传入
    const diaryPage = readFileSync(join(SRC, 'app/notes/[nid]/page.tsx'), 'utf8')
    expect(diaryPage, '日记页必须给 Prose 传 prose--diary').toContain('prose--diary')

    const postPage = readFileSync(join(SRC, 'app/posts/[category]/[slug]/page.tsx'), 'utf8')
    expect(postPage, '文章页不得挂日记变体').not.toContain('prose--diary')
  })

  it('日记首字下沉已撤：首段回归普通 2em 首行缩进，通栏引用保留', () => {
    const prose = cssText.get('prose.css') as string

    // 首字下沉的 ::first-letter 规则不得复活——用户不要首字大字的效果。
    expect(prose).not.toContain('::first-letter')
    expect(selectorsIn(prose).some((s) => s.includes('::first-letter'))).toBe(false)

    // 通栏引用（.prose--diary blockquote）保留：它与首行缩进是两件独立的事
    const quote = declarationsFor(prose, '.prose--diary blockquote')
    expect(quote, '找不到日记通栏引用声明块').not.toBeNull()
    expect(quote).toContain('background: var(--prose-quote-wash)')
  })

  it('反向：样式表里的 md-* 类都有生产者（修饰类按前缀判定）', () => {
    const mdClasses = [...styledClasses].filter((name) => name.startsWith('md-'))
    const orphans = mdClasses.filter((name) => {
      // --info / --warning 等由 `md-callout--${type}` 动态拼接，源码里没有完整字符串
      if (name.includes('--')) return !producerSource.includes(name.split('--')[0])
      return !producerSource.includes(name)
    })
    expect(orphans, `以下样式类找不到生产者:\n${orphans.join('\n')}`).toEqual([])
  })
})

describe('图片预览与材质边界', () => {
  it('两处组件专属 blur 保留在各自规则内，数值未被材质参数吞并', () => {
    const media = cssText.get('media.css') as string
    const nav = declarationsFor(media, '.md-gallery__nav')
    const preview = declarationsFor(media, '.md-preview')

    expect(nav, '找不到相册翻页按钮规则').not.toBeNull()
    expect(nav).toContain('backdrop-filter: blur(6px)')
    expect(preview, '找不到图片预览遮罩规则').not.toBeNull()
    expect(preview).toContain('backdrop-filter: blur(8px)')

    const material = cssText.get('material.css') as string
    // .glass-control 已随工具组改用 .toolbar-dock 的 .glass-nav 而删除：
    // 不允许复活，其专用参数也不允许重新定义；存活的玻璃契约仍须在场
    expect(selectorsIn(material).some((s) => s.includes('.glass-control'))).toBe(false)
    expect(material).not.toContain('--material-glass-tint')
    expect(material).not.toContain('--material-glass-alpha-control')
    expect(material).not.toContain('--material-glass-blur')
    expect(material).not.toContain('--material-glass-saturate')
    expect(selectorsIn(material).some((s) => s.includes('.glass-nav'))).toBe(true)
    expect(selectorsIn(material).some((s) => s.includes('.glass-panel'))).toBe(true)
    expect(material, '材质层混入了组件专属 blur 数值').not.toMatch(/blur\((?:6|8)px\)/)
  })

  it('预览浮层的亮暗反色前提仍成立（遮罩 ink / 前景 paper）', () => {
    const media = cssText.get('media.css') as string
    expect(declarationsFor(media, '.md-preview')).toContain('var(--media-preview-bg)')
    for (const selector of [
      '.md-preview__caption',
      '.md-preview__counter',
      '.md-preview__close,\n.md-preview__nav',
    ]) {
      const block = declarationsFor(media, selector)
      expect(block, `找不到 ${selector} 的声明块`).not.toBeNull()
      expect(block, `${selector} 缺少预览前景色`).toMatch(
        /var\(--media-preview-(?:ink|ink-muted|border|button-bg|button-border)\)/,
      )
    }

    // 亮色 ink 深于 paper、暗色 ink 浅于 paper：两套主题下反色对比都成立
    for (const theme of [palette('light'), palette('dark')]) {
      const ink = theme.get('--color-ink') as string
      const paper = theme.get('--color-paper') as string
      expect(contrast(ink, paper), 'ink 与 paper 必须保持足够反差').toBeGreaterThanOrEqual(4.5)
    }
  })

  it('材质注释与实际用途一致：不再声称 backdrop-filter 仅存在于 .glass-*', () => {
    const materialWithComments = readFileSync(join(STYLES, 'material.css'), 'utf8')
    expect(materialWithComments).toContain('backdrop-filter 只出现在 .glass-* 上')
    expect(materialWithComments).toContain('media.css 另有两处组件专属的局部模糊')
  })
})

// 静态检查无法覆盖：CSS 计算样式、backdrop-filter 实际渲染、亮暗主题截图对比。
// 这三项需要浏览器视觉验收。
