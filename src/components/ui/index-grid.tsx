import type { ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

/**
 * 编辑索引栅格（Index Grid）
 *
 * 首页、文章列表、日记列表共用的一套版式：≥lg 为 `--rail-home` 左轨 + 自适应内容列
 * （轨距 `--gap-rail`），<lg 退化为单列、轨在上。左轨只放「标签」——区块标题、
 * 年份、日期；内容列只放内容。三页因此共享同一条对齐线，而不是各自一套布局。
 *
 * 栅格类只在这里定义一次：页面不再各写一份 `grid-cols-[...]`。
 */
export const INDEX_GRID_BASE = 'grid gap-x-[var(--gap-rail)] gap-y-5'

/** 左轨栅格（默认）：`--rail-home` 标签轨 + 自适应内容列 */
export const INDEX_GRID = `${INDEX_GRID_BASE} lg:grid-cols-[var(--rail-home)_minmax(0,1fr)]`

/**
 * 镜像栅格：内容列在左、`--rail-home` 标签轨在右。
 * 必须是一套**完整**的类，不能叠在 INDEX_GRID 上「覆盖」列模板：两个
 * `lg:grid-cols-*` 同时存在时谁生效取决于 Tailwind 生成顺序，而不是 class 顺序。
 */
export const INDEX_GRID_END = `${INDEX_GRID_BASE} lg:grid-cols-[minmax(0,1fr)_var(--rail-home)]`

/** 区块分隔：只用 section 上边距做留白分组，不再画发丝线（首页区块、日记分组共用） */
export const INDEX_RULE = 'mt-[var(--spacing-section)]'

/** 与内容列左缘对齐（≥lg 让出左轨 + 轨距）：分页、整段说明等不进左轨的块使用 */
export const INDEX_CONTENT_OFFSET = 'lg:ml-[calc(var(--rail-home)+var(--gap-rail))]'

interface IndexSectionProps {
  /** 左轨内容：区块标题、年份或日期 */
  rail: ReactNode
  children: ReactNode
  /**
   * 左轨在 ≥lg 时是否吸顶。长分组（一整年的文章）滚动时仍能看到自己在哪一年；
   * 短分组吸顶也无副作用——sticky 只在所在栅格单元内生效。
   */
  stickyRail?: boolean
  /** 外层已经是 `<section>`（如首页区块）时用 div，避免嵌套两层 section */
  as?: 'section' | 'div'
  /**
   * 轨道放在哪一侧（≥lg）。默认 start（左轨）；end 为镜像版式：内容列在左、
   * 标签轨在右，用于首页日记区与上方文章区形成左右交替的节奏。
   * DOM 顺序始终是「标签 → 内容」，读屏与 <lg 单列时标签仍在内容之前。
   */
  railSide?: 'start' | 'end'
  className?: string
  'aria-labelledby'?: string
}

export function IndexSection({
  rail,
  children,
  stickyRail = false,
  as: Tag = 'section',
  railSide = 'start',
  className,
  ...rest
}: IndexSectionProps) {
  const end = railSide === 'end'
  return (
    <Tag
      className={cn(end ? INDEX_GRID_END : INDEX_GRID, className)}
      aria-labelledby={rest['aria-labelledby']}
    >
      <div
        className={cn(
          'min-w-0',
          stickyRail && 'lg:sticky lg:top-24 lg:self-start',
          end && 'lg:col-start-2 lg:row-start-1',
        )}
      >
        {rail}
      </div>
      <div className={cn('min-w-0', end && 'lg:col-start-1 lg:row-start-1')}>{children}</div>
    </Tag>
  )
}

interface IndexRailLabelProps {
  /** 主标签：衬线 h2，与首页区块标题同一档（`text-h2`） */
  title: string
  /** 次级说明：meta 小字 */
  sub?: ReactNode
  id?: string
  /** 让 `<time>` 之类的语义节点替代纯文本主标签 */
  dateTime?: string
}

/**
 * 左轨标签：一行主标签 + 一行 meta。
 *
 * ≥lg 竖排贴顶；<lg 横排同基线（主标签在左、meta 跟在右侧），
 * 不额外占一行的高度。
 */
export function IndexRailLabel({ title, sub, id, dateTime }: IndexRailLabelProps) {
  return (
    <div className="flex items-baseline gap-3 lg:flex-col lg:items-start lg:gap-2">
      <h2 id={id} className="text-h2 font-sans text-[var(--text-heading)] tabular-nums">
        {dateTime ? <time dateTime={dateTime}>{title}</time> : title}
      </h2>
      {sub ? <p className="meta">{sub}</p> : null}
    </div>
  )
}

interface IndexPageHeaderProps {
  title: string
  description?: string | null
  meta?: ReactNode
  children?: ReactNode
}

/**
 * 索引页页头：标题 / 导语 / 元信息直接落在容器左缘。
 *
 * 不带左轨栅格（INDEX_GRID）：那些页的分区标签自己排轨，页头再缩进
 * 会让标题离开容器的对称线（2026-12-12 用户拍板：探索页标题靠左对齐对称线）。
 * 需要 kicker 的页用通用 `PageHeader`，两件事不混。
 */
export function IndexPageHeader({
  title,
  description,
  meta,
  children,
}: IndexPageHeaderProps) {
  return (
    <header className="pt-12 pb-12 sm:pt-16">
      <div className="min-w-0">
        <h1 className="text-pageheading font-sans text-[var(--text-heading)]">{title}</h1>
        {description ? (
          <p className="text-lead mt-3 max-w-[var(--measure-copy)] font-sans text-pretty text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
        {meta ? <div className="mt-5">{meta}</div> : null}
        {children}
      </div>
    </header>
  )
}
