import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  SRC,
  TOKENS,
  aliasDefinitions,
  composite,
  contrast,
  cssDefinitions,
  cssVarReferences,
  mixOklab,
  mixSrgb,
  palette,
  relativeToRoot,
  stripCssComments,
  tokensSection,
  walk,
} from './helpers/design-tokens'

/*
 * Folio 颜色系统契约测试
 *
 * 覆盖范围（写清楚，避免被当成"全站对比度都测了"）：
 *   - 静态可解析的 **Token 值** 与 **CSS 颜色配方**：亮/暗两套、标准表面、
 *     Reading / Code / Accent Wash、五种便利贴（含 hover）、Callout / Banner
 *     四种状态、导航玻璃在五种滚动背景上的合成。
 *   - color-mix(in oklab) 按 CSS Color 5 的 OKLab 插值计算（不是 sRGB 近似）；
 *     半透明层按 sRGB alpha 合成，并只对**代表性的不透明背后底色**取极值。
 *
 * 明确不覆盖（NOT TESTED，不伪造完整）：
 *   - 背后是图片 / 渐变 / 用户自定义 CSS 时的半透明玻璃对比度；
 *   - 浏览器实际渲染的亚像素抗锯齿、字体渲染、系统高对比模式；
 *   - TSX 里由条件表达式拼出的类名（静态扫描只看同一行字符串，故另有
 *     「tertiary 装饰专用」「accent 不作文字色」两条 Token 级禁令兜底）；
 *   - Mermaid / Shiki / KaTeX 等第三方运行时注入的样式。
 */

const styleFiles = walk(SRC).filter(
  (file) => /\.(css|ts|tsx)$/.test(file) && !file.endsWith('tokens.css'),
)
const cssFiles = styleFiles.filter((file) => file.endsWith('.css'))
const tokensText = stripCssComments(readFileSync(TOKENS, 'utf8'))
const rootBlock = tokensSection('root')
const darkBlock = tokensSection('dark')
const aliases = aliasDefinitions()

const THEMES = ['light', 'dark'] as const
type Theme = (typeof THEMES)[number]

function color(theme: Theme, name: string): string {
  const value = palette(theme).get(name)
  if (!value) throw new Error(`${theme} 调色板里没有 ${name}`)
  return value
}

const STATE_NAMES = ['danger', 'warning', 'success', 'info'] as const
const NOTE_NAMES = ['sage', 'blue', 'clay', 'ochre', 'cream'] as const

interface Bundle {
  inks: {
    primary: string
    secondary: string
    tertiary: string
    heading: string
    accent: string
    accentStrong: string
  }
  surfaces: Record<string, string>
  texts: string[]
  notes: Record<string, string>
  noteHovers: Record<string, string>
  callout: Record<string, string>
  banner: Record<string, string>
  nav: string[]
  states: Record<string, string>
}

function bundle(theme: Theme): Bundle {
  const c = (name: string) => color(theme, name)
  const paper = c('--color-paper')
  const raised = c('--color-paper-raised')
  const lift = c('--color-paper-lift')
  const sunk = c('--color-paper-sunk')
  const frost = c('--color-frost')
  const wash = c('--color-accent-wash')
  const primary = c('--color-ink')

  // 阅读纸面：亮色直接取 --color-paper-lift（v2 起不再混合，页纸已到 L* 98.3，
  // raised 撑不出可读的层次）；暗色仍是 oklab 94/6 配方。这里必须与 tokens.css 一致，
  // 否则「阅读纸面上的文字对比度」这一整组断言测的就不是真实底色。
  const reading = theme === 'light' ? lift : mixOklab(raised, paper, 0.94)

  const states = Object.fromEntries(
    STATE_NAMES.map((name) => [name, c(`--color-${name}`)]),
  ) as Record<string, string>
  const notes = Object.fromEntries(
    NOTE_NAMES.map((name) => [name, c(`--color-note-${name}`)]),
  ) as Record<string, string>

  // 便利贴 hover：tag-note.css 用 color-mix(in srgb, note 92%, text-primary)
  const noteHovers = Object.fromEntries(
    NOTE_NAMES.map((name) => [name, mixSrgb(notes[name], primary, 0.92)]),
  ) as Record<string, string>

  // Callout 8% / Banner 6% 底纹，配方写在 containers.css
  const callout = Object.fromEntries(
    STATE_NAMES.map((name) => [name, mixOklab(states[name], raised, 0.08)]),
  ) as Record<string, string>
  const banner = Object.fromEntries(
    STATE_NAMES.map((name) => [name, mixOklab(states[name], raised, 0.06)]),
  ) as Record<string, string>

  // --nav-backdrop = glass-thin-backdrop = paper-raised @ 90%(亮)/91%(暗)，
  // 背后是可滚动的页面内容（2026-12-12 玻璃分档重构：82/88 → 90/91）
  const behinds = [paper, raised, lift, sunk]
  const navAlpha = theme === 'light' ? 0.9 : 0.91
  const nav = behinds.map((behind) => composite(raised, navAlpha, behind))

  return {
    inks: {
      primary,
      secondary: c('--color-ink-muted'),
      tertiary: c('--color-ink-faint'),
      heading: c('--color-heading'),
      accent: c('--color-accent'),
      accentStrong: c('--color-accent-strong'),
    },
    surfaces: { paper, raised, lift, sunk, reading, code: sunk, wash, frost },
    // secondary / accent-strong 被允许落在的表面。frost / 便利贴不在其中。
    texts: [paper, raised, lift, sunk, reading, wash],
    notes,
    noteHovers,
    callout,
    banner,
    nav,
    states,
  }
}

