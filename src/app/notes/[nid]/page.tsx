import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Container } from '@/components/ui/container'
import { CcIcon } from '@/components/ui/cc-icon'
import { CoverImage } from '@/components/ui/cover-image'
import { iconClass } from '@/components/ui/icons'
import { Prose } from '@/components/ui/prose'
import { AiDisclosure } from '@/components/reading/ai-disclosure'
import { ArticleInfo } from '@/components/reading/article-info'
import { LICENSE_URL } from '@/components/reading/article-copyright'
import { ReadingAside } from '@/components/reading/reading-tools'
import { CreatedTime } from '@/components/reading/created-time'
import { StaleBanner } from '@/components/reading/stale-banner'
import { ArticleRoomJoin } from '@/components/realtime/article-room-join'
import { requireFeature } from '@/core/registry/guard'
import { getThemeConfig } from '@/core/config/theme'
import { readArticleInsights } from '@/features/ai-insights'
import { AISummaryCard, readArticleSummary } from '@/features/ai-summary'
import { CommentsSection } from '@/features/comments'
import { isDonateVisible, readDonateConfig } from '@/features/donate'
import { isInteractionEnabled, readSubscribeOptions } from '@/features/interactions'
import {
  getDiaryByNid,
  getNoteMiddleList,
  getSiteTimezone,
  isNotFound,
  isPasswordRequired,
  listDiariesByTopic,
  type Diary,
} from '@/lib/api'
import { absoluteUrl, loadSiteContext } from '@/lib/site'
import { imageSizeIndex, imagePlaceholderIndex, inlineMediaSources } from '@/lib/content/inline-media'
import { renderMarkdown } from '@/lib/content/markdown'
import { TocSync } from '@/lib/reading/use-toc'
import { toContentLang } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { NOTE_LIST_PATH, notePath } from '@/lib/routes'
import { isRealtimeEnabled } from '@/lib/realtime/config'
import { PasswordGate } from '@/features/diaries/components/password-gate'
import { NoteLeftSidebar, pickTopicNotes } from '@/features/diaries'
import { cn } from '@/lib/utils/cn'
import { formatTime, formatWeekday } from '@/lib/utils/date'
import { excerpt } from '@/lib/utils/text'

interface DiaryPageProps {
  params: Promise<{ nid: string }>
  /**
   * `password` 是上游 core 的既有参数形态（`NotePasswordQuerySchema`），
   * Shiro / Kami 也都用它；`wrong` 只用于区分「首次」与「刚被拒」。
   */
  searchParams: Promise<{ password?: string; wrong?: string }>
}

/**
 * nid 是后端自增序号：非正整数直接当 404，别把后端 400 make 成 500。
 * 不设上限——序号会一直长，没有「合法范围」可言。
 */
function isNoteNid(value: string): boolean {
  return /^[1-9]\d*$/.test(value)
}

export async function generateMetadata({
  params,
  searchParams,
}: DiaryPageProps): Promise<Metadata> {
  const { nid } = await params
  const { password } = await searchParams
  if (!isNoteNid(nid)) notFound()
  /*
   * 标题与摘要来自日记实体：metadata 与页面必须用同一个 `?lang=` 请求，
   * 才既拿到对应语言的标题，也共享同一份 fetch 缓存。
   * 语言与密码是两个正交参数，密码仍按上游形态走 `?password=`。
   */
  const locale = await getLocale()
  const contentLang = toContentLang(locale)
  try {
    const diary = await getDiaryByNid(Number(nid), password, { lang: contentLang })
    /*
     * canonical 与文章详情页走同一套：`absoluteUrl(identity, path)`。
     * 公开地址的解析优先级（env → 后端 `aggregate.url.webUrl`）也完全一致，
     * 不在这里另造一份。
     *
     * 之前这里没有 canonical，旧路由又是 307，两个问题叠在一起时搜索引擎
     * 无法得知 `/diaries/:id` 与 `/notes/:nid` 是同一个页面。现在旧路由改 308
     * 并补上 canonical，归一信号才完整。
     */
    const { identity } = await loadSiteContext()
    const canonical = absoluteUrl(identity, notePath(diary.nid))

    return {
      title: diary.title,
      description: excerpt(diary.content, 120) || undefined,
      ...(canonical ? { alternates: { canonical } } : {}),
      openGraph: {
        type: 'article',
        title: diary.title,
        description: excerpt(diary.content, 120) || undefined,
        url: canonical ?? undefined,
        publishedTime: diary.publishedAt,
        modifiedTime: diary.modifiedAt ?? undefined,
      },
    }
  } catch (error) {
    // 404 要在 metadata 阶段抛，否则流式布局会先发出 200（软 404）
    if (isNotFound(error)) notFound()
    return {
      title: isPasswordRequired(error)
        ? t(locale, 'diary.protectedTitle')
        : t(locale, 'diary.meta'),
    }
  }
}

