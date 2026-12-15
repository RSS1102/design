import { normalizeCustomCssList } from './css-url'
import {
  parseIconStylesheets,
  parseSocialIcon,
  parseSocialItems,
  safeSocialColor,
  safeSocialUrl,
} from './social'
import {
  BACKGROUND_OPACITY_MAX,
  DONATE_LABEL_MAX,
  DONATE_NAME_MAX,
  DONATE_QRCODE_MAX,
  DONATE_URL_MAX_LENGTH,
  FOOTER_LINK_TITLE_MAX,
  FOOTER_LINK_URL_MAX_LENGTH,
  FOOTER_SECTION_LINK_MAX,
  FOOTER_SECTION_MAX,
  FOOTER_SECTION_NAME_MAX,
  FRIEND_ANNOUNCEMENT_MAX,
  HERO_DESCRIPTION_MAX,
  HERO_TEMPLATE_CLASS_MAX,
  HERO_TEMPLATE_MAX,
  HERO_TEMPLATE_TEXT_MAX,
  HOME_LIMIT_MAX,
  HOME_LIMIT_MIN,
  HOME_MORE_ITEM_MAX,
  HOME_MORE_TITLE_MAX,
  SINCE_MIN,
  cloneDefaultThemeConfig,
} from './defaults'
import type {
  FriendLinkVisibleState,
  ThemeAmbient,
  ThemeBackground,
  ThemeConfig,
  ThemeCustom,
  ThemeDecoration,
  ThemeDonate,
  ThemeDonateQrcode,
  ThemeFooter,
  ThemeFooterLink,
  ThemeFooterLinkSection,
  ThemeFriends,
  ThemeHero,
  ThemeHeroTitleElement,
  ThemeHomepage,
  ThemeHomepageMore,
  ThemeHomepageMoreItem,
  ThemeHomepageSection,
  ThemeIcp,
  ThemeSocial,
} from './types'

/**
 * Theme 配置解析
 *
 * 输入是后端已解析好的 JSON 对象（见 types.ts 的协议说明），
 * 这里做三件事：形状校验、字段级降级、收敛到安全值域。
 *
 * 设计原则：**单个字段非法不影响其它字段**。
 * 一个写错的 ICP 链接不应该让整块首页配置失效，所以每个子解析器
 * 都独立返回「解析结果或默认值」，而不是遇到问题就返回空配置。
 *
 * 所有子解析器只读取自己认识的键，其余键直接忽略——不做「白名单校验
 * 失败就整体拒绝」。这样后端加字段不会让旧主题崩掉。
 */

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 取嵌套对象；不是对象就返回空对象，让下游的统一降级逻辑接管 */
function record(value: unknown): UnknownRecord {
  return isRecord(value) ? value : {}
}

function readBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function readString(value: unknown, max?: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return max ? trimmed.slice(0, max) : trimmed
}

function readInt(value: unknown, min: number, max: number): number | null {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(parsed)) return null
  return Math.min(max, Math.max(min, Math.trunc(parsed)))
}

/**
 * 只接受 http(s) 绝对地址。
 *
 * `javascript:`、`data:`、协议相对 `//host` 一律拒绝——后者会继承当前协议，
 * 在多域名部署下可能指向预期之外的主机。
 */
export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    // 明确排除无协议相对地址（new URL 在有 base 时才成立，这里没有 base）
    if (!/^https?:\/\//i.test(trimmed)) return null
    return url.toString()
  } catch {
    return null
  }
}

/* ── site ──────────────────────────────────────────────────── */

/**
 * favicon 地址校验。
 *
 * 与 `safeHttpUrl` 不同，这里额外接受站内根路径（`/favicon.svg`）——这是 Kami
 * `site.favicon` 的默认值形态。仍然拒绝：
 *   - 协议相对 `//host`：会继承当前协议，多域名部署下指向意外主机；
 *   - `javascript:` / `data:` 等伪协议：favicon 里没有任何合法用途；
 *   - 相对路径 `favicon.svg`（不带 `/`）：在嵌套路由下会解析到错误路径。
 */