function assertMin(problems: string[], label: string, fg: string, bg: string, min: number) {
  const value = contrast(fg, bg)
  if (value < min) problems.push(`${label}: ${fg} / ${bg} = ${value.toFixed(2)} < ${min}`)
}

/* ──────────────────────────────────────────────────────────────────────────── */

describe('颜色对比度矩阵（OKLab 混色，亮暗两套）', () => {
  for (const theme of THEMES) {
    it(`${theme}：四支文字色在所有允许的表面上 ≥ 4.5:1`, () => {
      const b = bundle(theme)
      const problems: string[] = []
      for (const [surfaceName, bg] of Object.entries(b.surfaces)) {
        if (!b.texts.includes(bg)) continue
        for (const [inkName, fg] of Object.entries(b.inks)) {
          if (inkName === 'tertiary' || inkName === 'accent') continue
          assertMin(problems, `${theme}/${surfaceName}/${inkName}`, fg, bg, 4.5)
        }
      }
      expect(problems, problems.join('\n')).toEqual([])
    })

    it(`${theme}：装饰色在允许的表面上 ≥ 3:1（非文本下限）`, () => {
      const b = bundle(theme)
      const problems: string[] = []
      const allowed =
        theme === 'light'
          ? ['paper', 'raised', 'lift', 'reading', 'wash']
          : ['paper', 'raised', 'lift', 'sunk', 'wash', 'frost']
      for (const name of allowed) {
        assertMin(problems, `${theme}/${name}/tertiary`, b.inks.tertiary, b.surfaces[name], 3)
      }
      for (const name of ['paper', 'raised', 'lift', 'sunk', 'wash', 'frost']) {
        assertMin(problems, `${theme}/${name}/accent`, b.inks.accent, b.surfaces[name], 3)
      }
      expect(problems, problems.join('\n')).toEqual([])
    })

    it(`${theme}：便利贴纸面（含 hover）只用 primary / heading`, () => {
      const b = bundle(theme)
      const problems: string[] = []
      for (const name of NOTE_NAMES) {
        for (const [state, bg] of [
          ['rest', b.notes[name]],
          ['hover', b.noteHovers[name]],
        ] as const) {
          assertMin(problems, `${theme}/note-${name}/${state}/primary`, b.inks.primary, bg, 4.5)
          assertMin(problems, `${theme}/note-${name}/${state}/heading`, b.inks.heading, bg, 4.5)
        }
      }
      expect(problems, problems.join('\n')).toEqual([])
    })

    it(`${theme}：Callout 标题与 Banner 正文（四种状态）`, () => {
      const b = bundle(theme)
      const problems: string[] = []
      for (const name of STATE_NAMES) {
        assertMin(problems, `${theme}/callout-${name}/title`, b.states[name], b.callout[name], 4.5)
        assertMin(
          problems,
          `${theme}/banner-${name}/secondary`,
          b.inks.secondary,
          b.banner[name],
          4.5,
        )
        assertMin(problems, `${theme}/state-${name}/on-paper`, b.states[name], b.surfaces.paper, 3)
      }
      expect(problems, problems.join('\n')).toEqual([])
    })

    it(`${theme}：导航玻璃（五种背后底色）文字 ≥ 4.5:1`, () => {
      const b = bundle(theme)
      const problems: string[] = []
      const strong = color(theme, theme === 'light' ? '--color-heading' : '--color-ink-soft')
      for (const [index, bg] of b.nav.entries()) {
        assertMin(problems, `${theme}/nav[${index}]/ink`, b.inks.secondary, bg, 4.5)
        assertMin(problems, `${theme}/nav[${index}]/strong`, strong, bg, 4.5)
        assertMin(problems, `${theme}/nav[${index}]/focus`, b.inks.accentStrong, bg, 3)
      }
      expect(problems, problems.join('\n')).toEqual([])
    })
  }

  it('OKLab 实现自检：端点恒等、与 sRGB 近似确实不同、固定配方有 oracle', () => {
    const a = '#4a6a7c'
    const b = '#f8f6ef'
    expect(mixOklab(a, b, 1)).toBe(a)
    expect(mixOklab(a, b, 0)).toBe(b)
    expect(mixOklab(a, b, 0.08)).not.toBe(mixSrgb(a, b, 0.08))
    // 浏览器 CSS color-mix(in oklab, #4a6a7c 8%, #f8f6ef) 的 8bit 结果
    expect(mixOklab(a, b, 0.08)).toBe('#e9eae5')
  })

  it('测试里写死的配方与 CSS 源码保持一致（防止配方漂移后矩阵空转）', () => {
    // 阅读纸面：亮色是纯白别名、暗色是 94/6 混合 —— 两条都要钉住，
    // 否则上面 `reading` 的推导会在某一边悄悄测错底色。
    expect(rootBlock).toMatch(/--reading-surface:\s*var\(--color-paper-lift\)/)
    expect(darkBlock).toContain(
      'color-mix(in oklab, var(--color-paper-raised) 94%, var(--color-paper))',
    )
    const containers = readFileSync(`${SRC}/design-system/styles/containers.css`, 'utf8')
    expect(containers).toContain(
      'color-mix(in oklab, var(--notice-tone) 8%, var(--surface-raised))',
    )
    expect(containers).toContain(
      'color-mix(in oklab, var(--notice-tone) 6%, var(--surface-raised))',
    )
    const tagNote = readFileSync(`${SRC}/features/taxonomy/tag-note.css`, 'utf8')
    expect(tagNote).toContain('color-mix(in srgb, var(--note-bg) 92%, var(--text-primary))')
    expect(rootBlock).toContain('color-mix(in srgb, var(--color-paper-raised) 90%, transparent)')
    expect(darkBlock).toContain('color-mix(in srgb, var(--color-paper-raised) 91%, transparent)')
  })
})

