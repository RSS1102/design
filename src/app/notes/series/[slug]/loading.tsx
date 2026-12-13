import { PageLoading } from '@/components/ui/page-loading'

/**
 * 专栏页与 /notes/list 同构：按年份分节、年内按天分组。
 * timeline-years 变体带年份线 + 左轨日期列，与真实结构对齐。
 */
export default function Loading() {
  return <PageLoading variant="timeline-years" />
}
