'use client'

import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'

/**
 * 底部托盘的拖动关闭区。
 *
 * 手势宿主是「托盘顶部的非滚动区」（`.sheet-drag-zone`），内部保留一个把手
 * 按钮负责点按关闭；`children` 插槽放这块区域里的其它顶部内容（标题栏）。
 * 这样标题栏空白处也能拖，但列表滚动区不在手势区内，照常滚。
 *
 * 收起有两条路，任一成立即收：
 *   1. 距离：拖过 96px。太短会在想滚列表时误关，太长又像拔不出来。
 *   2. 速度：没拖够 96px，但甩得够快（> 0.5 px/ms）且位移过了 24px。
 *      只认距离的话，快速一甩滑不到 96px 就弹回，手感很钝。
 *
 * 速度只看最近 100ms，且松手前手指已经停住超过 80ms 就归零——
 * 否则「慢慢拖到底、停一下再松手」会被算成高速，凭空多关一次。
 *
 * 拖拽用内联 `!important` 的 transform：入场是 CSS 关键帧且 `fill: both`，
 * 关键帧的填充值会盖过普通内联样式。松手前撤回内联值、再把剩下的位移交给
 * `element.animate` 放完——撤回与动画在同一次任务里，中间不会闪出归位空帧。
 */
const DISMISS_THRESHOLD = 96
/** 甩出速度阈值：px/ms，向下为正（0.5 ≈ 500 px/s，明显有意的轻甩） */
const FLING_VELOCITY = 0.5
/** 速度判定的最小位移：点击时指针抖动几像素也会被算成高速，要求至少 24px */
const FLING_MIN_DISTANCE = 24
/** 速度采样窗口：只看最近 100ms，不看整段拖拽 */
const VELOCITY_WINDOW_MS = 100
/** 松手前手指停住超过这个时长，速度按 0 算 */
const STALL_MS = 80
const SPRING_BACK_MS = 220
const EXIT_MS = 180
/** 甩出去的收起更快：手指已经给了速度，再按 180ms 收会慢半拍 */
const FLING_EXIT_MS = 120

interface DragSample {
  t: number
  y: number
}

interface DragState {
  startY: number
  dy: number
  samples: DragSample[]
  lastMoveT: number
}

/**
 * 松手时的速度（px/ms，向下为正）。
 *
 * 只取最近 `VELOCITY_WINDOW_MS` 内的首尾两个采样点，窗口里凑不出两点就算 0。
 * 采样点只来自 move（down 那一下算起点）：松手事件自己的位置不参与——
 * 手指停住时它和最后一个 move 重合，混进来会把窗口拉短、把速度稀释成 0。
 */
function measureVelocity(drag: DragState, upT: number): number {
  if (upT - drag.lastMoveT > STALL_MS) return 0

  const samples = drag.samples
  const last = samples[samples.length - 1]
  if (!last) return 0

  const first = samples.find((sample) => last.t - sample.t <= VELOCITY_WINDOW_MS)
  if (!first || first === last) return 0

  const dt = last.t - first.t
  if (dt <= 0) return 0

  return (last.y - first.y) / dt
}

export interface SheetHandleProps {
  /** 托盘面板节点：拖拽位移直接写它的 transform */
  panelRef: RefObject<HTMLDivElement | null>
  /** 收起：拖过阈值、甩得够快，或点一下把手 */
  onDismiss: () => void
  /** 无障碍名称（各家语言自己给） */
  label: string
  /** 收起动画进行中：重新入场时清掉上一次拖拽留下的内联位移与标记 */
  closing?: boolean
  /**
   * 手势交给外部底座（Vaul）时用：这里只渲染视觉把手与顶部内容的插槽，
   * **不挂任何指针手势**——拖拽与滚动仲裁由 vaul 统一处理，避免两套
   * pointer 监听互相抢。点按把手仍然收起（vaul 不管「点一下」）。
   */
  gesture?: 'native' | 'external'
  /**
   * 拖动区内的顶部非滚动内容（标题栏）。放在把手之后、滚动区之前；
   * 这块区域的空白处也能拖，但里面的按钮（如关闭按钮）点按不会借拖动误关。
   */
  children?: ReactNode
}

