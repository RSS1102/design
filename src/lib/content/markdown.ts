/**
 * Markdown 渲染管线（服务端）
 *
 * 流程：lexer → walkTokens（异步代码高亮）→ parser（自定义 renderer）
 * 支持：GFM、Shiki 高亮、KaTeX 行内/块级公式、Mermaid（客户端补水）、
 *      相册/轮播容器、提示块与横幅（`::: info` / `::: banner{info}`）、折叠块、
 *      GitHub Alerts（`> [!NOTE]`）、Spoiler / Ins 行内标记、社交提及（`{GH@name}`）、
 *      脚注、标题锚点与 TOC、外链 noopener、图片图注。
 */

import katex from 'katex'
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { Marked, Renderer, type MarkedExtension, type Tokens } from 'marked'
import { createAlertExtension } from './alerts'
import { parseFenceInfo } from './code-meta'
import { createContainerExtension } from './containers'
import { escapeAttribute, escapeText } from './escape'
import {
  createFootnoteExtension,
  createFootnoteState,
  renderFootnoteList,
  type FootnoteState,
} from './footnotes'
import { createGalleryExtension } from './gallery'
import { highlightCode, plainCodeBlock } from './highlight'
import type { ImagePlaceholder, ImageSize } from './inline-media'
import { createInlineMarkExtensions } from './inline-marks'
import {
  toEnrichmentIndex,
  type EnrichmentIndex,
  type EnrichmentResult,
} from '@/lib/api/domain/enrichment'
import { pickEnrichment, renderLinkCard, renderLinkCardPlaceholder } from './link-card'
import { createMentionExtension } from './mentions'
import { safeUrl, sanitizeRenderedHtml } from './sanitize'
import { createSlugger, stripHtml } from './slug'

export interface TocItem {
  id: string
  text: string
  depth: 2 | 3
}

export interface RenderedContent {
  html: string
  toc: TocItem[]
}

const MERMAID_FENCE = /^mermaid\b/i

/**
 * 正文文字链接的语义类（0.8 定案：装饰由白名单赋予）
 *
 * `.prose a.md-link` 才画那条双层下划线（常显细线 + hover 生长条）；相册、
 * 引用角标、标题锚点、mention 徽章、脚注、链接卡等 `<a>` 不挂这个类，因此默认
 * 就是普通链接——装饰是有意赋予的，不是所有链接默认继承后再逐个 `background: none`。
 *
 * 链接内容里包着媒体元素时不挂类：`[![alt](img)](href)`（图片即链接）与文字+
 * 图片混排都算整块媒体点击区，画上下划线会横穿图片。判定放在字符串层做，不引
 * HTML 解析依赖——产出物受控，只需回答「这条链接里有没有媒体元素」这一个事实。
 */
const MEDIA_IN_LINK = /<(?:img|picture|video|audio|svg|canvas)\b/i

/** 文字链接的 class 属性；含媒体元素时返回空串（不挂语义类） */
function textLinkClass(inner: string): string {
  return MEDIA_IN_LINK.test(inner) ? '' : ' class="md-link link-grow"'
}

function renderTex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'html',
      trust: false,
    })
  } catch {
    // 公式语法错误不影响正文：原样展示 TeX 源码
    return `<code class="katex-error">${escapeText(tex)}</code>`
  }
}

/**
 * Mermaid 只放源码与容器，渲染交给客户端补水组件。
 * 源码同时登记进本次渲染的 `sources`：安全边界只信任登记过的容器，
 * 作者手写同结构 HTML 无法凭 class + data 属性让客户端去渲染任意图表。
 */
function renderMermaid(code: string, sources: Set<string>): string {
  const encoded = Buffer.from(code, 'utf8').toString('base64')
  sources.add(encoded)
  return [
    `<div class="mermaid-block" data-mermaid-src="${encoded}">`,
    `<pre><code>${escapeText(code)}</code></pre>`,
    '</div>',
  ].join('')
}