/* ──────────────────────────────────────────────────────────────────────────── */

interface Occurrence {
  file: string
  line: number
  text: string
  /** CSS 里该声明所属的选择器；TSX 没有选择器，为空 */
  selector: string
}

/** 从声明行往上找最近的 `{`，把 `{` 之前、上一条 `}` 之后的文本当选择器 */
function selectorFor(lines: string[], index: number): string {
  for (let i = index; i >= 0; i--) {
    if (lines[i].includes('}')) return ''
    const open = lines[i].indexOf('{')
    if (open === -1) continue
    let selector = lines[i].slice(0, open).trim()
    for (let j = i - 1; j >= 0; j--) {
      if (lines[j].includes('}') || lines[j].includes('{')) break
      if (lines[j].trim()) selector = `${lines[j].trim()} ${selector}`
    }
    return selector.replace(/\s+/g, ' ').trim()
  }
  return ''
}

/** 只统计真正参与样式的引用：CSS 剥注释，TSX 用整行字符串判定 */
function occurrences(pattern: RegExp): Occurrence[] {
  const out: Occurrence[] = []
  for (const file of styleFiles) {
    const isCss = file.endsWith('.css')
    const text = isCss ? stripCssComments(readFileSync(file, 'utf8')) : readFileSync(file, 'utf8')
    const lines = text.split('\n')
    for (const [index, line] of lines.entries()) {
      if (pattern.test(line)) {
        out.push({
          file: relativeToRoot(file),
          line: index + 1,
          text: line.trim(),
          selector: isCss ? selectorFor(lines, index) : '',
        })
      }
    }
  }
  return out
}

