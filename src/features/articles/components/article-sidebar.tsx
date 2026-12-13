import Link from 'next/link'
import { SearchTrigger } from '@/components/layout/search-trigger'
import type { Tag } from '@/lib/api'
import type { Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { tagPath } from '@/lib/routes'

/**
 * 文章列表辅助区（搜索 + 热门标签）。
 *
 * 「标签」眉题已移除（纸签自己带语义，aria-label 仍留在 aside 上），
 * 「所有标签」出口保留但去掉尾部箭头——文案不再复用 `category.allTags`
 * （带 `→`），改用不带箭头的 `category.allTagsPlain`。
 */
export function ArticleSidebar({
  tags,
  locale,
  searchEnabled,
  taxonomyEnabled,
  exploreEnabled,
}: {
  tags: Tag[]
  locale: Locale
  searchEnabled: boolean
  taxonomyEnabled: boolean
  exploreEnabled: boolean
}) {
  const popularTags = [...tags]
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.name.localeCompare(b.name, locale))
    .slice(0, 12)

  if (!searchEnabled && (!taxonomyEnabled || popularTags.length === 0)) return null

  return (
    <aside
      aria-label={t(locale, 'tags.sectionTags')}
      className="rounded-[var(--radius-sm)] border border-[var(--edge-hairline)] bg-[var(--surface-raised)] p-3"
    >
      {searchEnabled ? <SearchTrigger label={t(locale, 'search.submit')} /> : null}
      {taxonomyEnabled && popularTags.length > 0 ? (
        <div
          className={
            searchEnabled
              ? 'rounded-rule-top mt-3 border-t border-[var(--edge-hairline)] pt-3 [--rounded-rule-color:var(--edge-hairline)]'
              : undefined
          }
        >
          <ul className="flex flex-wrap gap-2">
            {popularTags.map((tag) => (
              <li key={tag.name}>
                <Link
                  href={tagPath(tag.name)}
                  aria-label={tag.count !== null ? `${tag.name} (${tag.count})` : tag.name}
                  className="text-meta inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--edge-hairline)] px-2 py-1 text-[var(--text-secondary)] transition-colors hover:border-[var(--edge)] hover:text-[var(--accent-strong)]"
                >
                  {tag.name}
                  {tag.count !== null ? (
                    // 计数是信息文本，不能用装饰色 --text-tertiary（<4.5:1）
                    <span className="text-[var(--text-secondary)]">({tag.count})</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
          {exploreEnabled ? (
            <Link
              href="/explore?tab=tags"
              className="text-meta mt-3 inline-block px-2 py-1 text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-strong)]"
            >
              {t(locale, 'category.allTagsPlain')}
            </Link>
          ) : null}
        </div>
      ) : null}
    </aside>
  )
}