export function safeFaviconUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('//')) return null
  if (/^[a-z][a-z\d+.-]*:/i.test(trimmed)) {
    try {
      const url = new URL(trimmed)
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString()
    } catch {
      return null
    }
    return null
  }
  if (trimmed.startsWith('/')) return trimmed
  return null
}

function parseSite(value: unknown): { favicon: string | null } {
  return { favicon: safeFaviconUrl(record(value).favicon) }
}

/* ── footer ─────────────────────────────────────────────────── */

function parseSince(value: unknown, currentYear: number): number | null {
  // 非法年份必须降级为 null，而不是被 clamp 到下限：
  // clamp 会把 `since: 1800` 悄悄变成 1990，展示上是错的年份。
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10)
  if (!Number.isFinite(parsed)) return null
  const year = Math.trunc(parsed)
  if (year < SINCE_MIN || year > currentYear + 1) return null
  return year
}

function parseFooterIcp(value: unknown): ThemeIcp {
  const source = record(value)
  const label = readString(source.label, 64)
  const enabled = readBool(source.enabled, label !== null)
  if (!enabled || !label) return { enabled: false, label: null, url: null }
  return {
    enabled: true,
    label,
    // 链接非法时降级为 null，UI 会退到官方备案查询入口，而不是渲染坏地址
    url: safeHttpUrl(source.url),
  }
}

/**
 * 站内路径或 http(s) 绝对地址。
 *
 * 页脚链接的**主要用途是站内导航**（线上实例配置的就是 `/about`、`/friends`
 * 这种根相对路径），所以不能只收绝对 URL。安全边界仍然明确：
 *   - 允许 `https://…` / `http://…`
 *   - 允许以单个 `/` 开头的根相对路径
 *   - 拒绝 `//host`（协议相对，会继承当前协议并指向外部主机）
 *   - 拒绝 `javascript:` / `data:` 等一切非 http 协议
 */
export function safeNavHref(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null

  // 根相对路径：必须以单个 / 开头，且不能是 //host
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return null
    // 退格符 / 制表符换行等控制字符会让 URL 解析与展示产生分歧，直接拒绝
    if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null
    return trimmed
  }

  return safeHttpUrl(trimmed)
}

function safeFooterHref(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > FOOTER_LINK_URL_MAX_LENGTH) return null
  return trimmed.startsWith('/') ? safeNavHref(trimmed) : safeSocialUrl(trimmed)
}

function parseFooterLink(value: unknown): ThemeFooterLink | null {
  if (!isRecord(value)) return null

  const name = readString(value.name, FOOTER_LINK_TITLE_MAX)
  const href = safeFooterHref(value.href)
  if (!name || !href) return null

  const internal = href.startsWith('/')
  const external = typeof value.external === 'boolean' ? value.external : !internal
  // external 是渲染语义，不允许与地址类型矛盾：/about 不能伪装成外链，
  // https://… 也不能伪装成站内路径。
  if (external === internal) return null

  return { name, href, external }
}

function parseFooterLinkSection(value: unknown): ThemeFooterLinkSection | null {
  if (!isRecord(value)) return null
  const name = readString(value.name, FOOTER_SECTION_NAME_MAX)
  if (!name || !Array.isArray(value.links)) return null

  const links: ThemeFooterLink[] = []
  const seen = new Set<string>()
  for (const raw of value.links) {
    if (links.length >= FOOTER_SECTION_LINK_MAX) break
    const link = parseFooterLink(raw)
    if (!link || seen.has(link.href)) continue
    seen.add(link.href)
    links.push(link)
  }

  return links.length > 0 ? { name, links } : null
}

function parseFooterLinkSections(value: unknown): ThemeFooterLinkSection[] {
  if (!Array.isArray(value)) return []
  const sections: ThemeFooterLinkSection[] = []
  for (const raw of value) {
    if (sections.length >= FOOTER_SECTION_MAX) break
    const section = parseFooterLinkSection(raw)
    if (section) sections.push(section)
  }
  return sections
}

