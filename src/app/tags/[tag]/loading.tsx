import { PageLoading } from '@/components/ui/page-loading'

/**
 * 标签页是纯列表：行形态与 ArticleRow(withExcerpt) 不同——紧凑、无摘要行，
 * 沿用 rows 的「元信息 / 标题 / 摘要」行节奏即可。
 */
export default function Loading() {
  return <PageLoading />
}