/**
 * 数学扩展
 * 行内：$...$（首尾不允许空白，避免误吞金额 "$5"）
 * 块级：$$ ... $$
 *
 * 每次调用返回新对象：扩展注册只发生在引擎构造阶段，不同渲染任务之间不共享可变配置。
 */
function createMathExtensions(): MarkedExtension {
  return {
    extensions: [
      {
        name: 'blockMath',
        level: 'block',
        start(src: string) {
          const index = src.search(/^\$\$/m)
          return index >= 0 ? index : undefined
        },
        tokenizer(src: string) {
          const match = /^\$\$\n?([\s\S]*?)\n?\$\$(?:[ \t]*\n+|$)/.exec(src)
          if (!match) return undefined
          return { type: 'blockMath', raw: match[0], text: (match[1] ?? '').trim() }
        },
        renderer(token) {
          const tex = typeof token.text === 'string' ? token.text : ''
          return `<div class="math-block">${renderTex(tex, true)}</div>`
        },
      },
      {
        name: 'inlineMath',
        level: 'inline',
        start(src: string) {
          const index = src.search(/\$(?!\$)/)
          return index >= 0 ? index : undefined
        },
        tokenizer(src: string) {
          const match = /^\$(?![\s$])((?:\\.|[^\\$\n])+?)\$(?![\d$])/.exec(src)
          if (!match) return undefined
          return { type: 'inlineMath', raw: match[0], text: match[1] ?? '' }
        },
        renderer(token) {
          const tex = typeof token.text === 'string' ? token.text : ''
          return renderTex(tex, false)
        },
      },
    ],
  }
}

/** 一次渲染任务的全部可变状态（不允许跨任务复用） */
interface RenderState {
  /** 界面语言：正文里由主题生成的标签（锚点、提示、脚注）跟着它走 */
  locale: Locale
  toc: TocItem[]
  /** 渲染器真实产出的标题 id（含不进 TOC 的 h1 / h4+），安全边界据此保留 id */
  headingIds: Set<string>
  /** 渲染器真实产出的 Mermaid 源码 */
  mermaidSources: Set<string>
  /** 渲染器真实产出的相册容器 id，安全边界据此保留容器属性 */
  galleryIds: Set<string>
  /** 文档级已占用的 HTML id：标题锚点与脚注共用，保证跨命名空间唯一 */
  usedIds: Set<string>
  /** 本次渲染的脚注状态（定义、编号、返回锚点），随任务回收 */
  footnotes: FootnoteState
  /** 渲染器真实产出的提及链接：安全边界据此只保留 `md-mention*` 样式类 */
  mentionHrefs: Set<string>
  /**
   * 正文图的原始宽高，按地址索引（来自 core 的附件元数据）。
   *
   * 命中就给 `<img>` 输出 `width` / `height`，浏览器据此在下载前算出
   * `aspect-ratio` 并占好位；没命中就什么都不加——**不猜比例**。
   */
  imageSizes: ReadonlyMap<string, ImageSize>
  /**
   * 正文图的占位信息（主色 / blurhash / thumbhash），按地址索引。
   * 命中就给 `<img>` 输出 data 属性与主色兜底，客户端 enhancer 再把 hash 解成模糊背景。
   */
  imagePlaceholders: ReadonlyMap<string, ImagePlaceholder>
  /**
   * 链接卡片数据，按文档里那条 URL 的原文索引。
   *
   * 形状与 mx core `enrichments` 一致，服务端原样透传即可（普通对象或 Map 都收）：
   * 有键 -> 独占段落的链接渲染成卡片；本站开了卡片但这条没数据 -> 占位卡；
   * 整张表为空（本站没有这项能力）-> 保持普通链接，渲染结果与 0.6 逐字节一致。
   */
  enrichments: ReadonlyMap<string, EnrichmentResult>
  /**
   * 正在渲染脚注定义体。
   *
   * 脚注里那条 URL 是**引用来源**，就该是一条链接：缩在编号列表里的一张卡既打断
   * 列表编号，又会把「这条注」变成一屏卡片墙。卡片只属于正文。
   */
  inFootnote: boolean
}

