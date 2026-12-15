'use client'

import { useEffect, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react'

import { VaulSheet } from '@/components/ui/vaul-sheet'
import { SheetHandle } from '@/components/ui/sheet-handle'
import { Dialog, FOCUSABLE_SELECTOR } from '@/components/ui/dialog'

/**
 * 二级窗口的两种外壳：宽屏是 Dialog，手机是全局底部托盘。
 *
 * 内容的排版不归这里——调用方给 `DialogHeader` 与 `.folio-dialog__body`，
 * 两套壳都能装，所以换壳不换版式。这里只做三件事：
 *   1. 按断点选外壳（断点与 `reading.css` 的 `(width < 40rem)` 同一根）；
 *   2. 托盘的模态契约：把手收起、焦点进入/循环/归还、跟随形态的滚动锁；
 *   3. 托盘的命中层（点外部关闭）与 portal 挂载。
 *
 * **滚动锁跟随桌面形态**：`floating` 本来就不锁（订阅是能继续滚页面的轻浮层），
 * 换成托盘也不锁；`modal` 会锁，托盘形态同样锁——同一个窗口不该因为换壳
 * 改变「页面还能不能滚」这件事。
 */
const NARROW_QUERY = '(width < 40rem)'

export interface ResponsiveDialogRenderContext {
  /** 关闭按钮要不要渲染：桌面要，手机托盘不挂（收起归把手） */
  showClose: boolean
}

export interface ResponsiveDialogProps {
  open: boolean
  /** 面板可访问名称来源：调用方渲染的标题 id */
  labelledBy: string
  onClose: () => void
  /**
   * 手机托盘里放进拖动区的顶部内容（`DialogHeader`）。桌面由 `children`
   * 提供同一份头部；托盘要把它挪进 `SheetHandle` 才能连标题一起拖。
   */
  sheetTopContent?: ReactNode
  /** 渲染内容：`showClose` 决定头部要不要带关闭按钮 */
  children: (context: ResponsiveDialogRenderContext) => ReactNode
  /** 桌面面板宽度档：sm 26rem / md 34rem / lg 46rem。默认 md */
  size?: 'sm' | 'md' | 'lg'
  /** 桌面形态：modal 居中模态（默认）／floating 居中浮层（无遮罩、不锁滚动） */
  variant?: 'modal' | 'floating'
  /** 桌面面板附加类（业务外观） */
  className?: string
  /** 手机托盘的附加类（业务外观） */
  sheetClassName?: string
  /** 手机托盘把手的无障碍名称（各家文案自己给） */
  sheetHandleLabel: string
  /** 关闭后把焦点还给谁 */
  returnFocusRef?: RefObject<HTMLElement | null>
}

export function ResponsiveDialog({
  open,
  labelledBy,
  onClose,
  sheetTopContent,
  children,
  size = 'md',
  variant = 'modal',
  className,
  sheetClassName,
  sheetHandleLabel,
  returnFocusRef,
}: ResponsiveDialogProps) {
  const narrow = useNarrowViewport()
  const trayPanelRef = useRef<HTMLDivElement>(null)
  const floating = variant === 'floating'
  const tray = open && narrow

  useEffect(() => {
    if (!tray) return

    const previous = document.activeElement
    // 和 Dialog 一样在挂载时取一次：关闭时 ref 指向的节点可能已经换过
    const preferred = returnFocusRef?.current ?? null
    const panel = trayPanelRef.current
    panel?.focus({ preventScroll: true })

    // 滚动锁跟随形态：floating 不锁，modal 锁（与 Dialog 同一套写法）
    const body = document.body
    const previousOverflow = body.style.overflow
    const previousPaddingRight = body.style.paddingRight
    if (!floating) {
      const scrollbar = window.innerWidth - document.documentElement.clientWidth
      body.style.overflow = 'hidden'
      if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !panel) return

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
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      body.style.overflow = previousOverflow
      body.style.paddingRight = previousPaddingRight
      // 触发元素可能已随导航卸载；`returnFocusRef` 优先，其次退回打开前的焦点
      const target = preferred ?? (previous instanceof HTMLElement ? previous : null)
      if (target?.isConnected) target.focus({ preventScroll: true })
    }
  }, [tray, floating, onClose, returnFocusRef])

  if (!open) return null

  if (tray && typeof document !== 'undefined') {
    return (
      <>
        {/* 命中层：接管「点外部关闭」。vaul 对非模态明确 preventDefault
            外部点击（它自己的 onPointerDownOutside 直接 return），floating
            形态的「点外面收起」必须靠这一层——与迁移前同一行为。 */}
        <div className="sheet-hit" onMouseDown={onClose} />
        <VaulSheet
          variant="dialog"
          open={open}
          onOpenChange={(next) => {
            if (!next) onClose()
          }}
          // floating 本来就不锁背景滚动；modal 会锁——与桌面形态同一套判断
          modal={!floating}
          className={sheetClassName}
          panelRef={trayPanelRef}
        >
          {/* 手势层统一仲裁（顶部区无条件可拖、内容区过滚动仲裁）；
              把手只留视觉与点按收起 */}
          <SheetHandle
            panelRef={trayPanelRef}
            onDismiss={onClose}
            label={sheetHandleLabel}
            gesture="external"
          >
            {sheetTopContent}
          </SheetHandle>
          {children({ showClose: false })}
        </VaulSheet>
      </>
    )
  }

  return (
    <Dialog
      labelledBy={labelledBy}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      size={size}
      variant={variant}
      className={className}
    >
      {children({ showClose: true })}
    </Dialog>
  )
}

/**
 * 手机断点。
 *
 * 转屏时形态跟随，所以订阅 `change` 而不是打开时测一次；
 * `getServerSnapshot` 固定为桌面形态——服务端不知道视口宽度，
 * 水合前后都按弹窗渲染才不会对不上。
 */
function useNarrowViewport() {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {}
      }
      const media = window.matchMedia(NARROW_QUERY)
      media.addEventListener('change', onStoreChange)
      return () => media.removeEventListener('change', onStoreChange)
    },
    // jsdom / 老浏览器没有 matchMedia：一律按桌面形态
    () =>
      typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_QUERY).matches : false,
    () => false,
  )
}
