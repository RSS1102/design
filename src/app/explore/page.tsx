import type { Metadata } from 'next'
import { SearchTrigger } from '@/components/layout/search-trigger'
import { Container } from '@/components/ui/container'
import { EmptyState } from '@/components/ui/empty-state'
import { INDEX_RULE, IndexPageHeader, IndexRailLabel, IndexSection } from '@/components/ui/index-grid'
import { isFeatureEnabled } from '@/core/registry/features'
import { requireFeature } from '@/core/registry/guard'
import { ArchiveSection, ExploreTabs, buildYears, type ExploreTab } from '@/features/explore'
import { ArchiveFilter, type ArchiveFilterType } from '@/features/explore/components/archive-filter'
import { CategoryNoteList, TagNoteList, TopicNoteList } from '@/features/taxonomy'
import { getSiteTimezone, getTimeline, listCategories, listTags, listTopics } from '@/lib/api'
import { toContentLang } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  return {
    title: t(locale, 'explore.title'),
    description: t(locale, 'explore.pageDescription'),
  }
}

interface ExplorePageProps {
  searchParams: Promise<{ tab?: string; type?: string; memory?: string }>
}

/** 归一化 Tab 参数：未知值一律回到归档，避免出现空白面板 */
function toTab(value: string | undefined): ExploreTab {
  if (value === 'tags' || value === 'categories') return value
  return 'archives'
}

/** 归一化类型筛选参数 */
function toFilter(type?: string, memory?: string): ArchiveFilterType {
  if (memory === '1') return 'memory'
  if (type === 'post') return 'post'
  if (type === 'note') return 'note'
  return 'all'
}

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  requireFeature('archives')

  const [params, locale] = await Promise.all([searchParams, getLocale()])
  const active = toTab(params.tab)
  const filter = toFilter(params.type, params.memory)

  const timeZone = getSiteTimezone()

  // 两个分区的数据都在服务端取：切换 Tab 不再是「再请求一次」
  // 时间线只回标题，但标题也是内容，`?lang=` 必须跟着走
  const [timeline, tags, categories, topics] = await Promise.all([
    getTimeline({ lang: toContentLang(locale) }),
    listTags(),
    listCategories(),
    // 专栏（日记主题）与博客分类同屏：分类 tab 同时承载两种「主题」维度
    listTopics(),
  ])

  // 按筛选类型过滤时间线数据
  const filteredArticles = filter === 'note' || filter === 'memory' ? [] : timeline.articles
  const filteredDiaries =
    filter === 'post'
      ? []
      : filter === 'memory'
        ? timeline.diaries.filter((d) => d.bookmark)
        : timeline.diaries

  const years = buildYears(filteredArticles, filteredDiaries, timeZone)
  const total = filteredArticles.length + filteredDiaries.length
  const sortedTags = [...tags].sort(
    (a, b) => (b.count ?? 0) - (a.count ?? 0) || a.name.localeCompare(b.name, 'zh-CN'),
  )
  // 专栏归属日记模块：模块关掉时不渲染专栏组（数据取了也不用）
  const showTopics = isFeatureEnabled('diaries') && topics.length > 0

  return (
    <Container>
      <IndexPageHeader title={t(locale, 'explore.heading')} />

      <ExploreTabs
        active={active}
        label={t(locale, 'explore.modes')}
        labels={{
          archives: t(locale, 'explore.tabArchives'),
          tags: t(locale, 'explore.tabTags'),
          categories: t(locale, 'explore.tabCategories'),
        }}
        searchControl={
          isFeatureEnabled('search') ? (
            <SearchTrigger label={t(locale, 'search.submit')} className="explore-search" iconOnly />
          ) : null
        }
        archiveControls={
          <ArchiveFilter
            active={filter}
            label={t(locale, 'explore.filterLabel')}
            labels={{
              all: t(locale, 'explore.filterAll'),
              post: t(locale, 'explore.filterPosts'),
              note: t(locale, 'explore.filterNotes'),
              memory: t(locale, 'explore.filterMemories'),
            }}
          />
        }
        archives={
          <section aria-labelledby="explore-archives-heading">
            <h2 id="explore-archives-heading" className="sr-only">
              {t(locale, 'explore.archivesTitle')}
            </h2>
            <ArchiveSection years={years} total={total} idPrefix="explore-year" locale={locale} />
          </section>
        }
        tags={
          <IndexSection
            aria-labelledby="explore-tags-heading"
            rail={
              <IndexRailLabel
                id="explore-tags-heading"
                title={t(locale, 'explore.tags')}
                sub={String(sortedTags.length)}
              />
            }
          >
            {sortedTags.length > 0 ? (
              <TagNoteList tags={sortedTags} className="lg:pt-2" locale={locale} />
            ) : (
              <EmptyState
                title={t(locale, 'explore.noTags')}
                description={t(locale, 'explore.noTagsHint')}
              />
            )}
          </IndexSection>
        }
        categories={
          /* 分类 tab 同时承载两种主题维度：博客分类（categoryPath）与
             日记专栏（noteSeriesPath），各占一个 IndexSection，用组标题区分。
             两组全空时只给一条空态，避免连续两块「没有内容」。 */
          categories.length > 0 || showTopics ? (
            <div className="flex flex-col">
              {categories.length > 0 ? (
                <IndexSection
                  aria-labelledby="explore-categories-heading"
                  rail={
                    <IndexRailLabel
                      id="explore-categories-heading"
                      title={t(locale, 'explore.blogCategories')}
                      sub={String(categories.length)}
                    />
                  }
                >
                  <CategoryNoteList categories={categories} className="lg:pt-2" locale={locale} />
                </IndexSection>
              ) : null}
              {showTopics ? (
                <IndexSection
                  aria-labelledby="explore-topics-heading"
                  className={categories.length > 0 ? INDEX_RULE : undefined}
                  rail={
                    <IndexRailLabel
                      id="explore-topics-heading"
                      title={t(locale, 'explore.diaryTopics')}
                      sub={String(topics.length)}
                    />
                  }
                >
                  <TopicNoteList topics={topics} className="lg:pt-2" />
                </IndexSection>
              ) : null}
            </div>
          ) : (
            <IndexSection
              aria-labelledby="explore-categories-heading"
              rail={
                <IndexRailLabel
                  id="explore-categories-heading"
                  title={t(locale, 'explore.categories')}
                  sub="0"
                />
              }
            >
              <EmptyState
                title={t(locale, 'explore.noCategories')}
                description={t(locale, 'explore.noCategoriesHint')}
              />
            </IndexSection>
          )
        }
      />
    </Container>
  )
}