export default async function DiaryPage({ params, searchParams }: DiaryPageProps) {
  requireFeature('diaries')

  const { nid } = await params
  const { password, wrong } = await searchParams
  if (!isNoteNid(nid)) notFound()

  const locale = await getLocale()
  // 标题、正文与 metadata 都由后端按 `?lang=` 返回；语言不影响密码校验
  const contentLang = toContentLang(locale)

  // 密码照上游的形态走查询参数，直接透传给 core
  let diary: Diary
  try {
    diary = await getDiaryByNid(Number(nid), password, { lang: contentLang })
  } catch (error) {
    if (isNotFound(error)) notFound()
    if (isPasswordRequired(error)) {
      return <PasswordGate wrong={Boolean(wrong) || Boolean(password)} locale={locale} />
    }
    throw error
  }

  const timeZone = getSiteTimezone()
  const isMarkdown = diary.contentFormat === 'markdown'
  const rendered =
    isMarkdown && diary.content.trim()
      ? await renderMarkdown(diary.content, locale, {
          imageSizes: imageSizeIndex(diary.images),
          imagePlaceholders: imagePlaceholderIndex(diary.images),
          enrichments: diary.enrichments,
        })
      : null
  // core 的 `images` 是正文里抽出来的全部图片（`::: gallery` / `::: carousel`
  // 里的也在其中）。正文已经渲染过的不在文末再铺一遍，否则用相册的日记会把
  // 同一批图显示两次；这里只补正文里没出现过的附件。
  const inlineSources = rendered ? inlineMediaSources(rendered.html) : new Set<string>()
  const trailingImages = diary.images.filter((image) => !inlineSources.has(image.src))
  const chips = [diary.mood, diary.weather, diary.location, diary.topic?.name].filter(
    (chip): chip is string => Boolean(chip),
  )

  // 笔记同样只有 post/note 支持 AI 资源；受密码保护时正文为空，不请求
  const [summary, insights] = await Promise.all([
    rendered ? readArticleSummary(diary.id, contentLang) : Promise.resolve(null),
    rendered
      ? readArticleInsights({
          id: diary.id,
          lang: contentLang,
          source: diary.content,
          toc: rendered.toc,
          locale,
        })
      : Promise.resolve(null),
  ])

  const { identity } = await loadSiteContext()
  const theme = await getThemeConfig()
  const subscribe = await readSubscribeOptions(theme.social)
  const donateConfig = readDonateConfig(theme)
  const donate = isDonateVisible(donateConfig)
    ? {
        label: donateConfig.label,
        qrcodes: donateConfig.qrcodes,
        pagesUrl: donateConfig.pagesUrl,
      }
    : null
  const canonical = absoluteUrl(identity, notePath(diary.nid))

  /*
   * 左侧导航（历史日记 + 专栏）——与 Shiro 的 `NoteLeftSidebar` / Kami 的
   * `NoteTimelineList` 同一套取数，全部**附加信息**：任何一块失败都只影响
   * 自己的那一块，正文与评论不受影响。
   *
   *   - 历史日记：`GET /notes/list/:id`，当前这篇的上下各 n/2 篇（含自己）。
   *     端点用**雪花 id** 定位，而页面路由是 nid，所以这里传 `diary.id`。
   *   - 专栏：`diary.topic` 已在详情里；同专栏的其他日记走
   *     `GET /notes/topics/:id` 取一页后剔除当前篇（Shiro 的 `filteredNotes`）。
   *
   * 受密码保护的日记正文已被上游拦下（403），但时间线端点对受保护日记返回
   * 空数组而不是报错，因此这一块会安静地不渲染。
   */
  const [timeline, topicNotes] = await Promise.all([
    getNoteMiddleList(diary.id, 10, { lang: contentLang }).catch(() => []),
    diary.topic
      ? listDiariesByTopic(diary.topic.id, {
          page: 1,
          size: 6,
          sortBy: 'createdAt',
          sortOrder: -1,
          lang: contentLang,
        })
          .then((result) =>
            pickTopicNotes(
              result.items.map((item) => ({
                id: item.id,
                title: item.title,
                nid: item.nid,
                slug: item.slug,
                isPublished: true,
                createdAt: item.publishedAt,
              })),
              diary.id,
            ),
          )
          .catch(() => [])
      : Promise.resolve([]),
  ])

  return (
    <Container width="note-nav">
      {/* 只加入房间、不订阅事件：日记也要能被页脚的「谁在读」统计到 */}
      {isRealtimeEnabled() ? <ArticleRoomJoin articleId={diary.id} /> : null}
      {/*
        三列栅格：左侧历史日记 / 专栏导航 → 正文 → 右侧阅读辅助。

        左轨只在 ≥xl 出现（窄屏正文优先）；`<NoteLeftSidebar>` 自己带
        `hidden xl:block`，因此这里不需要再做一次视口判断，也不会有水合差异。
        它在 DOM 里排在正文之前，读屏与 tab 顺序都是「导航 → 正文」，
        与 Shiro / Kami 的 DOM 顺序一致。
      */}
      <div className="mx-auto mt-10 grid max-w-[calc(var(--measure-note)+var(--pad-paper-inline)+var(--pad-paper-inline))] gap-10 sm:mt-14 xl:max-w-[var(--shell-note-nav)] xl:grid-cols-[var(--rail-note-nav)_minmax(0,calc(var(--measure-note)+var(--pad-paper-inline)+var(--pad-paper-inline)))_var(--rail-toc)] xl:gap-x-[var(--gap-rail)]">
        <NoteLeftSidebar
          currentNid={diary.nid}
          timeline={timeline}
          topic={diary.topic}
          topicNotes={topicNotes}
        />

        <article
          id="diary-content"
          className="reading-sheet mx-auto w-full max-w-[calc(var(--measure-note)+var(--pad-paper-inline)+var(--pad-paper-inline))] min-w-0 xl:col-start-2 xl:row-start-1"
        >
          <header>
            <p className="meta flex flex-wrap items-center gap-x-1">
              <Link href={NOTE_LIST_PATH} className="link-quiet">
                {t(locale, 'diary.meta')}
              </Link>
              <CreatedTime
                className="meta-sep"
                createdAt={diary.publishedAt}
                modifiedAt={diary.modifiedAt}
                timeZone={timeZone}
                locale={locale}
              />
              <span className="meta-sep">{formatWeekday(diary.publishedAt, timeZone)}</span>
              <span className="meta-sep">{formatTime(diary.publishedAt, timeZone)}</span>
            </p>

            <h1 className="text-title mt-4 font-sans text-[var(--text-heading)]">{diary.title}</h1>

            <p className="meta mt-3 flex flex-wrap items-center gap-x-1">
              {chips.length > 0 ? <span>{chips.join(' · ')}</span> : null}
              {diary.bookmark ? (
                <span className="meta-sep">{t(locale, 'diary.bookmark')}</span>
              ) : null}
            </p>
          </header>

          <StaleBanner
            publishedAt={diary.publishedAt}
            modifiedAt={diary.modifiedAt}
            timeZone={timeZone}
            locale={locale}
          />

          {summary ? <AISummaryCard key={diary.id} summary={summary} insights={insights} /> : null}

          {/*
            目录本身不渲染在这里：手机端只留底部导航托盘一个入口。
            但托盘目录的数据来自 toc-store，这个同步组件必须挂在阅读页上
            （它不输出任何 DOM，离开页面时只清掉自己那一份）。
          */}
          <TocSync items={rendered?.toc ?? []} />

          <div className="mt-8">
            {rendered ? (
              <Prose html={rendered.html} className="prose--diary" />
            ) : (
              <div className="border border-dashed border-[var(--edge)] px-5 py-6">
                <p className="text-small text-[var(--text-heading)]">
                  {tf(locale, 'diary.unsupportedFormat', { format: diary.contentFormat })}
                </p>
                <p className="text-caption mt-2 text-[var(--text-secondary)]">
                  {t(locale, 'diary.unsupportedFormatHint')}
                </p>
              </div>
            )}
          </div>

          {trailingImages.length > 0 ? (
            <div
              className={cn(
                'mt-8 grid gap-2',
                trailingImages.length === 1
                  ? 'max-w-[26rem] grid-cols-1'
                  : 'grid-cols-2 sm:grid-cols-3',
              )}
            >
              {trailingImages.map((image) =>
                image.kind === 'video' ? (
                  <video
                    key={image.src}
                    src={image.src}
                    controls
                    preload="metadata"
                    className="aspect-[4/3] w-full bg-[var(--surface-sunk)] object-cover"
                  />
                ) : (
                  <CoverImage
                    key={image.src}
                    src={image.src}
                    alt={tf(locale, 'diary.coverAlt', { title: diary.title })}
                    width={image.width}
                    height={image.height}
                    className="aspect-[4/3] w-full border border-[var(--edge)]"
                    fallback={<span aria-hidden="true" className="size-full" />}
                  />
                ),
              )}
            </div>
          ) : null}

          <footer className="mt-14">
            {/* 边线由 ArticleInfo 自己的 border-top（rounded-rule-top）负责，footer 只留布局间距 */}
            <ArticleInfo
              title={diary.title}
              author={identity?.owner.name ?? null}
              url={canonical}
              publishedAt={diary.publishedAt}
              modifiedAt={diary.modifiedAt}
              timeZone={timeZone}
              locale={locale}
            />

            {/* AI 参与声明紧贴文章信息，作为同一信息区块的一部分 */}
            <AiDisclosure disclosure={diary.aiDisclosure} locale={locale} />

            <p className="meta mt-6 flex flex-wrap items-center gap-x-1">
              {diary.readCount !== null ? (
                <span className="inline-flex items-center gap-1">
                  <i className={iconClass('read', 'size-[0.9em]')} aria-hidden="true" />
                  {tf(locale, 'meta.readCount', {
                    count: diary.readCount.toLocaleString('zh-CN'),
                  })}
                </span>
              ) : null}
              {diary.likeCount !== null ? (
                <span className="meta-sep inline-flex items-center gap-1">
                  <i className={iconClass('like', 'size-[0.9em]')} aria-hidden="true" />
                  {tf(locale, 'meta.likeCount', {
                    count: diary.likeCount.toLocaleString('zh-CN'),
                  })}
                </span>
              ) : null}
              {/*
                日记的许可声明收缩成一个 CC 图标（Shiro 的 NoteMetaCC 同构）：
                日记没有 `copyright` 字段，不渲染文章页那种条款段落，
                但许可本身是事实，用一行里最安静的方式标出来。
              */}
              <span className="meta-sep">
                <span className="article-cc-badge">
                  <a
                    href={LICENSE_URL}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={t(locale, 'article.info.licenseFull')}
                    title={t(locale, 'article.info.licenseFull')}
                  >
                    <CcIcon className="article-cc-badge__icon" />
                  </a>
                  <span role="tooltip" className="article-cc-badge__tooltip">
                    {t(locale, 'article.info.licenseFull')}
                  </span>
                </span>
              </span>
            </p>
            <Link href={NOTE_LIST_PATH} className="link-quiet meta mt-5 inline-block">
              {t(locale, 'diary.backAll')}
            </Link>
          </footer>
        </article>

        {/* 移动端跟在文末，桌面端落在右侧目录列表下方（第三列） */}
        <div className="xl:col-start-3 xl:row-start-1">
          <ReadingAside
            items={rendered?.toc ?? []}
            targetId="diary-content"
            shellWidth="var(--shell-note-nav)"
            actionRail={{
              id: diary.id,
              type: 'Note',
              like: isInteractionEnabled(),
              subscribe,
              shareUrl: canonical,
            }}
            donate={donate}
          />
        </div>

        {/* 评论区在 grid 内正文那一列：侧栏空间自然延伸至旁边 */}
        <div className="xl:col-start-2">
          <CommentsSection refId={diary.id} timeZone={timeZone} />
        </div>
      </div>
    </Container>
  )
}
