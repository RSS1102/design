import type { Metadata } from 'next'
import { Container } from '@/components/ui/container'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader, SectionHeading } from '@/components/ui/page-header'
import { getThemeConfig } from '@/core/config/theme'
import { requireFeature } from '@/core/registry/guard'
import { ExpiredFriendItem, FriendCard } from '@/features/friends/friend-card'
import { FriendApplication } from '@/features/friends/friend-application'
import { listExpiredFriendLinks, listFriendLinks } from '@/lib/api'
import { renderMarkdown } from '@/lib/content/markdown'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { loadSiteContext } from '@/lib/site'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  return {
    title: t(locale, 'friends.title'),
    description: t(locale, 'friends.description'),
  }
}

export default async function FriendsPage() {
  requireFeature('friends')

  const locale = await getLocale()
  const [theme, siteContext] = await Promise.all([getThemeConfig(), loadSiteContext()])

  // 可见状态来自主题配置的白名单（默认 [pass, expired]）；审核中 / 屏蔽 / 拒绝
  // 只有在前两者之外的配置里被点名才可能出现，且屏蔽 / 拒绝永远无法被点名。
  const { announcement, visibleStates } = theme.friends
  const [links, expiredLinks, announcementHtml] = await Promise.all([
    listFriendLinks(visibleStates),
    listExpiredFriendLinks(visibleStates),
    // 公告走与文章完全相同的服务端 Markdown 管线（含 sanitize 白名单），
    // 这里只取 HTML；TOC 对一段公告没有意义。
    announcement ? renderMarkdown(announcement, locale).then((rendered) => rendered.html) : null,
  ])

  return (
    <Container className="@container">
      <PageHeader
        title={t(locale, 'friends.heading')}
        description={t(locale, 'friends.description')}
        meta={<p className="meta">{tf(locale, 'friends.count', { count: links.length })}</p>}
      />

      {/* 列数由内容容器的实际可用宽度决定（Container 上的 `@container`），不看视口。
          阈值 = 列数 × 卡片宽 19.5rem + (列数 − 1) × 列间距 2.5rem：
          两列 41.5rem（664px）、三列 63.5rem（1016px）。差 1px 都不放下一整列，
          所以轨道始终是完整的 19.5rem，卡片、邮票与文字区在任何列数下都不被压缩。 */}
      {links.length > 0 ? (
        <ul className="grid grid-cols-1 justify-items-center gap-3 @min-[41.5rem]:grid-cols-[repeat(2,minmax(0,19.5rem))] @min-[41.5rem]:justify-center @min-[41.5rem]:gap-10 @min-[63.5rem]:grid-cols-[repeat(3,minmax(0,19.5rem))]">
          {links.map((link) => (
            <li key={link.id}>
              <FriendCard link={link} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={t(locale, 'friends.emptyTitle')}
          description={t(locale, 'friends.emptyHint')}
        />
      )}

      {/* 已过期的友链：与上面的信封隔开、单开一类。只有站名与描述两行文字，
          不做卡片；轨道与上面信封完全相同（19.5rem 定宽列 + 2.5rem 列距 + 居中），
          在同一组容器断点上切换，所以两块的列缘逐列对齐。 */}
      {expiredLinks.length > 0 ? (
        <section className="mt-12" aria-label={t(locale, 'friends.expiredTitle')}>
          <SectionHeading
            title={t(locale, 'friends.expiredTitle')}
            action={
              <p className="meta">{tf(locale, 'friends.count', { count: expiredLinks.length })}</p>
            }
          />
          <ul className="mt-6 grid grid-cols-[minmax(0,19.5rem)] justify-center gap-x-10 gap-y-5 @min-[41.5rem]:grid-cols-[repeat(2,minmax(0,19.5rem))] @min-[63.5rem]:grid-cols-[repeat(3,minmax(0,19.5rem))]">
            {expiredLinks.map((link) => (
              <li key={link.id}>
                <ExpiredFriendItem link={link} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* 公告交给申请区块渲染：它落在虚线之下、「交换友链」小标题之上 */}
      <FriendApplication siteIdentity={siteContext.identity} announcementHtml={announcementHtml} />
    </Container>
  )
}