export function parseFooter(value: unknown, currentYear: number): ThemeFooter {
  const source = record(value)
  return {
    since: parseSince(source.since, currentYear),
    icp: parseFooterIcp(source.icp),
    linkSections: parseFooterLinkSections(source.linkSections),
  }
}

/* ── social ─────────────────────────────────────────────────── */

/**
 * 解析 Social 配置。
 *
 * 只有一种形态：`items[]`，每个项目自带 URL / 标题 / 图标 / 颜色。
 *
 * 刻意**不再接受**旧的 `order` + `icons` 字段。旧形态的语义是「按平台名
 * 排序、按平台名覆盖图标」，而平台名恰恰是新结构要摆脱的东西——同一平台
 * 允许多个项目之后，「平台名 → 某个图标」这个映射就没有唯一解了。
 * 保留它只会让两套语义长期并存，所以直接不支持；写了也不会生效。
 */
function parseSocial(value: unknown): ThemeSocial {
  const source = record(value)
  // snake_case（YAML 习惯）与 camelCase（JS 习惯）都接受：
  // Snippet 是手写的，纠结大小写只会制造无谓的报错。
  const rawStylesheets = source.icon_stylesheets ?? source.iconStylesheets

  return {
    enabled: readBool(source.enabled, true),
    items: parseSocialItems(source.items),
    iconStylesheets: parseIconStylesheets(rawStylesheets).urls,
  }
}

/* ── hero ───────────────────────────────────────────────────── */

/**
 * Hero 标题模板允许的 HTML 标签白名单。
 *
 * 只接受安全的内联/块级标签：script、style、iframe 等一概拒绝。
 * br 是特殊的：没有 text，只起换行作用。
 */
const VALID_HERO_ELEMENT_TYPES = new Set(['h1', 'h2', 'span', 'code', 'br'])

function parseHeroTitleElement(value: unknown): ThemeHeroTitleElement | null {
  if (!isRecord(value)) return null

  const rawType = typeof value.type === 'string' ? value.type.toLowerCase() : ''
  if (!VALID_HERO_ELEMENT_TYPES.has(rawType)) return null

  const type = rawType as ThemeHeroTitleElement['type']

  // br 类型不需要 text 和 class
  if (type === 'br') return { type, text: null, class: null }

  const text = readString(value.text, HERO_TEMPLATE_TEXT_MAX)
  // 非 br 元素必须有文字内容，空元素没有存在意义
  if (!text) return null

  const cls = readString(value.class, HERO_TEMPLATE_CLASS_MAX)

  return { type, text, class: cls }
}

/**
 * 解析 Hero 配置。
 *
 * 返回 null 表示不配置 Hero（使用经典布局）。
 * 只有 `title.template` 至少有一个有效元素时才认为配置有效——
 * 光有 description 没有标题的 Hero 没有意义。
 */
export function parseHero(value: unknown): ThemeHero | null {
  if (!isRecord(value)) return null

  const titleSource = record(value.title)
  const rawTemplate = titleSource.template

  if (!Array.isArray(rawTemplate)) return null

  const template: ThemeHeroTitleElement[] = []
  for (const raw of rawTemplate) {
    if (template.length >= HERO_TEMPLATE_MAX) break
    const element = parseHeroTitleElement(raw)
    if (element) template.push(element)
  }

  // 没有有效的标题元素，退化为经典布局
  if (template.length === 0) return null

  const description = readString(value.description, HERO_DESCRIPTION_MAX)

  return {
    title: { template },
    description,
  }
}

/* ── homepage ───────────────────────────────────────────────── */

function parseHomepageSection(
  value: unknown,
  fallback: ThemeHomepageSection,
): ThemeHomepageSection {
  const source = record(value)
  const enabled = readBool(source.enabled, fallback.enabled)
  // limit 为 0 的 profile 没有意义，只对 articles/notes 生效
  const rawLimit = source.limit
  const limit =
    rawLimit === undefined
      ? fallback.limit
      : (readInt(rawLimit, HOME_LIMIT_MIN, HOME_LIMIT_MAX) ?? fallback.limit)
  return { enabled, limit }
}

