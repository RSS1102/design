'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { mergeThreadReplies } from '@/lib/api/domain/comment'
import type { CommentItem, CommentPage } from '@/lib/api/domain/comment'
import { iconClass } from '@/components/ui/icons'
import { useLocale } from '@/lib/i18n/client'
import { t, type MessageKey } from '@/lib/i18n/dictionary'
import { notify } from '@/lib/notifications/store'
import { CommentCard } from './comment-card'
import { CommentComposer } from './comment-composer'

interface CommentsThreadProps {
  refId: string
  timeZone: string
  allowGuest: boolean
  /** 服务端渲染好的第一页，首帧就有内容，不依赖客户端请求 */
  initial: CommentPage
}

type Sort = 'pinned' | 'newest' | 'oldest'

/** 排序项只存字典键：label 在渲染时按当前 locale 取，不在模块顶部固化中文 */
const SORTS: Array<{ value: Sort; labelKey: MessageKey }> = [
  { value: 'pinned', labelKey: 'comments.sortPinned' },
  { value: 'newest', labelKey: 'comments.sortNewest' },
  { value: 'oldest', labelKey: 'comments.sortOldest' },
]

/**
 * 评论区容器（客户端）
 *
 * 版面顺序按「先看见别人说什么，再决定自己说什么」还是「先写再说」权衡过：
 * 这里选**输入区在列表之上**——评论数通常只有个位数，压到底部会让读者
 * 以为没有入口；置顶之后表单在首屏可见，长列表也不会把入口推到很远。
 *
 * 第一页由服务端给出，之后的动作都在浏览器里完成：
 *   - 加载更多根评论 → `GET /api/comments`（page/size，游标无关）
 *   - 展开长线程中段 → `GET /api/comments/thread`（next_cursor，独立分页模型）
 *   - 切换排序 → 重新取第一页
 *
 * 树重建与合并用的是领域层的纯函数（`@/lib/api/domain/comment`），
 * 不从 `@/lib/api` 入口导入——那里带着请求层，不该进客户端包。
 */
