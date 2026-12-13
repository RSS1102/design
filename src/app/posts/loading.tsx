import { PageLoadingArticles } from '@/components/ui/page-loading-articles'

/**
 * /posts 的加载骨架走独立组件：文章列表是「主列 + 18rem 侧栏」两栏，
 * 通用 PageLoading 的单列形状套上去会在侧栏出现时产生跳变。
 */
export default function Loading() {
  return <PageLoadingArticles />
}