export function parseHomepage(value: unknown, fallback: ThemeHomepage): ThemeHomepage {
  const source = record(value)
  return {
    profile: parseHomepageSection(source.profile, fallback.profile),
    articles: parseHomepageSection(source.articles, fallback.articles),
    notes: parseHomepageSection(source.notes, fallback.notes),
    more: parseHomepageMore(source.more, fallback.more),
    hero: parseHero(source.hero),
  }
}

/* ── homepage.more ─────────────────────────────────────────── */

/**
 * 只解析自定义链接。
 *
 * 点赞 / 订阅是组件内置的固定入口，配置里写它们没有任何意义——老配置里
 * `type: like` 这类条目没有 `url`，会在下面被 `safeNavHref` 判掉，
 * 属「不兼容旧配置」而不是「悄悄当成链接」。
 */
function parseHomepageMoreItem(value: unknown): ThemeHomepageMoreItem | null {
  if (!isRecord(value)) return null

  const title = readString(value.title, HOME_MORE_TITLE_MAX)
  if (!title) return null

  const url = safeNavHref(value.url)
  if (!url) return null

  const rawIcon = record(value.icon)
  const icon = rawIcon.type && rawIcon.name ? parseSocialIcon(rawIcon) : null
  const color = safeSocialColor(value.color)

  return { title, url, icon, color }
}

function parseHomepageMore(value: unknown, fallback: ThemeHomepageMore): ThemeHomepageMore {
  const source = record(value)
  if (!Array.isArray(source.items)) return { items: fallback.items }

  const items: ThemeHomepageMoreItem[] = []
  for (const raw of source.items) {
    if (items.length >= HOME_MORE_ITEM_MAX) break
    const item = parseHomepageMoreItem(raw)
    if (item) items.push(item)
  }

  return { items }
}

/* ── donate ─────────────────────────────────────────────────── */

/**
 * 二维码列表解析。
 *
 * 与 `src/features/donate/config.ts` 的消费层是**两道理性校验**：
 * 这里保证进入 `ThemeConfig` 的值本身是干净数据（其它消费者也能安全使用），
 * 消费层再校验一次，因为「配置是不可信输入」这条不能因为上游校验过就作废。
 *
 * 规则刻意与消费层逐条一致：同一 URL 只留第一条、非法条目跳过而不是整组拒绝、
 * 名称缺省用序号兜底、顺序即配置顺序（顺序决定展示顺序）。
 */
export function parseDonateQrcodes(value: unknown): ThemeDonateQrcode[] {
  if (!Array.isArray(value)) return []

  const qrcodes: ThemeDonateQrcode[] = []
  const seen = new Set<string>()

  for (const item of value) {
    if (qrcodes.length >= DONATE_QRCODE_MAX) break
    if (!isRecord(item)) continue

    if (typeof item.url !== 'string' || item.url.length > DONATE_URL_MAX_LENGTH) continue
    const url = safeHttpUrl(item.url)
    if (!url || seen.has(url)) continue
    seen.add(url)

    const name = readString(item.name, DONATE_NAME_MAX) ?? `二维码 ${qrcodes.length + 1}`
    qrcodes.push({ name, url })
  }

  return qrcodes
}

function parseDonate(value: unknown, fallback: ThemeDonate): ThemeDonate {
  const source = record(value)

  return {
    // 只有显式 true 才开启：`'true'` / `1` / 缺省都等于关闭，
    // 避免「配置写错但看起来开了」的入口出现。
    enabled: source.enabled === true,
    label: readString(source.label, DONATE_LABEL_MAX) ?? fallback.label,
    qrcode: parseDonateQrcodes(source.qrcode),
    pagesUrl:
      typeof source.pagesUrl === 'string' && source.pagesUrl.length <= DONATE_URL_MAX_LENGTH
        ? safeHttpUrl(source.pagesUrl)
        : null,
  }
}

/* ── custom ─────────────────────────────────────────────────── */