/** `renderMarkdown` 的可选输入 */
export interface RenderOptions {
  /** 见 `imageSizeIndex()`；不传则所有图都不带尺寸（旧行为） */
  imageSizes?: ReadonlyMap<string, ImageSize>
  /** 见 `imagePlaceholderIndex()`；不传则图片没有模糊占位（旧行为） */
  imagePlaceholders?: ReadonlyMap<string, ImagePlaceholder>
  /** 链接卡片数据（见 `RenderState.enrichments`）；不传则不出卡片 */
  enrichments?: EnrichmentIndex
}

/**
 * 认领一个文档级 id。
 *
 * 标题 slug 与脚注 id 都经过这里，因此「标题恰好叫 fn 1」与「第 1 条脚注」不会撞出
 * 重复 id；撞名时统一追加 `-2`、`-3`。作者手写 id 不参与分配（清洗阶段直接丢弃）。
 */
function claimId(state: RenderState, base: string): string {
  let id = base
  let suffix = 2
  while (state.usedIds.has(id)) {
    id = `${base}-${suffix}`
    suffix += 1
  }
  state.usedIds.add(id)
  return id
}

/**
 * 脚注引用处出卡（对齐 Kami 的 `footnoteRef` 规则）。
 *
 * 作者把「相关阅读」写成脚注：正文里一个 `[^1]`，定义里一条 URL。Kami 会在**引用位置**
 * 直接渲染 `<LinkCard>`，卡片因此出现在正文中；Folio 若只在文末脚注列表里出卡，
 * 正文就永远看不到卡片。
 *
 * 判据：这段里引用了某个脚注，而该脚注的定义**整条就是一个链接**、且这条 URL 有数据。
 * 卡片由此挂在该段落之后（块级，不塞进 `<p>` 里）。脚注列表里的链接保持链接。
 */
function footnoteCardFor(state: RenderState, token: Tokens.Paragraph): string {
  if (state.inFootnote) return ''
  const ref = (token.tokens ?? []).find((item) => item.type === 'footnoteRef') as
    { label?: string } | undefined
  const label = ref?.label
  if (!label) return ''

  const definition = state.footnotes.definitions.get(label) ?? []
  const only = definition.length === 1 ? definition[0] : undefined
  if (only?.type !== 'paragraph') return ''

  const inner = (only as Tokens.Paragraph).tokens ?? []
  if (inner.length !== 1 || inner[0]?.type !== 'link') return ''

  const href = safeUrl((inner[0] as Tokens.Link).href)
  if (!href) return ''

  const data = pickEnrichment(state.enrichments, href)
  return (data && renderLinkCard(data, href)) || ''
}

