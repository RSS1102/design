/**
 * 全站功能图标的语义映射
 *
 * 图标集走构建期摇树：`@iconify-json/mingcute` 提供全量图标集，
 * `@egoist/tailwindcss-icons` 在 `@plugin` 里注册，源码写 `i-mingcute-xxx-line`，
 * 未用到的图标不进产物。因此这里只放**名字**，不放 SVG path。
 *
 * 为什么要这张表：同一个语义（阅读量、评论数、上一页/下一页、返回顶部……）
 * 在不同页面各写一遍图标名，迟早会漂移成两套。语义 → 图标 class 在这里定一次，
 * 各处只引用常量；需要换图标时改这一处即可。
 *
 * ## 摇树约束（重要）
 *
 * Tailwind 摇树靠**源码里的完整字面量**匹配 class，运行时拼接
 * （`i-mingcute-${name}-line`）会摇不中、图标静默消失。
 * 所以本表的值必须是**完整的 class 字面量**，不能靠模板拼前缀后缀。
 */
import { cn } from '@/lib/utils/cn'

/**
 * 语义 → 完整图标 class。
 *
 * 值写成完整字面量（而不是 `i-mingcute-${x}-line` 的模板），
 * 是为了让 Tailwind 的扫描器在源码里直接看到 `i-mingcute-eye-line` 这串文本。
 */
export const ICON = {
  /** 阅读量 / 浏览量 */
  read: 'i-mingcute-eye-line',
  /** 阅读时长 */
  duration: 'i-mingcute-clock-line',
  /** 评论数 */
  comment: 'i-mingcute-comment-line',
  /** 喜欢 */
  like: 'i-mingcute-heart-line',
  /** 已喜欢 */
  liked: 'i-mingcute-heart-fill',
  /** 分享 */
  share: 'i-mingcute-share-2-line',
  /** 上一项 / 返回上一页 */
  previous: 'i-mingcute-arrow-left-line',
  /** 下一项 / 前往下一页 */
  next: 'i-mingcute-arrow-right-line',
  /** 返回顶部 */
  backToTop: 'i-mingcute-arrow-up-circle-line',
  /** 折叠 / 展开（竖排内容的开合） */
  chevron: 'i-mingcute-right-line',
  /** AI 参与 / AI 生成 */
  ai: 'i-mingcute-sparkles-2-line',
  /** 收藏 */
  bookmark: 'i-mingcute-bookmark-line',
  /** 复制 */
  copy: 'i-mingcute-copy-line',
  /** 已复制 */
  copied: 'i-mingcute-check-line',
  /** 加载更多 */
  loadMore: 'i-mingcute-refresh-4-line',
  /** 加载中 */
  loading: 'i-mingcute-loading-line',
  /** 空状态 */
  empty: 'i-mingcute-inbox-line',
  /** 错误 */
  error: 'i-mingcute-alert-line',
  /** 订阅 / 邮件 */
  mail: 'i-mingcute-mail-line',
  /** 心情 */
  mood: 'i-mingcute-face-line',
  /** Markdown / GFM 说明（评论区工具条提示） */
  markdown: 'i-mingcute-markdown-line',
  /** 天气 */
  weather: 'i-mingcute-cloud-line',
  /** 地点 */
  location: 'i-mingcute-location-line',
  /** 专栏 / 分类 */
  topic: 'i-mingcute-folder-line',
  /** 作者 */
  author: 'i-mingcute-user-3-line',
  /** 语言切换 */
  language: 'i-mingcute-translate-2-line',
  /** 链接 */
  link: 'i-mingcute-link-2-line',
  /** 目录 */
  toc: 'i-mingcute-list-check-line',
  /** 发送（评论区提交等表单动作） */
  send: 'i-mingcute-send-plane-line',
  /** 颜文字面板入口（贴纸表情） */
  sticker: 'i-mingcute-sticker-line',
  /** 评论区空状态：还没有评论 */
  commentEmpty: 'i-mingcute-messages-square-line',
  /** 评论区错误状态：加载 / 刷新 / 排序失败 */
  commentError: 'i-mingcute-message-circle-x-line',
  /** 评论区禁评：站点关闭评论或不接受匿名 */
  commentLocked: 'i-mingcute-message-square-lock-line',
  /** 手机托盘入口（收起态）：分类 / 各类内容的汇聚 */
  menu: 'i-mingcute-classify-2-line',
  /** 手机托盘入口（展开态）：收起托盘 */
  menuOpen: 'i-mingcute-close-line',
} as const

export type IconSemantic = keyof typeof ICON

/** 图标 class 的唯一拼装口：语义 → class，附带调用处的尺寸/颜色修饰 */
export function iconClass(semantic: IconSemantic, className?: string): string {
  return cn(ICON[semantic], className)
}
