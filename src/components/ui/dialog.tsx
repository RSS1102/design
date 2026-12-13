'use client'

import { cn } from '@/lib/utils/cn'
import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'

/**
 * 通用模态窗口原语
 *
 * 为什么新增而不是复用 `ImagePreview`：图片灯箱是**专用**实现（左右翻页、
 * 计数器、图片尺寸约束），把它抽成通用组件会同时改到已验收的图片交互。
 * 这里只复用它的**行为契约**——portal 挂载点、遮罩样式来源、Esc 关闭、
 * 焦点恢复、`body` 滚动锁 —— 而不是复制它的图片逻辑。
 *
 * 契约：
 *   - 打开后焦点进入面板（`tabIndex=-1`），Tab / Shift+Tab 在面板内循环；
 *   - Esc、关闭按钮、点击遮罩都能关闭，关闭后焦点回到触发元素；
 *   - 面板是 flex 列，头部固定、内容区自己滚（由使用方给内容区加滚动样式）。
 *
 * 两种形态：
 *   - modal（默认）：居中 + ink 遮罩 + 锁 body 滚动，`aria-modal=true`；
 *   - floating：居中浮层（Shiro 订阅那种），无遮罩、不锁滚动、非模态，
 *     但仍保留焦点进入/归还与点外部关闭。订阅弹窗用它，其余窗口保持 modal。
 *
 * 不做的：动画编排（交给 CSS 类）、`aria-hidden` 背景。
 */

/**
 * 焦点圈内可 Tab 到的元素。
 *
 * 导出是为了让「不是 Dialog、但同样是 role=dialog」的浮层复用同一份清单
 * （手机端订阅托盘就是这种：外壳是 BottomSheet，模态契约与 Dialog 一致）。
 */
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

export interface DialogProps {
  /** 面板的可访问名称来源：消费方渲染的标题 id */
  labelledBy: string
  describedBy?: string
  onClose: () => void
  children: ReactNode
  /** 面板宽度档：sm 26rem（订阅）/ md 34rem（表单）/ lg 46rem（长内容）。默认 md */
  size?: 'sm' | 'md' | 'lg'
  /** 面板附加类：只放该窗口特有的布局，外观由 controls.css 的结构件提供 */
  className?: string
  /** 点击遮罩是否关闭；默认 true */
  closeOnBackdrop?: boolean
  /** 形态：modal=居中模态带遮罩（默认）；floating=居中浮层，无遮罩不锁滚动 */
  variant?: 'modal' | 'floating'
  /**
   * 关闭后把焦点还给谁。
   * 不传就退回 `document.activeElement`——多数浏览器点按钮会聚焦它，
   * 但 Safari 不会（按钮不参与键盘焦点），所以触发按钮明确传 ref 更可靠。
   */
  returnFocusRef?: RefObject<HTMLElement | null>
}

export function Dialog({
  labelledBy,
  describedBy,
  onClose,
  children,
  size = 'md',
  className,
  closeOnBackdrop = true,
  variant = 'modal',
  returnFocusRef,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const restoreRef = useRef<HTMLElement | null>(null)
  const floating = variant === 'floating'

  useEffect(() => {
    const previous = document.activeElement
    restoreRef.current = previous instanceof HTMLElement ? previous : null
    // 在挂载时取一次：触发按钮在窗口打开期间不会消失，关闭时再读 ref 只是重复取值
    const preferred = returnFocusRef?.current ?? null

    // floating 浮层不锁滚动：页面照样可以滚，隐藏 body 溢出反而会让浮层跳动
    const body = document.body
    const previousOverflow = body.style.overflow
    const previousPaddingRight = body.style.paddingRight
    if (!floating) {
      // 滚动条消失会让内容横向跳一下：按实际占位补回来
      const scrollbar = window.innerWidth - document.documentElement.clientWidth
      body.style.overflow = 'hidden'
      if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`
    }

    panelRef.current?.focus({ preventScroll: true })

    return () => {
      body.style.overflow = previousOverflow
      body.style.paddingRight = previousPaddingRight
      // 触发元素可能已随导航卸载；`isConnected` 为 false 时不强行聚焦
      const target = preferred ?? restoreRef.current
      if (target?.isConnected) target.focus({ preventScroll: true })
    }
    // returnFocusRef 是稳定的 ref 对象，行为只在挂载/卸载两侧发生
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floating])

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const trapFocus = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return

    const panel = panelRef.current
    if (!panel) return

    const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    if (nodes.length === 0) {
      event.preventDefault()
      panel.focus()
      return
    }

    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    const active = document.activeElement

    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault()
      last.focus()
      return
    }

    if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }, [])

  // SSR 阶段没有 document：这个组件只在客户端交互后才挂载，但仍加一层保护
  if (typeof document === 'undefined') return null

  return createPortal(
    <div className={['folio-dialog', floating && 'folio-dialog--floating'].filter(Boolean).join(' ')}>
      <div
        className="folio-dialog__backdrop"
        onMouseDown={(event) => {
          if (!closeOnBackdrop) return
          if (event.target === event.currentTarget) onClose()
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal={floating ? undefined : true}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          tabIndex={-1}
          onKeyDown={trapFocus}
          className={['folio-dialog__panel', `folio-dialog__panel--${size}`, className]
            .filter(Boolean)
            .join(' ')}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** 关闭按钮：位置与焦点样式固定在原语里，避免每个窗口各写一套 */
export function DialogClose({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <button type="button" className="folio-dialog__close" aria-label={label} onClick={onClose}>
      <i className={cn('i-mingcute-close-line')} />
    </button>
  )
}
/**
 * 二级窗口的标准头部：标题 + 可选说明 + 关闭按钮。
 *
 * 所有窗口共用这一个头部，标题字号（--text-rowtitle）、说明字号（--text-caption）、
 * 内边距与分隔线都由 controls.css 统一。`titleId` / `introId` 由调用方生成并同时
 * 传给 `Dialog` 的 labelledBy / describedBy，保证可访问名称与可见标题是同一段文字。
 */
export function DialogHeader({
  titleId,
  title,
  intro,
  introId,
  closeLabel,
  onClose,
  showClose = true,
}: {
  titleId: string
  title: ReactNode
  intro?: ReactNode
  introId?: string
  closeLabel: string
  onClose: () => void
  /** 手机托盘形态不给关闭按钮：收起由把手负责，头部只留标题 */
  showClose?: boolean
}) {
  return (
    <header className="folio-dialog__head">
      <div className="min-w-0">
        <h2 id={titleId} className="folio-dialog__title">
          {title}
        </h2>
        {intro ? (
          <p id={introId} className="folio-dialog__intro">
            {intro}
          </p>
        ) : null}
      </div>
      {showClose ? <DialogClose label={closeLabel} onClose={onClose} /> : null}
    </header>
  )
}