function createRenderer(state: RenderState): Renderer {
  const slugify = createSlugger()
  const renderer = new Renderer()

  renderer.heading = function (this: Renderer, token: Tokens.Heading): string {
    const inner = this.parser.parseInline(token.tokens)
    const plain = stripHtml(inner)
    const id = claimId(state, slugify(plain))
    // 标题钳位 / 锚点 / TOC 深度三位一体（0.7 定案 docs/MARKDOWN-STYLE.md §5 / §9）：
    //   ① depth 钳到 ≤4 —— 超深标题不产出 h5/h6（正常内容里 h5/h6 不该存在，
    //      CSS 侧对 h5/h6 兜底同 h4，只防作者手写 raw HTML 落 globals 基线）；
    //   ② 所有产出的标题（含不进 TOC 的 h1 / h4+）都带锚点，可被链接跳转；
    //   ③ TOC 只收 h2 / h3 —— h4 起有锚点但不进目录。
    // 三者是同一个决定的三面，改其一必须三处同批（prose.css 标题规则、本函数、Toc 类型）。
    const depth = Math.min(4, Math.max(1, token.depth))

    state.headingIds.add(id)
    if (depth === 2 || depth === 3) {
      state.toc.push({ id, text: plain, depth })
    }

    return [
      `<h${depth} id="${escapeAttribute(id)}">`,
      inner,
      `<a class="heading-anchor" href="#${escapeAttribute(id)}" aria-label="${escapeAttribute(
        t(state.locale, 'markdown.anchor'),
      )}">#</a>`,
      `</h${depth}>`,
    ].join('')
  }

  /**
   * 段落：独占一条裸链接时尝试出卡片（mx 扩展）。
   *
   * 判定：**这个段落里只有这一个链接**（带不带文字都算）。与上游同一条判据——
   * Shiro 的 `MParagraph` 判 `children.length === 1`，core 的 `pickSingleLinkParagraph`
   * 判「段落里正好一个 link token」，两者都不看链接文字是什么。
   * 句中的链接（段落里还有别的节点）一律保持正文样式，不会变成卡。
   *
   * 命中但 `enrichments` 里没有这条 URL 时，产出**占位卡**而不是退回普通链接：
   * 裸链接是作者声明「这里是一张卡」，退成下划线等于悄悄抹掉这个声明。占位卡里
   * 写明失败原因（不弹 toast），数据回填后刷新即可。
   */
  renderer.paragraph = function (this: Renderer, token: Tokens.Paragraph): string {
    const tokens = token.tokens ?? []
    const sole = tokens.length === 1 ? tokens[0] : undefined
    if (!state.inFootnote && sole?.type === 'link') {
      const link = sole as Tokens.Link
      // 危险协议不进卡片（safeUrl 已经返回 null，这里不再重复判定 href）
      const href = safeUrl(link.href)
      if (href) {
        const data = pickEnrichment(state.enrichments, href)
        const card = data ? renderLinkCard(data, href) : null
        if (card) return card
        // 占位只在「本站确实开了 enrichment、这条却没解析出来」时出现：
        // 整张表是空的说明这个站没有这项能力（或整篇都是新导入的），
        // 那种情况下满篇报错没有意义，保持普通链接
        if (state.enrichments.size > 0) {
          const placeholder = renderLinkCardPlaceholder(href)
          if (placeholder) return placeholder
        }
      }
    }
    const html = Renderer.prototype.paragraph.call(this, token)
    const card = footnoteCardFor(state, token)
    return card ? `${html}${card}` : html
  }

  renderer.code = function (token: Tokens.Code): string {
    const highlighted = (token as Tokens.Code & { folioHtml?: string }).folioHtml
    if (highlighted) return highlighted
    return plainCodeBlock(token.text, parseFenceInfo(token.lang))
  }

  renderer.link = function (this: Renderer, token: Tokens.Link): string {
    const inner = this.parser.parseInline(token.tokens)
    // 危险协议（javascript: / data: / vbscript: …）不产出链接，只保留链接文字
    const href = safeUrl(token.href)
    if (!href) return inner

    const isExternal = /^https?:\/\//i.test(href)
    const attrs = [
      textLinkClass(inner),
      `href="${escapeAttribute(href)}"`,
      token.title ? `title="${escapeAttribute(token.title)}"` : '',
      isExternal ? 'target="_blank" rel="noopener noreferrer"' : '',
    ]
      .filter(Boolean)
      .join(' ')
    return `<a ${attrs}>${inner}</a>`
  }

  /**
   * 表格：外面套一层横向滚动容器。
   *
   * 表格本身是 `width: max-content; max-width: 100%`，列数一多就被压到换行 ——
   * 桌面 4 列以上的表格会挤成一根竖条，比溢出更难读。套一层 `overflow-x` 容器后
   * 表格可以按内容宽度排开（`min-width: max-content`），超出部分横向滚动，列宽不再
   * 被容器宽度绑架；窄表仍是内容宽度、由容器居中，和原来的观感一致。
   *
   * 用 `Renderer.prototype.table` 取默认输出而不是自己拼 cells：单元格的 `align`
   * 对齐、转义都由 marked 负责，这里只加外壳，避免两套表格 HTML 慢慢走岔。
   */
  renderer.table = function (this: Renderer, token: Tokens.Table): string {
    const table = Renderer.prototype.table.call(this, token)
    return `<div class="md-table">${table}</div>`
  }

  renderer.image = function (token: Tokens.Image): string {
    const src = safeUrl(token.href, 'image')
    // 图片只允许 http / https；其余协议不渲染，避免 data: / javascript: 载体
    if (!src) return ''

    const alt = token.text ?? ''
    // 命中附件元数据才写尺寸。`height: auto` 的排版规则配合这两个属性，
    // 浏览器用它们推出的比例占位，图片下载完成不再推动下面的内容。
    const size = state.imageSizes.get(src)
    const dimensions = size ? ` width="${size.width}" height="${size.height}"` : ''
    // 占位：主色是零 JS 兜底（直接写 background-color，过 sanitize 的颜色白名单），
    // hash 走 data 属性交给客户端解码；两样都没有就一个属性都不写，输出与旧版一致。
    const ph = state.imagePlaceholders.get(src)
    const placeholderAttrs = ph
      ? [
          ph.accent ? ` data-accent="${escapeAttribute(ph.accent)}" style="background-color:${escapeAttribute(ph.accent)}"` : '',
          ph.blurHash ? ` data-blurhash="${escapeAttribute(ph.blurHash)}"` : '',
          ph.thumbHash ? ` data-thumbhash="${escapeAttribute(ph.thumbHash)}"` : '',
        ].join('')
      : ''
    const img = `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}"${dimensions}${placeholderAttrs} loading="lazy" decoding="async"${token.title ? ` title="${escapeAttribute(token.title)}"` : ''} />`
    if (!alt) return img
    return `<figure>${img}<figcaption>${escapeText(alt)}</figcaption></figure>`
  }

  return renderer
}

