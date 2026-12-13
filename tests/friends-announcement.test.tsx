// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { FriendsAnnouncement } from '@/features/friends/friends-announcement'

/**
 * 友链页公告容器
 *
 * 只钉一件事：**没有内容就没有容器**。空公告（null、空串、只有空白、只渲染出空 HTML）
 * 不该在页面上留下一段空白；有内容时才出现容器，且内容走 `.prose`（与正文同一套排版，
 * 不带纸面、不带边框）。
 */

afterEach(() => {
  cleanup()
})

describe('友链公告：空内容不渲染容器', () => {
  it('null 不渲染任何东西', () => {
    const { container } = render(<FriendsAnnouncement html={null} />)
    expect(container.innerHTML).toBe('')
  })

  it('空串与纯空白同样不渲染', () => {
    for (const html of ['', '   ', '\n\t ']) {
      const { container } = render(<FriendsAnnouncement html={html} />)
      expect(container.innerHTML).toBe('')
      cleanup()
    }
  })
})

describe('友链公告：有内容时套 prose', () => {
  it('HTML 进入 .prose 作用域，且外层只是普通块（没有纸面/边框）', () => {
    const { container } = render(<FriendsAnnouncement html={'<p>本周暂停收新友链</p>'} />)
    const wrapper = container.querySelector('.friend-application__announcement')
    expect(wrapper).not.toBeNull()
    const prose = wrapper?.querySelector('.prose')
    expect(prose?.innerHTML).toBe('<p>本周暂停收新友链</p>')
    expect(wrapper?.textContent).toContain('本周暂停收新友链')
  })
})
