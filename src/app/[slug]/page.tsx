import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Container } from '@/components/ui/container'
import { ArticleRoomJoin } from '@/components/realtime/article-room-join'
import { PageHeader } from '@/components/ui/page-header'
import { Prose } from '@/components/ui/prose'
import { requireFeature } from '@/core/registry/guard'
import { CommentsSection } from '@/features/comments'
import { getPageBySlug, isNotFound } from '@/lib/api'
import { imageSizeIndex, imagePlaceholderIndex } from '@/lib/content/inline-media'
import { renderMarkdown } from '@/lib/content/markdown'
import { toContentLang } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { isRealtimeEnabled } from '@/lib/realtime/config'
import { formatDate } from '@/lib/utils/date'

interface PageDetailProps {
  params: Promise<{ slug: string }>
}

function decodeParam(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export async function generateMetadata({ params }: PageDetailProps): Promise<Metadata> {
  const { slug } = await params
  try {
    const page = await getPageBySlug(decodeParam(slug))
    return {
      title: page.title,
      description: page.subtitle ?? undefined,
    }
  } catch {
    // metadata 失败不应让页面整体报错：交给页面本身去决定 404
    const locale = await getLocale()
    return { title: t(locale, 'page.meta') }
  }
}

/**
 * 独立页面详情（顶层路径）
 *
 * 全站唯一的独立页面实现：所有页面都走 `/:slug` 顶层路径（如 `/message`、
 * `/about`、`/site`），不再有 `/pages` 前缀。旧 `/pages/:slug` 地址由
 * `next.config.ts` 以 308 重定向到这里，外部链接与收藏继续可用。
 * 「关于」也是这里的一个 slug（旧 `/about` 就是现在的顶层页面，无需再跳）。
 * Markdown 渲染与安全处理走与文章完全相同的管线，不另起一套。
 */
export default async function PageDetailPage({ params }: PageDetailProps) {
  requireFeature('pages')

  const [{ slug: rawSlug }, locale] = await Promise.all([params, getLocale()])
  const slug = decodeParam(rawSlug)

  let page: Awaited<ReturnType<typeof getPageBySlug>>
  try {
    page = await getPageBySlug(slug, { lang: toContentLang(locale) })
  } catch (error) {
    if (isNotFound(error)) notFound()
    throw error
  }

  const isMarkdown = page.contentFormat === 'markdown'
  const rendered =
    isMarkdown && page.content.trim()
      ? await renderMarkdown(page.content, locale, {
          imageSizes: imageSizeIndex(page.images),
          imagePlaceholders: imagePlaceholderIndex(page.images),
          enrichments: page.enrichments,
        })
      : null

  return (
    <Container width="prose">
      {/* 只加入房间、不订阅事件：独立页面也要能被页脚的「谁在读」统计到 */}
      {isRealtimeEnabled() ? <ArticleRoomJoin articleId={page.id} /> : null}
      <PageHeader
        title={page.title}
        meta={
          page.updatedAt ? (
            <p className="meta">
              <time dateTime={page.updatedAt}>
                {tf(locale, 'meta.updated', {
                  date: formatDate(page.updatedAt, 'Asia/Shanghai'),
                })}
              </time>
            </p>
          ) : null
        }
      />

      <div className="rounded-rule-top rounded-rule-strong border-t border-dashed border-[var(--edge-strong)] pt-10">
        {rendered ? (
          <Prose html={rendered.html} />
        ) : (
          <div className="border border-dashed border-[var(--edge)] px-5 py-6">
            <p className="text-small text-[var(--text-heading)]">
              {tf(locale, 'page.unsupportedFormat', { format: page.contentFormat })}
            </p>
            <p className="text-caption mt-2 text-[var(--text-secondary)]">
              {t(locale, 'page.unsupportedFormatHint')}
            </p>
          </div>
        )}
      </div>

      <CommentsSection refId={page.id} />
    </Container>
  )
}
