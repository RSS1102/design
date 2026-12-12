import { Prose } from '@/components/ui/prose'

interface FriendsAnnouncementProps {
  /** 已由服务端 Markdown 管线渲染好的 HTML；null 表示没有公告 */
  html: string | null
}

/**
 * 友链页公告
 *
 * 位置在「交换友链」小标题之上、那条虚线之下（挂在 `.friend-application` 内部）：
 * 看完名单 → 读站长的话 → 再决定要不要申请。
 *
 * 三条克制：
 *   - **没有内容就不渲染容器**。空 Markdown（只有空白、只有被清洗掉的注释）渲染出空 HTML，
 *     这时如果还留下一个空盒子，页面上会多出一块没有文字的空白。
 *   - **不新增一套排版**。里面直接放 `.prose`，标题、列表、行内代码与正文完全同源，
 *     公告不是「另一个富文本组件」。
 *   - **不加纸面、不加边框**。它就是一段正文：没有底色、没有卡片，和文章正文长得一样，
 *     只靠下面的小标题把「公告」与「表单」分开。
 */
export function FriendsAnnouncement({ html }: FriendsAnnouncementProps) {
  if (!html?.trim()) return null

  return (
    <div className="friend-application__announcement">
      <Prose html={html} />
    </div>
  )
}