export function SheetHandle({
  panelRef,
  onDismiss,
  label,
  closing = false,
  gesture = 'native',
  children,
}: SheetHandleProps) {
  const dragRef = useRef<DragState | null>(null)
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

  // 事件宿主是外层 div（拖动区），内部标题/空白的点按事件会冒泡到这里。
  const onHandleDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      // 内部的可交互控件（关闭按钮、链接、输入框）不发起拖拽：
      // 否则 setPointerCapture 会把它们的 click 抢走，或拖动误关。
      // 唯一例外是把手按钮自己——它既是点按关闭目标，也是拖拽起点。
      const target = event.target as HTMLElement
      const interactive = target.closest('button, a, input, select, textarea')
      if (interactive && !interactive.classList.contains('sheet-handle')) return
      const panel = panelRef.current
      if (!panel) return
      exitAnimRef.current?.cancel()
      exitAnimRef.current = null
      delete panel.dataset.dragDismissed
      draggedRef.current = false
      dragRef.current = {
        startY: event.clientY,
        dy: 0,
        samples: [{ t: event.timeStamp, y: event.clientY }],
        lastMoveT: event.timeStamp,
      }
      event.currentTarget.setPointerCapture(event.pointerId)
      panel.style.setProperty('transform', 'translate3d(0, 0, 0)', 'important')
    },
    [panelRef],
  )

  const onHandleMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const panel = panelRef.current
      const drag = dragRef.current
      if (!panel || !drag) return
      const dy = Math.max(0, event.clientY - drag.startY)
      if (dy > 8) draggedRef.current = true
      drag.dy = dy

      const t = event.timeStamp
      drag.lastMoveT = t
      drag.samples.push({ t, y: event.clientY })
      // 只留窗口内的点：拖得再久，速度也只反映最后这一小段
      while (drag.samples.length > 2 && t - drag.samples[0].t > VELOCITY_WINDOW_MS) {
        drag.samples.shift()
      }

      panel.style.setProperty('transform', `translate3d(0, ${dy}px, 0)`, 'important')
    },
    [panelRef],
  )

  const onHandleUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const panel = panelRef.current
      const drag = dragRef.current
      dragRef.current = null
      if (!panel || !drag) return
      const { dy } = drag
      panel.style.removeProperty('transform')
      if (dy <= 0) return

      const isFling =
        measureVelocity(drag, event.timeStamp) > FLING_VELOCITY && dy > FLING_MIN_DISTANCE

      if (dy > DISMISS_THRESHOLD || isFling) {
        panel.dataset.dragDismissed = 'true'
        const exit = panel.animate(
          [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 100%, 0)' }],
          {
            duration: isFling ? FLING_EXIT_MS : EXIT_MS,
            easing: 'ease-out',
            fill: 'forwards',
          },
        )
        exitAnimRef.current = exit
        void exit.finished.then(dismiss, dismiss)
        return
      }

      panel.animate(
        [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
        { duration: SPRING_BACK_MS, easing: 'ease-out' },
      )
    },
    [dismiss, panelRef],
  )

  const onHandleClick = useCallback(() => {
    // 拖过再松手会补发一次 click：那不是「点把手」，别借它关托盘
    if (draggedRef.current) {
      draggedRef.current = false
      return
    }
    dismiss()
  }, [dismiss])

  // 手势归外部底座（VaulSheet 的手势层）：只留视觉把手与点按收起。
  // `data-sheet-drag-zone` 是手势层识别的拖动区标记。
  // 把手拖过阈值再松手时，浏览器会补发一次 click——那不是「点把手」，
  // 借它会双重关闭。手势层在拖动开始时把面板标成 `data-sheet-dragged`，
  // 松手后撤掉；click 落在拖动过的面板上不执行。
  if (gesture === 'external') {
    return (
      <div className="sheet-drag-zone" data-sheet-drag-zone="">
        <button
          type="button"
          aria-label={label}
          className="sheet-handle"
          onClick={(event) => {
            const panel = (event.currentTarget as HTMLElement).closest<HTMLElement>('.bottom-sheet')
            if (panel?.dataset.sheetDragged) {
              delete panel.dataset.sheetDragged
              return
            }
            dismiss()
          }}
        >
          <span aria-hidden="true" className="sheet-handle__grip" />
        </button>
        {children}
      </div>
    )
  }

  return (
    <div
      className="sheet-drag-zone"
      onPointerDown={onHandleDown}
      onPointerMove={onHandleMove}
      onPointerUp={onHandleUp}
      onPointerCancel={onHandleUp}
    >
      <button type="button" aria-label={label} className="sheet-handle" onClick={onHandleClick}>
        <span aria-hidden="true" className="sheet-handle__grip" />
      </button>
      {children}
    </div>
  )
}