describe('Token 架构：调色板不得被组件绕过', () => {
  /**
   * 唯一受控例外：图片预览的**反色浮层**必须直接取 ink/paper —— 它的语义就是
   * 「遮罩用正文墨色、前景用纸色」，套 --text-primary / --surface 反而会把
   * 反色关系写死成正向语义，且暗色下会失效。
   * 功能色（danger/warning/success/info）不在此例外内：它们已全部改走 --state-*。
   */
  const ALLOWED: Record<string, string[]> = {
    'src/design-system/styles/media.css': ['--color-paper'],
  }

  it('组件层 var(--color-*) 只剩受控例外，且例外清单没有失效项', () => {
    const offenders: string[] = []
    const stillUsed = new Set<string>()
    for (const hit of occurrences(/var\(--color-[a-z-]+\)/)) {
      const names = [...new Set(cssVarReferences(hit.text).values())].filter((n) =>
        n.startsWith('--color-'),
      )
      for (const name of names) {
        const allowed = ALLOWED[hit.file] ?? []
        if (!allowed.includes(name)) offenders.push(`${hit.file}:${hit.line} → ${name}`)
        else stillUsed.add(`${hit.file}|${name}`)
      }
    }
    expect(offenders, `组件直接消费了调色板:\n${offenders.join('\n')}`).toEqual([])

    const stale = Object.entries(ALLOWED).flatMap(([file, names]) =>
      names.filter((name) => !stillUsed.has(`${file}|${name}`)).map((name) => `${file}|${name}`),
    )
    expect(stale, `例外清单里有已不存在的引用，请收紧:\n${stale.join('\n')}`).toEqual([])
  })

  it('四个状态语义 Token 已定义、代理正确、且都有组件消费者', () => {
    const consumerText = styleFiles.map((file) => readFileSync(file, 'utf8')).join('\n')
    for (const name of STATE_NAMES) {
      const token = `--state-${name}`
      expect(aliases.get(token), `${token} 未定义`).toBe(`var(--color-${name})`)
      expect(consumerText, `${token} 没有消费者`).toContain(`var(${token})`)
    }
    // 反向：功能色不允许再从调色板被直接取用（例外已关闭）
    const direct = occurrences(/var\(--color-(?:danger|warning|success|info)\)/)
    expect(
      direct.map((d) => `${d.file}:${d.line}`),
      '功能色仍绕过语义状态层',
    ).toEqual([])
  })

  it('已删除的 Token 不允许复活（定义链与 var() 都没有）', () => {
    const deleted = [
      '--surface-glass',
      '--nav-icon',
      '--nav-ink-muted',
      '--material-glass-alpha-bar',
      '--material-glass-blur-control',
      // .glass-control 死链清理：工具按钮材质已并入 .toolbar-dock 的 .glass-nav
      '--material-glass-tint',
      '--material-glass-alpha-control',
      '--material-glass-alpha-control-hover',
      '--material-glass-blur',
      '--material-glass-saturate',
    ]
    const defined = cssDefinitions(tokensText)
    for (const name of deleted) {
      expect(defined.has(name), `${name} 又被定义了`).toBe(false)
      expect(tokensText, `${name} 仍被 tokens.css 引用`).not.toContain(`var(${name})`)
    }
    const refs = occurrences(new RegExp(`var\\(${deleted.join('|')}\\)`))
    expect(
      refs.map((r) => `${r.file}:${r.line}`),
      '已删除 Token 仍被组件引用',
    ).toEqual([])
  })

  it('.glass-bar 与 .glass-control 死 CSS 已删除，且没有把它们并进导航', () => {
    const material = readFileSync(`${SRC}/design-system/styles/material.css`, 'utf8')
    const code = stripCssComments(material)
    expect(code).not.toContain('.glass-bar')
    // 工具按钮的材质由 .toolbar-dock 的 .glass-nav 承担，独立冰面类不得复活
    expect(code).not.toContain('.glass-control')
    expect(code).toContain('.glass-nav')
    expect(code).toContain('.glass-panel')
    // 导航玻璃必须继续走 --nav-backdrop，不能改用 frost tint
    expect(code.match(/\.glass-nav\s*\{[^}]*\}/s)?.[0]).toContain('var(--nav-backdrop)')
  })

  it('--color-frost 仍经 --edge-frost 活着（tint 删除不波及 frost 语义）', () => {
    for (const theme of THEMES) {
      expect(color(theme, '--color-frost'), `${theme} frost 调色板值丢失`).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(rootBlock).toContain('--edge-frost:')
    expect(aliases.get('--edge-frost')).toContain('var(--color-frost)')
    const material = stripCssComments(
      readFileSync(`${SRC}/design-system/styles/material.css`, 'utf8'),
    )
    expect(material, '--edge-frost 失去了材质层消费者').toContain('var(--edge-frost)')
  })
})

