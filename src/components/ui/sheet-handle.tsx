'use client'

import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'

/**
 * 底部托盘的把手。
 *
 * 托盘的收起手势只有一份：往下拖、直接点一下，都收起。
 * 它不是装饰——手机上托盘通常不带关闭按钮，把手就是那个唯一的手势区，
 * 所以样式（`.sheet-handle`）和手势都放在这里，各家托盘只给文案与目标。
 *
 * 拖拽用内联 `!important` 的 transform：入场是 CSS 关键帧且 `fill: both`，
 * 关键帧的填充值会盖过普通内联样式。松手前撤回内联值、再把剩下的位移交给
 * `element.animate` 放完——撤回与动画在同一次任务里，中间不会闪出归位空帧。
 *
 * 阈值 96px：太短会在想滚列表时误关，太长又像拔不出来。
 */
const DISMISS_THRESHOLD = 96
const SPRING_BACK_MS = 220
const EXIT_MS = 180

export interface SheetHandleProps {
  /** 托盘面板节点：拖拽位移直接写它的 transform */
  panelRef: RefObject<HTMLDivElement | null>
  /** 收起：拖过阈值，或点一下 */
  onDismiss: () => void
  /** 无障碍名称（各家语言自己给） */
  label: string
  /** 收起动画进行中：重新入场时清掉上一次拖拽留下的内联位移与标记 */
  closing?: boolean
}

export function SheetHandle({ panelRef, onDismiss, label, closing = false }: SheetHandleProps) {
  const dragRef = useRef<{ startY: number; dy: number } | null>(null)
  const draggedRef = useRef(false)
  const dismissedRef = useRef(false)
  const exitAnimRef = useRef<Animation | null>(null)

  // 托盘重新打开时，清理上一次拖拽关闭留下的状态与动画
  useEffect(() => {
    if (closing) return
    dismissedRef.current = false
    exitAnimRef.current?.cancel()
    exitAnimRef.current = null
    const panel = panelRef.current
    if (panel) {
      delete panel.dataset.dragDismissed
      panel.style.removeProperty('transform')
    }
  }, [closing, panelRef])

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    onDismiss()
  }, [onDismiss])

  const onHandleDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const panel = panelRef.current
      if (!panel) return
      exitAnimRef.current?.cancel()
      exitAnimRef.current = null
      delete panel.dataset.dragDismissed
      draggedRef.current = false
      dragRef.current = { startY: event.clientY, dy: 0 }
      event.currentTarget.setPointerCapture(event.pointerId)
      panel.style.setProperty('transform', 'translate3d(0, 0, 0)', 'important')
    },
    [panelRef],
  )

  const onHandleMove = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const panel = panelRef.current
      const drag = dragRef.current
      if (!panel || !drag) return
      const dy = Math.max(0, event.clientY - drag.startY)
      if (dy > 8) draggedRef.current = true
      drag.dy = dy
      panel.style.setProperty('transform', `translate3d(0, ${dy}px, 0)`, 'important')
    },
    [panelRef],
  )

  const onHandleUp = useCallback(() => {
    const panel = panelRef.current
    const drag = dragRef.current
    dragRef.current = null
    if (!panel || !drag) return
    const { dy } = drag
    panel.style.removeProperty('transform')
    if (dy <= 0) return

    if (dy > DISMISS_THRESHOLD) {
      panel.dataset.dragDismissed = 'true'
      const exit = panel.animate(
        [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 100%, 0)' }],
        { duration: EXIT_MS, easing: 'ease-out', fill: 'forwards' },
      )
      exitAnimRef.current = exit
      void exit.finished.then(dismiss, dismiss)
      return
    }

    panel.animate(
      [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
      { duration: SPRING_BACK_MS, easing: 'ease-out' },
    )
  }, [dismiss, panelRef])

  const onHandleClick = useCallback(() => {
    // 拖过再松手会补发一次 click：那不是「点把手」，别借它关托盘
    if (draggedRef.current) {
      draggedRef.current = false
      return
    }
    dismiss()
  }, [dismiss])

  return (
    <button
      type="button"
      aria-label={label}
      className="sheet-handle"
      onClick={onHandleClick}
      onPointerDown={onHandleDown}
      onPointerMove={onHandleMove}
      onPointerUp={onHandleUp}
      onPointerCancel={onHandleUp}
    >
      <span aria-hidden="true" className="sheet-handle__grip" />
    </button>
  )
}