/**
 * 构造一次渲染任务专用的引擎。
 *
 * marked 的扩展（renderer / walkTokens）注册在实例上，实例状态在解析期间可被读取。
 * 因此**不能**跨请求共享实例：并发时后一次 `use()` 会覆盖前一次的 renderer，
 * 于是 A 文章的标题被写进 B 文章的 TOC；同一个实例反复 `use()` 还会把 walkTokens
 * 链式包裹，导致高亮回调随渲染次数累积。
 * 这里每次调用都新建实例，TOC 收集器、slug 计数器、高亮闭包全部属于当前任务。
 */
function createMarkdownEngine(state: RenderState): Marked {
  const engine = new Marked({ gfm: true, breaks: false, async: true })
  engine.use(createMathExtensions())
  // 行内标记要先于块级容器注册：`|| … ||` 只可能出现在行内位置
  engine.use(createInlineMarkExtensions())
  // 提示块 / 横幅 / 折叠块（`:::`）与 GitHub Alerts（`> [!NOTE]`）各自独立成块
  engine.use(createContainerExtension(state.locale))
  engine.use(createAlertExtension(state.locale))
  // 相册/轮播：解析与 HTML 产出在 ./gallery，这里只把登记回调接进当前任务的状态
  engine.use(createGalleryExtension((id) => state.galleryIds.add(id), state.imageSizes, state.imagePlaceholders))
  // 脚注：定义与编号都挂在本次渲染的状态上，id 走文档级 claimId（与标题共用占用表）
  engine.use(createFootnoteExtension(state.footnotes, (base) => claimId(state, base)))
  // 提及：URL 由平台常量表拼出，登记真实产出的 href 供清洗阶段校验样式类
  engine.use(createMentionExtension((href) => state.mentionHrefs.add(href)))
  engine.use({
    renderer: createRenderer(state),
    walkTokens: async (token) => {
      if (token.type !== 'code') return
      const code = token as Tokens.Code
      const info = code.lang ?? ''
      const casted = code as Tokens.Code & { folioHtml?: string }
      const fence = parseFenceInfo(info)

      if (MERMAID_FENCE.test(info.trim())) {
        casted.folioHtml = renderMermaid(code.text, state.mermaidSources)
        return
      }
      casted.folioHtml = await highlightCode(code.text, fence)
    },
  })
  return engine
}