export function CommentsThread({ refId, timeZone, allowGuest, initial }: CommentsThreadProps) {
  const locale = useLocale()
  const [page, setPage] = useState<CommentPage>(initial)
  const [sort, setSort] = useState<Sort>('pinned')
  const [busy, setBusy] = useState<'more' | 'sort' | string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** 下一页取失败：自动加载停下，把按钮交回给读者重试 */
  const [moreFailed, setMoreFailed] = useState(false)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const fetchPage = useCallback(
    async (nextPage: number, nextSort: Sort): Promise<CommentPage | null> => {
      try {
        const params = new URLSearchParams({
          refId,
          page: String(nextPage),
          size: '20',
          sort: nextSort,
        })
        const response = await fetch(`/api/comments?${params.toString()}`)
        if (!response.ok) return null
        return (await response.json()) as CommentPage
      } catch {
        return null
      }
    },
    [refId],
  )

  /** 重新取第一页：提交成功、切换排序后都用它，保证顺序与置顶标记是最新的 */
  const reload = useCallback(async () => {
    setBusy('sort')
    setError(null)
    const fresh = await fetchPage(1, sort)
    setBusy(null)
    if (!fresh) {
      setError(t(locale, 'comments.refreshFailed'))
      return
    }
    setPage(fresh)
  }, [fetchPage, locale, sort])

  /**
   * 取下一页。
   *
   * 由列表底部的哨兵自动触发（对齐 Shiro 的 LoadMoreIndicator），不靠点按钮；
   * 只有失败时才把按钮交回来重试。失败同时发 toast：列表底部那句小字常常
   * 在视口之外，读者只会觉得「评论怎么停了」。
   */
  const loadMore = useCallback(async () => {
    if (busy) return
    setBusy('more')
    setError(null)
    setMoreFailed(false)

    const next = await fetchPage(page.page + 1, sort)
    setBusy(null)

    if (!next) {
      const message = t(locale, 'comments.loadFailed')
      setMoreFailed(true)
      setError(message)
      notify({ level: 'error', title: message })
      return
    }

    setPage((prev) => ({
      ...next,
      items: [...prev.items, ...next.items],
      total: next.total,
    }))
  }, [busy, fetchPage, locale, page.page, sort])

  // 自动加载：哨兵进入视口前 200px 就开始取，滚到底时内容已经就位
  useEffect(() => {
    if (!page.hasNext || moreFailed || busy) return
    const node = sentinelRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore()
      },
      { rootMargin: '0px 0px 200px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [busy, loadMore, moreFailed, page.hasNext])

  function changeSort(next: Sort) {
    if (next === sort || busy) return
    setSort(next)
    setBusy('sort')
    void fetchPage(1, next).then((fresh) => {
      setBusy(null)
      if (!fresh) {
        setError(t(locale, 'comments.sortFailed'))
        return
      }
      setPage(fresh)
    })
  }

  /** 长线程补页：把新回复合进对应根评论的子树 */
  async function loadThread(rootId: string) {
    const root = page.items.find((item) => item.id === rootId)
    if (!root?.nextCursor || busy) return

    setBusy(rootId)
    setError(null)

    try {
      const params = new URLSearchParams({ rootId, cursor: root.nextCursor })
      const response = await fetch(`/api/comments/thread?${params.toString()}`)
      if (!response.ok) throw new Error('thread failed')
      const result = (await response.json()) as {
        items: CommentItem[]
        remaining: number
        nextCursor: string | null
      }

      setPage((prev) => ({
        ...prev,
        items: prev.items.map((item) => {
          if (item.id !== rootId) return item

          // 没有任何进展就不能再留一个「继续加载」的按钮：
          // 否则点一次请求一次、永远回到同一处，等于用网络换一个死循环。
          if (result.items.length === 0) {
            return mergeThreadReplies(item, [], { hiddenCount: 0, nextCursor: null })
          }

          return mergeThreadReplies(item, result.items, {
            hiddenCount: result.remaining,
            nextCursor: result.nextCursor,
          })
        }),
      }))
    } catch {
      setError(t(locale, 'comments.repliesFailed'))
    } finally {
      setBusy(null)
    }
  }

  const sorting = busy === 'sort'

  return (
    <section aria-labelledby="comments-heading" className="comments">
      <header className="comments__head">
        <h2 id="comments-heading" className="comments__title">
          {t(locale, 'comments.title')}
          {page.total > 0 ? (
            <span className="comments__count inline-flex items-center gap-1">
              <i className={iconClass('comment', 'size-[0.85em]')} aria-hidden="true" />
              {page.total}
            </span>
          ) : null}
        </h2>

        {page.total > 0 ? (
          <div className="comments__sort" role="group" aria-label={t(locale, 'comments.sortLabel')}>
            {SORTS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => changeSort(item.value)}
                aria-pressed={sort === item.value}
                className="folio-btn folio-btn--ghost folio-btn--sm"
              >
                {t(locale, item.labelKey)}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      {allowGuest ? (
        <CommentComposer refId={refId} onSuccess={reload} />
      ) : (
        <p className="comments__notice">
          <i aria-hidden="true" className={iconClass('commentLocked', 'comments__state-icon')} />
          {t(locale, 'comments.anonymousDisabled')}
        </p>
      )}

      <div aria-busy={sorting || undefined}>
        {page.items.length === 0 ? (
          <p className="comments__empty">
            <i aria-hidden="true" className={iconClass('commentEmpty', 'comments__state-icon')} />
            {page.total > 0 ? t(locale, 'comments.emptyPage') : t(locale, 'comments.empty')}
          </p>
        ) : (
          <ul className="comments__list">
            {page.items.map((item) => (
              <CommentCard
                key={item.id}
                comment={item}
                rootId={item.id}
                timeZone={timeZone}
                allowGuest={allowGuest}
                onChanged={reload}
                onLoadThread={loadThread}
              />
            ))}
          </ul>
        )}

        {page.hasNext ? (
          moreFailed ? (
            // 失败才出面：居中排，靠左会像「这一页没做完」
            <div className="comments__more-center">
              <button
                type="button"
                onClick={() => void loadMore()}
                className="comments__more inline-flex items-center gap-1"
              >
                <i aria-hidden="true" className={iconClass('loadMore', 'size-[0.9em]')} />
                {t(locale, 'comments.loadMore')}
              </button>
            </div>
          ) : (
            <>
              {/* 哨兵：1px 高，滚到它附近就自动取下一页 */}
              <div ref={sentinelRef} className="comments__more-sentinel" aria-hidden="true" />
              {busy === 'more' ? (
                <p className="comments__more-center" role="status">
                  {t(locale, 'comments.loadingMore')}
                </p>
              ) : null}
            </>
          )
        ) : null}

        {error ? (
          <p role="status" className="comments__error">
            <i aria-hidden="true" className={iconClass('commentError', 'comments__state-icon')} />
            {error}
          </p>
        ) : null}
      </div>
    </section>
  )
}