/**
 * 自定义样式：只解析外部 URL 数组。
 *
 * 值得写下来的取舍：
 *   - **拒绝内联 CSS 字符串**。旧实现接受 `custom.css: "..."` 并在服务端
 *     注入 `<style>`，但那要求「把配置里的文本原样放进 HTML」。改成 URL 后，
 *     配置只能决定加载哪个文件，无法决定 HTML 里出现什么。
 *   - **单条非法只跳过该条**，不像旧版遇到违规就整体拒绝：URL 之间没有
 *     「写一半更危险」的问题，一条坏 CDN 不该让整组样式失效。
 *   - **不做静默纠正**。写成相对路径就跳过，不改写成绝对地址——猜主机名
 *     会让配置作者不知道最终指向哪里。
 */
function parseCustom(value: unknown): ThemeCustom {
  const source = record(value)
  // 旧的内联写法（字符串）在这里自然落空：normalizeCustomCssList 只认数组。
  const { urls } = normalizeCustomCssList(source.css)
  return { css: urls }
}

/* ── friends ────────────────────────────────────────────────── */

/**
 * 可见状态白名单的**唯一**词表。
 *
 * 数组而不是 Set，是为了让顺序确定（配置顺序无关，输出按此顺序去重后排列，
 * 测试与调试时不必关心 Set 的迭代细节）；匹配是**精确相等**，不做大小写折叠、
 * 不做 trim —— 写错就是非法项，而不是被悄悄纠正成一个能生效的值。
 */
const FRIEND_VISIBLE_STATE_NAMES: readonly FriendLinkVisibleState[] = ['pass', 'pending', 'expired']

function isFriendVisibleState(value: unknown): value is FriendLinkVisibleState {
  return (
    typeof value === 'string' && (FRIEND_VISIBLE_STATE_NAMES as readonly string[]).includes(value)
  )
}

/**
 * 解析可见状态白名单。
 *
 * 返回 `null` 表示「这份配置没有给出可用的白名单」，由调用方回退默认值。
 * 三条规则都是 fail-closed：
 *   - 不是数组 → null（不是「猜测配置作者想要什么」）；
 *   - 逐项过滤，非法项（数字、`blocked`、`rejected`、未知字符串、null、对象）
 *     直接丢弃，不降级成 `pass`，也不让整个数组作废；
 *   - 过滤后为空 → null（全非法与空数组都回到默认，而不是「一个都不显示」，
 *     否则一次写错就会把整页友链清空）。
 */
export function parseFriendVisibleStates(value: unknown): FriendLinkVisibleState[] | null {
  if (!Array.isArray(value)) return null

  const states: FriendLinkVisibleState[] = []
  for (const raw of value) {
    if (!isFriendVisibleState(raw) || states.includes(raw)) continue
    states.push(raw)
  }

  return states.length > 0 ? states : null
}

/**
 * 解析公告。
 *
 * 只有非空字符串才算「有公告」：
 *   - 非字符串（对象 / 数字 / null）→ null，交给渲染层跳过整个容器；
 *   - 超长 → null（**整字段丢弃，不截断**，理由见 FRIEND_ANNOUNCEMENT_MAX）；
 *   - 只有空白字符 → null，否则页面上会出现一个空盒子。
 * 内容本身不做 trim：Markdown 的前导空格是有意义的（缩进代码块）。
 */
export function parseFriendAnnouncement(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (value.length > FRIEND_ANNOUNCEMENT_MAX) return null
  return value.trim() ? value : null
}

export function parseFriends(value: unknown, fallback: ThemeFriends): ThemeFriends {
  const source = record(value)
  return {
    announcement: parseFriendAnnouncement(source.announcement),
    // 回退用 fallback 而不是硬编码默认值：调用方传了自定义默认值时也要尊重
    visibleStates: parseFriendVisibleStates(source.visibleStates) ?? [...fallback.visibleStates],
  }
}

/* ── decoration ─────────────────────────────────────────────── */

/** 已知效果键（与 `src/components/decoration/effects` 注册表保持一致） */
export const AMBIENT_EFFECT_IDS = ['snow', 'redPaper', 'maple', 'ginkgo', 'blossom'] as const

