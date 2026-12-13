// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ThemeHomepageMoreItem } from '@/core/config/theme'
import type { SubscribeOptions } from '@/features/interactions'

const system = vi.hoisted(() => ({
  getState: vi.fn(() => 'off'),
  enable: vi.fn(async () => 'on'),
  disable: vi.fn(),
  notify: vi.fn(() => true),
}))

vi.mock('@/lib/notifications/system', () => ({
  systemNotifications: system,
}))

import { HomeMore } from '@/components/home/home-more'

/**
 * 首页「更多」
 *
 * 两条线各自钉住：
 * - 点赞 / 订阅是**内置固定入口**，不吃 `items`：不传配置也在、传了配置也在原位；
 * - `items` 只决定后面多出哪几个自定义链接（站内 `<a>` / 站外新标签两种形态）；
 * - 交互模块关闭时两个内置入口消失，自定义链接照旧。
 */

afterEach(cleanup)

beforeEach(() => {
  system.getState.mockReset().mockReturnValue('off')
  system.enable.mockReset().mockResolvedValue('on')
  system.disable.mockReset()
  system.notify.mockReset().mockReturnValue(true)
})

const INTERNAL: ThemeHomepageMoreItem = {
  title: '归档',
  url: '/archives',
  icon: null,
  color: null,
}
const EXTERNAL: ThemeHomepageMoreItem = {
  title: 'GitHub',
  url: 'https://github.com/miaoermua',
  icon: null,
  color: null,
}

const SUBSCRIBE_OPTIONS: SubscribeOptions = {
  enabled: true,
  types: ['post_c', 'note_c'],
  channels: [],
}

describe('首页更多：内置入口', () => {
  it('不配自定义链接也渲染「点赞 + 订阅」，且排在最前', () => {
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )

    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0].textContent).toContain('点赞')
    expect(buttons[1].textContent).toContain('订阅')
  })

  it('配了自定义链接时内置入口不被顶掉，排在链接前面', () => {
    render(
      <HomeMore
        items={[INTERNAL, EXTERNAL]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )

    expect(screen.getByRole('button', { name: /点赞/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: '订阅' })).toBeTruthy()
    expect(screen.getByRole('link', { name: '归档' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'GitHub' })).toBeTruthy()
  })

  it('交互模块关闭：内置入口不渲染，自定义链接照旧', () => {
    render(
      <HomeMore
        items={[INTERNAL]}
        interactionsEnabled={false}
        siteLikeCount={null}
        subscribeOptions={null}
      />,
    )

    expect(screen.queryByRole('button', { name: /点赞/ })).toBeNull()
    expect(screen.queryByRole('button', { name: '订阅' })).toBeNull()
    expect(screen.getByRole('link', { name: '归档' })).toBeTruthy()
  })

  it('没有点赞数时不渲染计数占位', () => {
    render(<HomeMore items={[]} interactionsEnabled siteLikeCount={null} subscribeOptions={null} />)
    const button = screen.getByRole('button', { name: /点赞/ })
    expect(button.querySelector('.home-more__count')).toBeNull()
  })

  it('有点赞数时在按钮里显示计数', () => {
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={627}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )
    expect(screen.getByRole('button', { name: /点赞/ }).textContent).toContain('627')
  })
})

describe('首页更多：自定义链接', () => {
  it('站内路径不开新标签，外部地址新开标签', () => {
    render(
      <HomeMore
        items={[INTERNAL, EXTERNAL]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={null}
      />,
    )

    const internal = screen.getByRole('link', { name: '归档' })
    expect(internal.getAttribute('href')).toBe('/archives')
    expect(internal.getAttribute('target')).toBeNull()

    const external = screen.getByRole('link', { name: 'GitHub' })
    expect(external.getAttribute('href')).toBe('https://github.com/miaoermua')
    expect(external.getAttribute('target')).toBe('_blank')
  })
})

describe('首页更多：订阅入口', () => {
  it('点击之前不渲染 dialog', () => {
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )

    // 关闭态必须是「没有节点」，不是「有节点但藏起来」
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('订阅按钮存在，点击后打开弹窗', () => {
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )

    const button = screen.getByRole('button', { name: '订阅' })
    expect(button).toBeTruthy()

    fireEvent.click(button)

    // 订阅弹窗是居中浮层（非模态），对齐 Shiro：无遮罩、不锁滚动
    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeTruthy()
    expect(dialog.getAttribute('aria-modal')).toBeNull()
  })

  it('Escape 关闭首页入口打开的弹窗', () => {
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))
    expect(screen.getByRole('dialog')).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('subscribeOptions 的邮件类型与频道被完整传进弹窗', () => {
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={{
          enabled: true,
          types: ['post_c'],
          channels: [
            {
              id: 'channel:0',
              title: 'Telegram 频道',
              url: 'https://t.me/folio_demo',
              icon: { type: 'builtin', name: 'telegram' },
              color: null,
            },
          ],
        }}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    // 只有 post_c → 只出现「新文章」一个勾选项，没有「新日记」
    expect(screen.getByText('新文章')).toBeTruthy()
    expect(screen.queryByText('新日记')).toBeNull()
    expect(screen.getByRole('link', { name: /Telegram 频道/ })).toBeTruthy()
  })

  it('弹窗内有 RSS 链接', () => {
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    expect(screen.getByRole('link', { name: '/feed' }).getAttribute('href')).toBe('/feed')
  })

  it('弹窗内有浏览器通知开关', () => {
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const notifyToggle = screen.getByRole('button', { name: /未开启/ })
    expect(notifyToggle).toBeTruthy()
    expect(notifyToggle.getAttribute('aria-pressed')).toBe('false')
  })

  it('不支持时通知开关禁用并给出原因', () => {
    system.getState.mockReturnValue('unsupported')
    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const notifyToggle = screen.getByRole('button', { name: /浏览器不支持/ })
    expect((notifyToggle as HTMLButtonElement).disabled).toBe(true)
  })

  it('点击通知开关会申请权限', async () => {
    system.getState.mockReturnValue('off')
    system.enable.mockResolvedValue('blocked')

    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))
    fireEvent.click(screen.getByRole('button', { name: /未开启/ }))

    await waitFor(() => expect(system.enable).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: /浏览器已阻止/ })).toBeTruthy())
  })

  it('已开启时再点是关闭，不再次申请权限', async () => {
    system.getState.mockReturnValue('on')

    render(
      <HomeMore
        items={[]}
        interactionsEnabled
        siteLikeCount={null}
        subscribeOptions={SUBSCRIBE_OPTIONS}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const notifyToggle = screen.getByRole('button', { name: /已开启/ })
    await waitFor(() => expect(notifyToggle.getAttribute('aria-pressed')).toBe('true'))

    fireEvent.click(notifyToggle)
    expect(system.disable).toHaveBeenCalledTimes(1)
    expect(system.enable).not.toHaveBeenCalled()
  })

  it('subscribeOptions 为 null 时弹窗内无邮件表单', () => {
    render(<HomeMore items={[]} interactionsEnabled siteLikeCount={null} subscribeOptions={null} />)
    fireEvent.click(screen.getByRole('button', { name: '订阅' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeTruthy()
    // 无邮件类型时不应渲染邮件输入框
    expect(screen.queryByPlaceholderText('留下你的邮箱哦 *')).toBeNull()
  })
})
