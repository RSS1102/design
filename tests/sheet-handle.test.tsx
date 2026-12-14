// @vitest-environment jsdom
/**
 * 托盘把手的收起判定
 *
 * 收起有两条路：拖过 96px，或甩得够快（> 0.5 px/ms 且位移过 24px）。
 * 这一组把两者的边界钉住，尤其是「看起来该关却不该关」的那几种：
 * 慢拖后停一下再松手、点按时的轻微抖动、向上拖。
 *
 * 时间戳由用例自己给（`pointer()` 里显式写死 `timeStamp`），
 * 不依赖 jsdom 的 `performance.now()`，速度判定才可复现。
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SheetHandle } from '@/components/ui/sheet-handle'

interface PointerInit {
  clientY: number
  timeStamp: number
}

function pointer(type: string, { clientY, timeStamp }: PointerInit): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clientY', { value: clientY })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  Object.defineProperty(event, 'timeStamp', { value: timeStamp })
  return event
}

function setup(topContent?: ReactNode) {
  const panel = document.createElement('div')
  const animate = vi.fn((_keyframes: unknown, _options?: { duration?: number }) => ({
    finished: Promise.resolve(),
    cancel: vi.fn(),
  }))
  panel.animate = animate as unknown as typeof panel.animate
  document.body.append(panel)

  const onDismiss = vi.fn()
  render(
    <SheetHandle panelRef={{ current: panel }} onDismiss={onDismiss} label="收起托盘">
      {topContent}
    </SheetHandle>,
  )
  const handle = screen.getByRole('button', { name: '收起托盘' })
  const zone = document.querySelector('.sheet-drag-zone') as HTMLElement

  return { panel, animate, onDismiss, handle, zone }
}

/** 按下 → 一串 move → 松手。`steps` 是 [clientY, timeStamp] 序列。 */
function drag(handle: HTMLElement, start: PointerInit, steps: PointerInit[], up: PointerInit) {
  fireEvent(handle, pointer('pointerdown', start))
  for (const step of steps) fireEvent(handle, pointer('pointermove', step))
  fireEvent(handle, pointer('pointerup', up))
}