/**
 * 动态粒子配置解析。
 *
 * 默认关闭；`effect` 只接受注册表里的键名，未配置 / 空值 / 未注册的值
 * 一律得到 `null`（渲染层什么都不画）——**不回退到某个已知效果**：
 * 错误配置的正确行为是没有装饰，而不是用别的效果冒充。
 * 效果注册表在客户端组件里，parser 这里只登记键名白名单——
 * 新增效果时两边各加一行（见 components/decoration/effects/index.ts）。
 */
export function parseAmbient(value: unknown, fallback: ThemeAmbient): ThemeAmbient {
  const source = record(value)
  const effect = readString(source.effect)
  return {
    enabled: readBool(source.enabled, fallback.enabled),
    effect: effect && (AMBIENT_EFFECT_IDS as readonly string[]).includes(effect) ? effect : null,
  }
}

/**
 * 背景插画地址校验：只接受 https 绝对地址。
 *
 * 比 `safeHttpUrl` 更严——装饰图走 CDN，不该有明文 http；
 * `javascript:` / `data:` / 协议相对地址一律拒绝。
 */
export function safeBackgroundImageUrl(value: unknown): string | null {
  const url = safeHttpUrl(value)
  return url && url.startsWith('https://') ? url : null
}

/**
 * 背景插画配置解析。
 *
 * 默认关闭；地址非法时 `image` 为 `null`（不输出 DOM），
 * `opacity` 钳制在 0–`BACKGROUND_OPACITY_MAX`，非法值回退默认。
 */
export function parseBackground(value: unknown, fallback: ThemeBackground): ThemeBackground {
  const source = record(value)
  const opacity = typeof source.opacity === 'number' && Number.isFinite(source.opacity)
    ? Math.min(BACKGROUND_OPACITY_MAX, Math.max(0, source.opacity))
    : fallback.opacity
  return {
    enabled: readBool(source.enabled, fallback.enabled),
    image: safeBackgroundImageUrl(source.image),
    opacity,
  }
}

/**
 * 页面装饰配置解析。
 *
 * `ambient` 与 `background` 各自独立解析、独立降级：一个配错不影响另一个，
 * 也没有共享总开关。旧 snippet 没有 `decoration` 字段时两者都取默认关闭。
 */
export function parseDecoration(value: unknown, fallback: ThemeDecoration): ThemeDecoration {
  const source = record(value)
  return {
    ambient: parseAmbient(source.ambient, fallback.ambient),
    background: parseBackground(source.background, fallback.background),
  }
}

/* ── 入口 ───────────────────────────────────────────────────── */

/**
 * 把后端返回的对象解析为完整 ThemeConfig。
 *
 * `fallback` 允许调用方传入自定义默认值（测试与降级都用得上）；
 * 不传则用项目默认值。
 */
export function parseThemeConfig(
  input: unknown,
  options: { fallback?: ThemeConfig; currentYear?: number } = {},
): ThemeConfig {
  const fallback = options.fallback ?? cloneDefaultThemeConfig()
  const currentYear = options.currentYear ?? new Date().getFullYear()

  if (!isRecord(input)) return fallback

  return {
    site: parseSite(input.site),
    footer: parseFooter(input.footer, currentYear),
    social: parseSocial(input.social),
    custom: parseCustom(input.custom),
    homepage: parseHomepage(input.homepage, fallback.homepage),
    donate: parseDonate(input.donate, fallback.donate),
    friends: parseFriends(input.friends, fallback.friends),
    bandevtool: {
      // 默认关闭：只有显式 true 才生效
      enabled: readBool(record(input.bandevtool).enabled, false),
    },
    decoration: parseDecoration(input.decoration, fallback.decoration),
  }
}

/**
 * `Since` 行显示哪一年。
 *
 * 配置了就用配置，没有配置退回当前年——不把「未配置」渲染成某个
 * 看起来像站龄的固定年份（那是在编造数据）。
 */
export function footerSinceYear(since: number | null, currentYear: number): number {
  return since ?? currentYear
}
