import { PageLoading } from '@/components/ui/page-loading'

/**
 * 分类页列表用 withExcerpt 行（标题 → 摘要 → 元信息），
 * rows-excerpt 变体与真实行形状对齐，减少内容到达时的跳变。
 */
export default function Loading() {
  return <PageLoading variant="rows-excerpt" />
}
