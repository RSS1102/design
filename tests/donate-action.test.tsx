// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DonateAction } from '@/features/donate/components/donate-action'
import { DonateSlot } from '@/features/donate/components/donate-slot'

const QRCODES = [
  { name: '微信', url: 'https://static.example.com/wechat.webp' },
  { name: '支付宝', url: 'https://static.example.com/alipay.webp' },
]

/** jsdom 没有 matchMedia：按用例切换「是否具备 hover 能力」 */
function stubHover(capable: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: capable,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}

function renderAction(options: { pagesUrl?: string | null } = {}) {
  const view = render(<DonateAction label="赞赏" qrcodes={QRCODES} {...options} />)
  const root = view.container.firstElementChild as HTMLElement
  const trigger =
    screen.queryByRole('button', { name: '赞赏' }) ?? screen.getByRole('link', { name: '赞赏' })
  return { ...view, root, trigger }
}

afterEach(() => {
  cleanup()
  stubHover(false)
})

describe('DonateAction 基础渲染', () => {
  it('默认渲染入口，不渲染二维码浮层', () => {
    renderAction()
    expect(screen.getByRole('button', { name: '赞赏' })).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })
})

describe('点击交互（触摸 / 无 hover 环境）', () => {
  it('点击打开通用底部托盘，再次点击关闭', () => {
    const { trigger } = renderAction()

    fireEvent.click(trigger)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(document.body.querySelector('.bottom-sheet--donate')).toBeTruthy()
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    fireEvent.click(trigger)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('多张二维码按配置顺序渲染，并带对应名称', () => {
    const { trigger } = renderAction()
    fireEvent.click(trigger)

    const images = screen.getAllByRole('img')
    expect(images.map((image) => image.getAttribute('alt'))).toEqual([
      '微信赞赏二维码',
      '支付宝赞赏二维码',
    ])
    expect(images.map((image) => image.getAttribute('src'))).toEqual([
      QRCODES[0]?.url,
      QRCODES[1]?.url,
    ])
    expect(screen.getByText('微信')).toBeTruthy()
    expect(screen.getByText('支付宝')).toBeTruthy()
  })

  it('点托盘空白处（托盘自身即关闭面）关闭', () => {
    const { trigger } = renderAction()
    fireEvent.click(trigger)
    expect(screen.getByRole('dialog')).toBeTruthy()

    // 手势层是 Content 的内部容器（handler 挂它，不经过 vaul 被短路的
    // Content）：点空白 = 点在层本身
    const layer = document.body.querySelector('.sheet-gesture-layer') as HTMLElement
    fireEvent.mouseDown(layer)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Escape 关闭并把焦点还给入口', () => {
    const { trigger } = renderAction()
    fireEvent.click(trigger)
    expect(screen.getByRole('dialog')).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})

describe('移动端托盘与 Pages URL 直达', () => {
  it('配置 Pages URL 后，触屏点击直接跳转（不再打开托盘）', () => {
    stubHover(false)
    renderAction({ pagesUrl: 'https://support.example.com/donate' })

    const trigger = screen.getByRole('link', { name: '赞赏' })
    fireEvent.click(trigger)

    // 入口本身就是链接：jsdom 不做导航，只验证没有浮层、没有拦截默认行为
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.querySelector('.bottom-sheet--donate')).toBeNull()
    expect(trigger.getAttribute('href')).toBe('https://support.example.com/donate')
  })
})

describe('桌面悬停浮卡', () => {
  it('鼠标悬停打开轻量浮卡（非全屏遮罩），移开宽限期后关闭', () => {
    vi.useFakeTimers()
    try {
      stubHover(true)
      const { root } = renderAction()

      fireEvent.pointerEnter(root, { pointerType: 'mouse' })
      expect(screen.getByRole('dialog')).toBeTruthy()
      expect(document.body.querySelector('.donate-popover')).toBeTruthy()
      // 悬停路径不再使用全屏遮罩
      expect(document.body.querySelector('.donate-layer--overlay')).toBeNull()

      fireEvent.pointerLeave(root, { pointerType: 'mouse' })
      // 宽限期内仍然可见（允许指针跨过空隙进入浮卡）
      expect(document.body.querySelector('.donate-popover')).toBeTruthy()
      act(() => {
        vi.advanceTimersByTime(200)
      })
      expect(document.body.querySelector('.donate-popover')).toBeNull()
      expect(screen.queryByRole('dialog')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('指针从触发器移入浮卡不关闭，再移出浮卡才关闭', () => {
    vi.useFakeTimers()
    try {
      stubHover(true)
      const { root } = renderAction()

      fireEvent.pointerEnter(root, { pointerType: 'mouse' })
      const popover = document.body.querySelector('.donate-popover') as HTMLElement
      fireEvent.pointerLeave(root, { pointerType: 'mouse' })
      fireEvent.pointerEnter(popover, { pointerType: 'mouse' })
      act(() => {
        vi.advanceTimersByTime(300)
      })
      expect(document.body.querySelector('.donate-popover')).toBeTruthy()

      fireEvent.pointerLeave(popover, { pointerType: 'mouse' })
      act(() => {
        vi.advanceTimersByTime(200)
      })
      expect(document.body.querySelector('.donate-popover')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('Pages URL 配置下，桌面入口保留跳转链接，悬停展示二维码浮卡', () => {
    stubHover(true)
    const { root } = renderAction({ pagesUrl: 'https://support.example.com/donate' })
    const trigger = screen.getByRole('link', { name: '赞赏' })
    expect(trigger.getAttribute('href')).toBe('https://support.example.com/donate')

    fireEvent.pointerEnter(root, { pointerType: 'mouse' })
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(document.body.querySelector('.donate-popover')).toBeTruthy()
    expect(document.body.querySelector('.donate-layer--overlay')).toBeNull()
  })

  it('触摸设备不会因为合成 pointerEnter 而展开', () => {
    stubHover(false)
    const { root } = renderAction()

    fireEvent.pointerEnter(root, { pointerType: 'touch' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('图片加载失败降级', () => {
  it('失败的那一张替换为文字占位，其余不受影响', () => {
    const { trigger } = renderAction()
    fireEvent.click(trigger)

    const first = screen.getByRole('img', { name: '微信赞赏二维码' })
    fireEvent.error(first)

    expect(screen.queryByRole('img', { name: '微信赞赏二维码' })).toBeNull()
    expect(screen.getByText('二维码加载失败')).toBeTruthy()
    expect(screen.getByRole('img', { name: '支付宝赞赏二维码' })).toBeTruthy()
  })
})

describe('DonateSlot 可见性开关', () => {
  it('enabled=false 时什么都不渲染', () => {
    const { container } = render(
      <DonateSlot theme={{ donate: { enabled: false, qrcode: QRCODES.map((q) => ({ ...q })) } }} />,
    )
    expect(container.innerHTML).toBe('')
  })

  it('没有二维码时不渲染', () => {
    const { container } = render(<DonateSlot theme={{ donate: { enabled: true } }} />)
    expect(container.innerHTML).toBe('')
  })

  it('二维码全部非法时不渲染', () => {
    const { container } = render(
      <DonateSlot
        theme={{ donate: { enabled: true, qrcode: [{ name: 'x', url: 'javascript:alert(1)' }] } }}
      />,
    )
    expect(container.innerHTML).toBe('')
  })

  it('开启且有合法二维码时渲染入口，名称缺省用配置文案', () => {
    render(
      <DonateSlot
        theme={{
          donate: { enabled: true, qrcode: [{ name: '微信', url: 'https://a.example/q.png' }] },
        }}
      />,
    )
    expect(screen.getByRole('button', { name: '赞赏' })).toBeTruthy()
  })
})

describe('赞赏入口的归属：列表不给，详情页给', () => {
  const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')

  /**
   * 这条规则来自一次真实回归：`f13da24` 建 donate 模块时把 `DonateSlot`
   * 直接写进了列表条目组件，导致日记列表每条都带一个赞赏入口
   * （5 条日记 = 5 个募捐按钮），而 `/articles` 列表没有。
   * 两个同构页面的行为不该不一致，所以规则写在这里而不是靠人记。
   */

  it('日记列表不承载赞赏入口', () => {
    // 列表条目：唯一消费者是 diary-day-group（列表），详情页从不 import 它
    const diaryEntry = read('src/features/diaries/components/diary-entry.tsx')
    expect(diaryEntry).not.toContain('DonateSlot')
    expect(diaryEntry).not.toContain("from '@/features/donate'")
    // 不再为了渲染赞赏去读主题配置
    expect(diaryEntry).not.toContain('getThemeConfig')

    // 列表链路的另外两层也不该有
    expect(read('src/features/diaries/components/diary-day-group.tsx')).not.toContain('Donate')
    expect(read('src/app/diaries/page.tsx')).not.toContain('Donate')
  })

  it('文章列表不承载赞赏入口', () => {
    expect(read('src/app/posts/page.tsx')).not.toContain('Donate')
    expect(read('src/features/articles/components/article-row.tsx')).not.toContain('Donate')
  })

  it('文章详情与日记详情都把赞赏交给阅读辅助栏', () => {
    const articlePage = read('src/app/posts/[category]/[slug]/page.tsx')
    const diaryPage = read('src/app/notes/[nid]/page.tsx')

    for (const [name, page] of [
      ['文章详情', articlePage],
      ['日记详情', diaryPage],
    ] as const) {
      // 配置在页面侧读，可见性判定同一入口
      expect(page, `${name} 缺少 donate 配置读取`).toContain('isDonateVisible')
      // 操作入口以数据形态交给 ReadingAside（actionRail prop），由它统一渲染多份实例
      expect(page, `${name} 缺少 actionRail 数据`).toContain('actionRail={{')
      // 赞赏作为独立 prop 交给 ReadingAside，不混入 actionRail 数据
      expect(page, `${name} 没把 donate 传给 ReadingAside`).toContain('donate={donate}')
      const railStart = page.indexOf('actionRail={{')
      const railEnd = page.indexOf('}}', railStart)
      expect(page.slice(railStart, railEnd)).not.toContain('donate')
      expect(page, `${name} 未传递 Pages URL`).toContain('pagesUrl: donateConfig.pagesUrl')
      expect(page, `${name} 不该自己渲染弹层`).not.toContain('role="dialog"')
    }
  })

  it('赞赏实现仍然只有一套：浮层只在 donate 模块里', () => {
    const actionRail = read('src/components/reading/action-rail.tsx')
    const readingTools = read('src/components/reading/reading-tools.tsx')

    // 唯一的浮层实现经 DonateAction 暴露；阅读辅助栏独立挂载，ActionRail 不处理赞赏
    expect(readingTools).toContain("from '@/features/donate/components/donate-action'")
    expect(readingTools).toContain('<DonateAction')
    expect(readingTools).toContain('pagesUrl={donate.pagesUrl}')
    expect(readingTools).not.toContain('role="dialog"')
    expect(actionRail).not.toContain('DonateAction')
    expect(actionRail).not.toContain('donate')

    // 页面与列表都不得自行拼出赞赏弹层
    for (const path of [
      'src/app/posts/[category]/[slug]/page.tsx',
      'src/app/notes/[nid]/page.tsx',
      'src/features/diaries/components/diary-entry.tsx',
    ]) {
      expect(read(path), `${path} 出现了第二份弹层`).not.toContain('role="dialog"')
    }
  })
})