/* ──────────────────────────────────────────────────────────────────────────── */

describe('文字颜色使用纪律（静态可识别范围）', () => {
  /**
   * --text-tertiary 是**装饰色**，允许清单按「文件 + 稳定识别串」登记，
   * 不按行号（行号会随编辑漂移）。每一项都必须写清为什么不需要 4.5:1。
   */
  const DECORATIVE: { file: string; match: string; reason: string }[] = [
    { file: 'src/app/globals.css', match: '.meta-sep::before', reason: '分隔符「·」，纯装饰' },
    {
      file: 'src/design-system/styles/reading.css',
      match: '.ai-gen__list li + li::before',
      reason: 'AI 参与声明的项目分隔符「·」，纯装饰',
    },
    { file: 'src/app/globals.css', match: '.footer-sep', reason: '页脚分隔符，纯装饰' },
    {
      file: 'src/app/globals.css',
      match: '.site-footer__nav-chevron',
      reason: '页脚分类导航右向箭头，SVG aria-hidden，纯装饰',
    },
    {
      file: 'src/components/layout/search-panel.tsx',
      match: 'size-[1.05rem]',
      reason: '搜索面板放大镜图标',
    },
    {
      file: 'src/app/posts/[category]/[slug]/page.tsx',
      match: 'aria-hidden="true"',
      reason: '面包屑箭头，aria-hidden',
    },
    {
      file: 'src/components/ui/pagination.tsx',
      match: 'disabledClass',
      // 这是白名单里**唯一承载可读文字**的一处（其余都是分隔符与图标）。
      // 判定依据不是"豁免"两个字，而是：它渲染成 `<span aria-disabled="true">`，
      // 不响应点击、不在 Tab 顺序里，属于 WCAG 1.4.3 定义的 inactive component，
      // 没有对比度要求。反过来，把它提到 secondary 会让"不可点"看起来像"可点"，
      // 是一个更严重的可用性错误 —— 灰得明显，才是正确的禁用信号。
      reason: '未激活控件（`<span aria-disabled>` 不可点、不在 Tab 顺序）；过亮会误导成可点',
    },
    {
      file: 'src/components/ui/mermaid-hydrator.tsx',
      match: "'lineColor'",
      reason: 'Mermaid 图表连线，非文本图形',
    },
    {
      file: 'src/components/ui/subscribe-modal.tsx',
      match: 'text-[var(--text-tertiary)]',
      reason: '箭头图标「↗」，aria-hidden',
    },
    {
      file: 'src/features/friends/friend-postcard.css',
      match: 'text-decoration-color: var(--text-tertiary)',
      // 这里染的是**下划线**而不是文字：已过期友链的站名不可点击，保留下划线并整体转灰。
      // 线是非文本装饰，相对页面底色 亮 3.56:1 / 暗 4.85:1，高于非文本的 3:1；
      // 同一条规则里的文字取 --text-secondary（亮 5.14:1 / 暗 7.22:1）。
      reason: '已过期友链站名的下划线（非文本装饰线）；站名文字本身用 --text-secondary',
    },
    {
      file: 'src/components/reading/ai-disclosure.tsx',
      match: 'ai-gen__icon',
      reason: 'AI 参与声明标题旁的 sparkles 图标，aria-hidden，纯装饰',
    },
    {
      file: 'src/components/ui/empty-state.tsx',
      match: 'size-6',
      reason: '空状态的 inbox 图标，aria-hidden，纯装饰',
    },
    {
      file: 'src/features/ai-insights/components/insights-dialog.tsx',
      match: 'size-[1.1em]',
      reason: 'AI 精读窗口标题旁的 sparkles 图标，aria-hidden，纯装饰',
    },
    {
      file: 'src/design-system/styles/reading.css',
      match: 'comments__state-icon',
      reason: '评论区空状态 / 错误 / 禁评的状态图标，aria-hidden，纯装饰',
    },
  ]

  it('--text-tertiary 的每一处使用都在装饰白名单里，且白名单无失效项', () => {
    const hits = occurrences(/var\(--text-tertiary\)|'--text-tertiary'/)
    const used = new Set<number>()
    const offenders: string[] = []
    for (const hit of hits) {
      const index = DECORATIVE.findIndex(
        (entry) =>
          entry.file === hit.file &&
          (hit.text.includes(entry.match) || hit.selector.includes(entry.match)),
      )
      if (index === -1) offenders.push(`${hit.file}:${hit.line} → ${hit.text}`)
      else used.add(index)
    }
    expect(offenders, `tertiary 被当作可读文字使用:\n${offenders.join('\n')}`).toEqual([])

    const stale = DECORATIVE.filter((_, i) => !used.has(i)).map((e) => `${e.file} / ${e.match}`)
    expect(stale, `装饰白名单有失效项，请删除:\n${stale.join('\n')}`).toEqual([])
  })

  it('--accent 不再作为文字色（color: / text-[...]）', () => {
    const offenders = occurrences(
      /(?:^|[\s;{])color:\s*var\(--accent\)|text-\[var\(--accent\)\]/,
    ).map((hit) => `${hit.file}:${hit.line} → ${hit.text}`)
    expect(
      offenders,
      `accent 被当成文字色（应改用 --accent-strong）:\n${offenders.join('\n')}`,
    ).toEqual([])
    // 装饰性用途仍应存在，否则说明扫描器空转
    expect(occurrences(/var\(--accent\)/).length, 'accent 装饰用途不应全部消失').toBeGreaterThan(5)
  })

  it('CSS 里 ≤13px 的文字规则不搭配弱对比颜色', () => {
    const problems: string[] = []
    const smallSize =
      /font-size:\s*(?:var\(--text-(?:meta|caption|small)\)|0\.(?:75|8125|9375)rem|1[0-3]px)\b/
    const weak = /color:\s*var\(--(?:text-tertiary|accent)\)/
    for (const file of cssFiles) {
      const text = stripCssComments(readFileSync(file, 'utf8'))
      // 逐条 CSS 规则块（非嵌套 @media 内也按大括号切，够用于本项目的扁平规则）
      for (const block of text.matchAll(/\{([^{}]*)\}/g)) {
        const body = block[1]
        if (smallSize.test(body) && weak.test(body)) {
          problems.push(
            `${relativeToRoot(file)} → ${body.replace(/\s+/g, ' ').trim().slice(0, 160)}`,
          )
        }
      }
    }
    expect(problems, `小字号文字用了弱对比色:\n${problems.join('\n')}`).toEqual([])
  })

  it('便利贴组件不使用 --text-secondary / --text-tertiary', () => {
    const tagNote = stripCssComments(readFileSync(`${SRC}/features/taxonomy/tag-note.css`, 'utf8'))
    expect(tagNote).not.toContain('var(--text-secondary)')
    expect(tagNote).not.toContain('var(--text-tertiary)')
    expect(tagNote).toContain('color: var(--text-heading)')
    expect(tagNote).toContain('color: var(--text-primary)')
  })
})

/* ──────────────────────────────────────────────────────────────────────────── */

/**
 * 正文链接的可辨识度（WCAG 1.4.1 / 1.4.11，0.7 定案）
 *
 * 规矩改了：链接**静置无下划线**（chrome 自绘的 text-decoration 贴字形太近，
 * 会和 hover 生长条错位成双线；Shiro / Kami 也只有 hover 那一条），
 * 静置识别全靠文字色，hover / focus 才画出 accent 生长条。
 *
 * 因此门槛这样钉：
 *   - 静置文字色按**文字**门槛 ≥ 4.5:1（原来是给下划线留的 3:1，只许升）；
 *   - hover 那条线是装饰（≥ 3:1），颜色与文字同源。
 *
 * 断言的是「换哪个 Token 都行，但对比度不许掉到门槛下」，不钉死 Token 名。
 */
describe('正文链接的可辨识度（静置靠颜色、hover 才画线）', () => {
  const linkCss = stripCssComments(readFileSync(`${SRC}/design-system/styles/prose.css`, 'utf8'))
  // 生长线本体已抽成站点级工具类 .link-grow（controls.css），正文 / tag / CC 共用
  const growCss = stripCssComments(
    readFileSync(`${SRC}/design-system/styles/controls.css`, 'utf8'),
  )

  /** 取某个选择器的规则块内容 */
  const ruleBody = (selector: string): string => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(escaped + '\\s*\\{([^}]*)\\}')
    return re.exec(linkCss)?.[1] ?? ''
  }

  /** 取 controls.css 里 .link-grow 的规则块 */
  const growBody = (): string => {
    const re = /\.link-grow\s*\{([^}]*)\}/
    return re.exec(growCss)?.[1] ?? ''
  }

  const COLOR_RE = /color:\s*var\((--[a-z0-9-]+)\)/
  const BAR_RE = /radial-gradient\(\s*50%\s+\d+px\s+at\s+50%\s+50%,\s*var\((--[a-z0-9-]+)\)/

  /** Token → 该主题下的实际色值（先按 --color-* 找，找不到再用原名） */
  const tokenColor = (theme: Theme, token: string): string => {
    const p = palette(theme)
    const value = p.get(token.replace(/^--/, '--color-')) ?? p.get(token)
    expect(value, `${theme} 中找不到 ${token} 对应的调色板值`).toBeDefined()
    return value!
  }

  const ratiosBelow = (token: string, min: number): string[] => {
    const problems: string[] = []
    for (const theme of THEMES) {
      const c = tokenColor(theme, token)
      const p = palette(theme)
      for (const surface of ['--color-paper', '--color-paper-raised']) {
        const bg = p.get(surface)
        if (!bg) continue
        const ratio = contrast(c, bg)
        if (ratio < min) {
          problems.push(`${theme} ${token} / ${surface} = ${ratio.toFixed(2)} < ${min}`)
        }
      }
    }
    return problems
  }

  it('静置态没有下划线：不声明 text-decoration 线，也不留 offset', () => {
    const body = ruleBody('.prose a')
    expect(body).toMatch(/text-decoration:\s*none/)
    expect(body, '静置态不该再声明下划线颜色').not.toMatch(/text-decoration-color/)
    expect(body, '静置态不该再留下划线偏移').not.toMatch(/text-underline-offset/)
  })

  it('静置态文字色在纸面与卡片面都 ≥ 4.5:1（两套主题，门槛不降）', () => {
    const token = COLOR_RE.exec(ruleBody('.prose a'))?.[1]
    expect(token, '.prose a 缺少文字色声明').toBeDefined()
    const problems = ratiosBelow(token!, 4.5)
    expect(problems, '静置链接文字对比度不足:\n' + problems.join('\n')).toEqual([])
  })

  it('hover / focus 才出现生长条（双层：细线 1px 常显、粗线 0→2px 生长）', () => {
    const grow = /\.link-grow:hover,\s*\.link-grow:focus-visible\s*\{([^}]*)\}/.exec(growCss)
    expect(grow, 'hover 与 focus-visible 应共享同一条生长条规则').not.toBeNull()
    // hover 时两层都 100%：1px 细线 + 2px 粗线
    expect(grow![1]).toMatch(/background-size:\s*100%\s+1px,\s*100%\s+2px/)
    // 静置时粗线 0% 宽（只画细线）
    expect(growBody()).toMatch(/background-size:\s*100%\s+1px,\s*0%\s+2px/)
  })

  it('正文链接复用 .link-grow；prose.css 里不再复制装饰规则', () => {
    // 基础块只管颜色与「无线」，不画任何背景线
    expect(ruleBody('.prose a')).not.toMatch(/background-image/)
    expect(ruleBody('.prose a')).not.toMatch(/background-size/)
    // prose.css 里不能再有第二条生长线实现（防止平行定义漂移）
    expect(linkCss).not.toMatch(/radial-gradient\(/)
  })

  it('生长条（粗线）用主题色且 ≥ 3:1；常显细线走结构灰', () => {
    const bar = BAR_RE.exec(growBody())?.[1]
    expect(bar, '生长条应使用主题色 Token').toBeDefined()
    const text = COLOR_RE.exec(ruleBody('.prose a'))?.[1]
    expect(bar, '生长条与静置文字应同源（粗线跟着文字色走）').toBe(text)
    const problems = ratiosBelow(bar!, 3)
    expect(problems, '生长条对比度不足:\n' + problems.join('\n')).toEqual([])

    // 常显的 1px 细线是结构灰（--edge-strong，对齐 Shiro 的中性细线），
    // 不是主题色——识别线索由文字色承担，细线不抢注意力。
    const thin = /linear-gradient\(\s*var\((--[a-z0-9-]+)\)/.exec(growBody())?.[1]
    expect(thin, '细线应声明 linear-gradient 颜色').toBeDefined()
    expect(thin, '细线应是结构灰 --edge-strong').toBe('--edge-strong')
  })
})

/**
 * 链接 hover 生长动效（0.7 定案 docs/MARKDOWN-STYLE.md §13.1，采纳自 Shiro）
 *
 * 这条线是链接唯一的「线」：静置不画，hover / focus 时从左向右生长
 * （background-size 0 → 100%），画在**原下划线的位置**而不是贴着字形。
 * 长条按仓库的 R 角约定画成胶囊：radial-gradient 两端各留 ~0.8% 淡出当圆角端，
 * 垂直半径写死 100px 保证 2px 直条上下是硬边。断言钉住：位置下压过、
 * R 角胶囊形态、reduced-motion 降级、静置态不画线。
 */
describe('链接 hover 生长动效（Shiro 式 R 角长条）', () => {
  const growCss = stripCssComments(
    readFileSync(`${SRC}/design-system/styles/controls.css`, 'utf8'),
  )

  const ruleBody = (selector: string): string => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(escaped + '\\s*\\{([^}]*)\\}')
    return re.exec(growCss)?.[1] ?? ''
  }

  /** 工具类 .link-grow 的规则块（controls.css） */
  const growBody = (): string => ruleBody('.link-grow')

  it('生长条用径向渐变画胶囊（R 角长条），端点有淡出圆角', () => {
    const body = growBody()
    // 形态：radial-gradient（垂直半径写死、色核接近满值再透明）
    expect(body).toMatch(
      /radial-gradient\(\s*50%\s+\d+px\s+at\s+50%\s+50%,\s*var\(--[a-z0-9-]+\).*?99\.\d+%,\s*transparent\s*\)/s,
    )
  })

  it('生长条从左缘起笔（background-position 水平为 0）且初始不可见', () => {
    const body = growBody()
    // 静置时只有 1px 细线，2px 粗线 background-size 是 0%
    expect(body).toMatch(/background-size:\s*100%\s+1px,\s*0%\s+2px/)
    expect(body).toMatch(/background-position:\s*0\s/)
    expect(body).toMatch(/background-repeat:\s*no-repeat/)
  })

  it('生长条画在原下划线位置，比旧版（1.1em）下压约 2~3px', () => {
    const body = growBody()
    const positionY = /background-position:\s*0\s+([\d.]+)em/.exec(body)?.[1]
    expect(positionY, '生长条垂直位置应以 em 声明').toBeDefined()
    const y = parseFloat(positionY!)
    // 旧值 1.1em 贴着字形底部；下压 2~3px @16px ≈ 0.125~0.19em
    expect(y).toBeGreaterThanOrEqual(1.1 + 0.12)
    expect(y).toBeLessThanOrEqual(1.1 + 0.2)
  })

  it('transition 只驱动 background-size', () => {
    const body = growBody()
    expect(body).toMatch(/background-size var\(--duration-/)
    // 不再过渡下划线颜色（线本身已经不存在了）
    expect(body).not.toMatch(/text-decoration-color var\(--duration-/)
    // 生长动画必须有缓动，不是 linear 生硬填充
    expect(body).toMatch(/var\(--ease-/)
  })

  it('reduced-motion 下生长退化为瞬时出现（= 直接出现），无需单独规则', () => {
    // 全局降级规则仍存在且覆盖正文内所有过渡（prose.css）
    const proseCss = stripCssComments(
      readFileSync(`${SRC}/design-system/styles/prose.css`, 'utf8'),
    )
    const reduce = proseCss.slice(proseCss.indexOf('prefers-reduced-motion'))
    expect(reduce).toMatch(/\.prose \*\s*\{[^}]*transition-duration:\s*0ms/)
    // 降级后 hover / focus 仍保留生长条（反馈不丢）
    const grow = /\.link-grow:hover,\s*\.link-grow:focus-visible\s*\{([^}]*)\}/.exec(growCss)
    expect(grow?.[1] ?? '').toMatch(/background-size:\s*100%\s+\d+px/)
  })
})
