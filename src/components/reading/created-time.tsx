import type { Locale } from '@/lib/i18n/config'
import { tf } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'
import { formatDate, formatTime } from '@/lib/utils/date'

interface CreatedTimeProps {
  /** 创建 / 发布时间（ISO 8601） */
  createdAt: string
  /** 最后编辑时间；为 null 或与创建时间相同则不挂预览 */
  modifiedAt: string | null
  /** 站点时区 */
  timeZone: string
  /** 界面语言 */
  locale: Locale
  /** 外层类名（日记 meta 行要把 `.meta-sep` 挂在外壳上） */
  className?: string
}

/**
 * 创建时间 + 「最后编辑」预览
 *
 * 显示的仍是创建日期本身（版式不变，不额外挤进一个时间点）；
 * 悬停 / 键盘聚焦约 0.45s 后浮出一枚气泡，写明最后编辑的**精确时刻**
 * （日期 + 时分）。这样 meta 行保持一行五个短片段，想看「到底什么时候改的」
 * 又不破坏排版时可以按需展开。
 *
 * 外观与正文链接的 URL 浮窗（`.md-link-pop`）同一张卡：共用的卡片与
 * 进场弹簧定义在 `link-pop.css`，这里只负责锚点与显隐。
 * 纯 CSS 触发，不挂 JS，服务端组件里直接渲染。
 * 手机没有 hover，点一下日期（`time` 可聚焦）同样能看到。
 */
export function CreatedTime({
  createdAt,
  modifiedAt,
  timeZone,
  locale,
  className,
}: CreatedTimeProps) {
  const created = formatDate(createdAt, timeZone)
  // 按**展示精度**判断「改过没有」：同一分钟内的秒级差异不该冒出一个
  // 与创建时间一模一样的预览（日记的 meta 行本来就带时分）
  const editedAt = modifiedAt ? `${formatDate(modifiedAt, timeZone)} ${formatTime(modifiedAt, timeZone)}` : null
  const createdPrecise = `${created} ${formatTime(createdAt, timeZone)}`
  const edited = Boolean(editedAt && editedAt !== createdPrecise)

  if (!edited || !editedAt) {
    return (
      <time className={className} dateTime={createdAt}>
        {created}
      </time>
    )
  }

  // 同一页可能出现多个创建时间（详情页里正文一份），用时间戳派生 id，
  // 避免固定的重复 id 让 aria-describedby 指向错的那一枚
  const bubbleId = `meta-time-${createdAt.replace(/[^a-zA-Z0-9]/g, '')}`

  return (
    <span className={cn('meta-time', className)}>
      <time dateTime={createdAt} tabIndex={0} aria-describedby={bubbleId}>
        {created}
      </time>
      <span id={bubbleId} role="tooltip" className="meta-time__bubble">
        {tf(locale, 'meta.lastEdited', { date: editedAt })}
      </span>
    </span>
  )
}