beforeEach(() => {
  // jsdom 没有指针捕获与 Web Animations，组件用到的那几个方法补上
  Element.prototype.setPointerCapture = vi.fn()
  Element.prototype.releasePointerCapture = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('距离判定（原有行为，回归）', () => {
  it('拖过 96px 收起，退出用 180ms', async () => {
    const { handle, animate, onDismiss } = setup()
    drag(handle, { clientY: 100, timeStamp: 1000 }, [{ clientY: 200, timeStamp: 1200 }], {
      clientY: 200,
      timeStamp: 1210,
    })

    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
    expect(animate).toHaveBeenCalledTimes(1)
    expect(animate.mock.calls[0][1]).toMatchObject({ duration: 180 })
  })

  it('没拖够 96px 且速度不够：弹回，不收起', async () => {
    const { handle, animate, onDismiss } = setup()
    // 50px / 500ms = 0.1 px/ms
    drag(
      handle,
      { clientY: 100, timeStamp: 1000 },
      [
        { clientY: 120, timeStamp: 1200 },
        { clientY: 150, timeStamp: 1500 },
      ],
      { clientY: 150, timeStamp: 1510 },
    )

    await act(async () => {})
    expect(onDismiss).not.toHaveBeenCalled()
    expect(animate).toHaveBeenCalledTimes(1)
    expect(animate.mock.calls[0][1]).toMatchObject({ duration: 220 })
  })
})

describe('速度判定（新增）', () => {
  it('没拖够 96px 但甩得够快：收起，退出用 120ms', async () => {
    const { handle, animate, onDismiss } = setup()
    // 60px / 100ms = 0.6 px/ms
    drag(
      handle,
      { clientY: 100, timeStamp: 1000 },
      [
        { clientY: 130, timeStamp: 1050 },
        { clientY: 160, timeStamp: 1100 },
      ],
      { clientY: 160, timeStamp: 1110 },
    )

    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
    expect(animate.mock.calls[0][1]).toMatchObject({ duration: 120 })
  })

  it('只算最近 100ms：先慢拖再快甩，按最后那一段判', async () => {
    const { handle, onDismiss } = setup()
    drag(
      handle,
      { clientY: 100, timeStamp: 1000 },
      [
        // 慢：10px / 400ms
        { clientY: 110, timeStamp: 1400 },
        { clientY: 130, timeStamp: 1450 },
        // 快：最后 100ms 内走了 80px = 0.8 px/ms，总位移 90px 仍不到 96px
        { clientY: 190, timeStamp: 1500 },
      ],
      { clientY: 190, timeStamp: 1510 },
    )

    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
  })

  it('速度刚好卡在 0.5 px/ms：不收起（阈值是严格大于）', async () => {
    const { handle, onDismiss } = setup()
    // 50px / 100ms = 0.5 px/ms
    drag(handle, { clientY: 100, timeStamp: 1000 }, [{ clientY: 150, timeStamp: 1100 }], {
      clientY: 150,
      timeStamp: 1110,
    })

    await act(async () => {})
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('位移不到 24px：再快也不收起（点按抖动保护）', async () => {
    const { handle, onDismiss } = setup()
    // 10px / 20ms = 0.5 → 再快一点：15px / 20ms = 0.75，但位移只有 15px
    drag(
      handle,
      { clientY: 100, timeStamp: 1000 },
      [
        { clientY: 105, timeStamp: 1010 },
        { clientY: 115, timeStamp: 1020 },
      ],
      { clientY: 115, timeStamp: 1025 },
    )

    await act(async () => {})
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('松手前停住超过 80ms：速度归零，不收起', async () => {
    const { handle, onDismiss } = setup()
    drag(
      handle,
      { clientY: 100, timeStamp: 1000 },
      [
        { clientY: 130, timeStamp: 1050 },
        { clientY: 160, timeStamp: 1100 },
      ],
      // 停住 200ms 才松手
      { clientY: 160, timeStamp: 1300 },
    )

    await act(async () => {})
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('向上拖：不收起', async () => {
    const { handle, animate, onDismiss } = setup()
    drag(
      handle,
      { clientY: 200, timeStamp: 1000 },
      [
        { clientY: 170, timeStamp: 1050 },
        { clientY: 140, timeStamp: 1100 },
      ],
      { clientY: 140, timeStamp: 1110 },
    )

    await act(async () => {})
    expect(onDismiss).not.toHaveBeenCalled()
    expect(animate).not.toHaveBeenCalled()
  })
})

describe('点一下把手', () => {
  it('没有拖动：点一下直接收起', async () => {
    const { handle, onDismiss } = setup()
    fireEvent(handle, pointer('pointerdown', { clientY: 100, timeStamp: 1000 }))
    fireEvent(handle, pointer('pointerup', { clientY: 100, timeStamp: 1050 }))
    fireEvent.click(handle)

    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
  })
})

describe('拖动区（顶部非滚动区）', () => {
  it('在把手外的顶部内容（标题栏）上往下拖也能收起', async () => {
    const { onDismiss, zone } = setup(
      <div data-testid="top-content">
        <h2>标题</h2>
      </div>,
    )
    const top = screen.getByTestId('top-content')

    // 事件从内部标题栏发出，冒泡到外层 .sheet-drag-zone
    drag(top, { clientY: 100, timeStamp: 1000 }, [{ clientY: 210, timeStamp: 1200 }], {
      clientY: 210,
      timeStamp: 1210,
    })

    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
    expect(zone.contains(top)).toBe(true)
  })

  it('滚动区不在拖动区内：在那儿拖动不会收起，事件也不挂到 zone', async () => {
    const { onDismiss, zone } = setup(<div data-testid="top-content">标题</div>)
    const scrollArea = document.createElement('div')
    scrollArea.className = 'sheet-scroll-area'
    document.body.append(scrollArea)
    // 明确放在 zone 之外，模拟 BottomSheet 里与 SheetHandle 平级的滚动区
    expect(zone.contains(scrollArea)).toBe(false)

    drag(scrollArea, { clientY: 100, timeStamp: 1000 }, [{ clientY: 210, timeStamp: 1200 }], {
      clientY: 210,
      timeStamp: 1210,
    })

    await act(async () => {})
    expect(onDismiss).not.toHaveBeenCalled()
    scrollArea.remove()
  })

  it('点标题栏空白处不收起（点按关闭只在把手按钮上）', async () => {
    const { onDismiss } = setup(<div data-testid="top-content">标题</div>)
    const top = screen.getByTestId('top-content')

    fireEvent.click(top)

    await act(async () => {})
    expect(onDismiss).not.toHaveBeenCalled()
  })
})

describe('内部可交互控件', () => {
  it('从内部按钮（如关闭按钮）按下拖动：不发起拖拽，按钮点按照常工作', async () => {
    const secondary = vi.fn()
    const { onDismiss, zone } = setup(
      <button type="button" data-testid="close-btn" onClick={secondary}>
        关闭
      </button>,
    )
    const btn = screen.getByTestId('close-btn')

    drag(btn, { clientY: 100, timeStamp: 1000 }, [{ clientY: 210, timeStamp: 1200 }], {
      clientY: 210,
      timeStamp: 1210,
    })
    await act(async () => {})
    expect(onDismiss).not.toHaveBeenCalled()

    fireEvent.click(btn)
    await act(async () => {})
    expect(secondary).toHaveBeenCalledTimes(1)
    expect(zone.contains(btn)).toBe(true)
  })
})
