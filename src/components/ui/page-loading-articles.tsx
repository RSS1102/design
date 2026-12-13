import { Container } from '@/components/ui/container'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

/**
 * 文章列表页（/posts）的加载骨架。
 *
 * 不复用 `PageLoading` 的 rows/timeline：文章列表是**两栏**布局——
 * 主列（置顶卡片 + 计数行 + 文章流）加 18rem 侧栏，与通用「标题 + 摘要行」
 * 形状不同。骨架按真实栅格搭：
 *   - 栅格与真实页面同为 `lg:grid-cols-[minmax(0,1fr)_18rem]`、`gap-x-16`，
 *     侧栏加载完成时不产生宽度跳变；
 *   - 置顶卡片区用与真实卡片同款的边框 + 圆角 + `p-5 sm:p-6`；
 *   - 文章行按 `ArticleRow(withExcerpt)` 的垂直节奏排：标题（rowtitle）→
 *     摘要行（text-small）→ 元信息行（meta），行间 `mt-3`、行间 padding 同 py-6。
 *
 * 视觉延续 `PageLoading` 的唯一体系：`--surface-sunk` 色块 + `animate-pulse`，
 * 不引入第二种骨架语言。pulse 的 reduced-motion 兜底在 globals.css 的全局规则里。
 */
export async function PageLoadingArticles() {
  const locale = await getLocale()

  return (
    <Container>
      <div className="animate-pulse pt-16 pb-8" aria-busy="true" aria-live="polite">
        <span className="sr-only">{t(locale, 'state.loading')}</span>

        {/* 页头：与 PageHeader 的高度节奏一致（kicker 行 + 大标题 + 留白） */}
        <div className="h-3 w-16 bg-[var(--surface-sunk)]" />
        <div className="mt-5 h-9 w-1/3 bg-[var(--surface-sunk)]" />

        <div className="mt-12 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-16">
          <div className="min-w-0">
            {/* 置顶卡片区：真实卡片是 raised 底 + 边框 + 圆角，骨架保留轮廓 */}
            <div className="rounded-[var(--radius-md)] border border-[var(--edge)] p-5 sm:p-6">
              <div className="h-3 w-12 bg-[var(--surface-sunk)]" />
              <div className="mt-3 h-5 w-3/4 bg-[var(--surface-sunk)]" />
              <div className="mt-3 h-3 w-full max-w-[36rem] bg-[var(--surface-sunk)]" />
            </div>

            {/* 计数行：对应 `meta rounded-rule-bottom pb-4` 的那一行 */}
            <div className="mt-8 border-b border-[var(--edge)] pb-4">
              <div className="h-3 w-24 bg-[var(--surface-sunk)]" />
            </div>

            {/* 文章流：两行 withExcerpt 形态，行内节奏 = py-6 + mt-3 组 */}
            <div className="flex flex-col">
              {Array.from({ length: 2 }, (_, index) => (
                <div key={index} className="py-6">
                  <div className="h-5 w-2/3 bg-[var(--surface-sunk)]" />
                  <div className="mt-3 h-3 w-full max-w-[36rem] bg-[var(--surface-sunk)]" />
                  <div className="mt-3 h-3 w-40 bg-[var(--surface-sunk)]" />
                </div>
              ))}
            </div>
          </div>

          {/* 侧栏：18rem 栏宽由栅格给出，内部只占位、不猜组件内容 */}
          <div className="min-w-0 lg:self-start">
            <div className="h-3 w-20 bg-[var(--surface-sunk)]" />
            <div className="mt-4 h-8 w-full bg-[var(--surface-sunk)]" />
            <div className="mt-3 flex flex-wrap gap-2">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="h-6 w-16 bg-[var(--surface-sunk)]" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Container>
  )
}