/**
 * 渲染 Markdown 为 HTML + TOC
 *
 * 渲染器只输出受控标签，但正文允许手写原始 HTML，最终统一过一遍安全边界
 * （见 `./sanitize`）：标签/属性白名单 + URL 协议白名单 + 事件处理器清除。
 */
export async function renderMarkdown(
  markdown: string,
  locale: Locale = DEFAULT_LOCALE,
  options: RenderOptions = {},
): Promise<RenderedContent> {
  const state: RenderState = {
    locale,
    toc: [],
    headingIds: new Set(),
    mermaidSources: new Set(),
    galleryIds: new Set(),
    usedIds: new Set(),
    footnotes: createFootnoteState(locale),
    mentionHrefs: new Set(),
    imageSizes: options.imageSizes ?? new Map(),
    imagePlaceholders: options.imagePlaceholders ?? new Map(),
    enrichments: toEnrichmentIndex(options.enrichments),
    inFootnote: false,
  }
  const engine = createMarkdownEngine(state)
  const html = await engine.parse(markdown)

  // 脚注列表挂在正文之后：它由本模块产出（不是作者输入），同样要过一遍清洗
  // 脚注定义体的渲染走同一个 parser：期间关掉卡片，脚注里只留链接
  state.inFootnote = true
  const footnotesHtml = renderFootnoteList(state.footnotes)
  state.inFootnote = false

  const sanitized = sanitizeRenderedHtml(
    `${typeof html === 'string' ? html : ''}${footnotesHtml}`,
    {
      headingIds: state.headingIds,
      mermaidSources: state.mermaidSources,
      galleryIds: state.galleryIds,
      imagePlaceholders: state.imagePlaceholders,
      footnoteIds: state.footnotes.trustedIds,
      mentionHrefs: state.mentionHrefs,
    },
  )
  return { html: sanitized, toc: state.toc }
}

/**
 * 只渲染行内 Markdown（摘要、图注等）
 *
 * 独立构造同步引擎：不能复用异步实例（marked 禁止在 async 实例上按 sync 解析），
 * 同时行内场景不输出图片与原始 HTML。
 *
 * 提及也在这里注册：它不依赖任何文档级状态（URL 由平台常量表拼出），
 * 摘要 / 图注里出现 `{GH@name}` 时能正常成为链接，而不是露出一串花括号。
 */
export function renderInline(markdown: string): string {
  // 提及只需要「本次调用产出了哪些链接」，是纯函数级状态，与文章渲染无关
  const mentionHrefs = new Set<string>()
  const engine = new Marked({ gfm: true, breaks: false, async: false })
  engine.use(createMathExtensions())
  engine.use(createMentionExtension((href) => mentionHrefs.add(href)))

  const renderer = new Renderer()
  renderer.image = () => ''
  renderer.html = () => ''
  renderer.link = function (this: Renderer, token: Tokens.Link): string {
    const inner = this.parser.parseInline(token.tokens)
    const href = safeUrl(token.href)
    // 与正文同一套语义类：摘要 / 公告里的文字链接同样吃编辑式下划线。
    // 图片在 renderInline 里已被 `renderer.image = () => ''` 抹掉，含媒体元素的
    // 判断在这里通常命中不到，但保留同一条规则，避免两处出口各写一份判断。
    return href
      ? `<a${textLinkClass(inner)} href="${escapeAttribute(href)}">${inner}</a>`
      : inner
  }

  const html = engine.parseInline(markdown, { renderer })
  return sanitizeRenderedHtml(typeof html === 'string' ? html : '', { mentionHrefs })
}
