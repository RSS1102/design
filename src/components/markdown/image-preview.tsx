'use client'

/**
 * 图片预览（Lightbox）
 *
 * 普通图片与相册/轮播共用同一个预览：调用方只负责把「图片集合 + 起始索引」交给
 * `openPreview()`，界面由 `ImageViewer` 渲染。集合可以只有一张（普通图片），
 * 此时左右切换按钮不出现。
 *
 * 为什么用模块级 store 而不是把状态挂在某个组件里：
 * 正文是服务端产出的 HTML 字符串，相册增强与普通图片点击发生在不同的客户端组件中，
 * 而预览浮层全局只应出现一个。store 让「谁打开」与「在哪渲染」解耦，
 * `ImageViewer` 由 root layout 挂载一次，多个正文实例也不会叠出多个浮层。
 */

import { cn } from '@/lib/utils/cn'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react'
import { createPortal } from 'react-dom'
import type { GalleryImage } from '@/lib/content/gallery'
import { useLocale } from '@/lib/i18n/client'
import { t, tf } from '@/lib/i18n/dictionary'

export interface PreviewState {
  images: readonly GalleryImage[]
  index: number
}

let current: PreviewState | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function wrapIndex(index: number, total: number): number {
  if (total <= 0) return 0
  return ((index % total) + total) % total
}

/** 打开预览；空集合直接忽略 */
export function openPreview(images: readonly GalleryImage[], index = 0): void {
  if (images.length === 0) return
  current = { images, index: wrapIndex(index, images.length) }
  emit()
}

export function closePreview(): void {
  if (!current) return
  current = null
  emit()
}

/** 左右切换（循环）；只有一张时不动 */
export function stepPreview(delta: number): void {
  if (!current) return
  const total = current.images.length
  if (total < 2) return
  current = { images: current.images, index: wrapIndex(current.index + delta, total) }
  emit()
}

/** 供测试与调试读取当前状态 */
export function getPreviewState(): PreviewState | null {
  return current
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePreviewState(): PreviewState | null {
  return useSyncExternalStore(subscribe, getPreviewState, () => null)
}

interface ImagePreviewProps {
  images: readonly GalleryImage[]
  index: number
  onClose: () => void
  onStep: (delta: number) => void
}

/** 双击/缩放按钮都在这几个档位间循环；上限 3x、下限 1x */
const ZOOM_STEPS = [1, 2, 3] as const

/** 横滑切图阈值（px）；快速滑动时按速度放宽 */
const SWIPE_DISTANCE = 60
const SWIPE_VELOCITY = 0.4

interface Pan {
  x: number
  y: number
}

interface DragState {
  pointerId: number
  startX: number
  startY: number
  startTime: number
  startPan: Pan
  scaleAtStart: number
}

/**
 * 把 pan 限制在放大后「多出来的像素」范围内。
 * 为什么用图片显示尺寸而不是视口：平移边界取决于图相对舞台多出多少，
 * 用 displaySize * scale 与容器尺寸之差计算，任何长宽比都不会被拖飞。
 */
function clampPan(pan: Pan, scale: number, element: HTMLElement, container: HTMLElement): Pan {
  if (scale <= 1) return { x: 0, y: 0 }
  const maxX = Math.max(0, (element.clientWidth * scale - container.clientWidth) / 2)
  const maxY = Math.max(0, (element.clientHeight * scale - container.clientHeight) / 2)
  return {
    x: Math.min(maxX, Math.max(-maxX, pan.x)),
    y: Math.min(maxY, Math.max(-maxY, pan.y)),
  }
}

/**
 * 预览浮层本体：只受 props 驱动，卸载即清理监听、滚动锁与焦点。
 */
export function ImagePreview({ images, index, onClose, onStep }: ImagePreviewProps): ReactElement {
  const locale = useLocale()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const total = images.length
  const image = images[index]

  // 缩放/平移是「单张图片的视图状态」，不属于模块级 store。
  // 把 index 一起放进 state 快照：切图时在渲染阶段同步重置（React 官方推荐的
  // 「根据 prop 变化调整 state」模式），任何切图路径都不会漏，
  // 并且组件不重挂载、焦点圈定与锁滚 effect 不会被打断。
  const [view, setView] = useState({ index, scale: 1, pan: { x: 0, y: 0 } as Pan })
  const [dragging, setDragging] = useState(false)
  if (view.index !== index) {
    setView({ index, scale: 1, pan: { x: 0, y: 0 } })
    // 切图时若有未结束的拖动，丢弃它，避免旧图片的 pan 被写回新图片。
    if (dragging) setDragging(false)
  }
  const { scale, pan } = view
  // 拖动是高频事件：用 ref 记录中间值，避免每个 pointermove 都触发 render。
  const dragRef = useRef<DragState | null>(null)
  const scaleRef = useRef(view.scale)
  const panRef = useRef(view.pan)

  // 事件处理器只读 ref，不读 state（避免闭包过期）；渲染后把 ref 与最新视图对齐。
  useEffect(() => {
    scaleRef.current = view.scale
    panRef.current = view.pan
  }, [view.scale, view.pan])

  // 切图时丢弃未结束的拖动：旧 handler 捕获的是上一张图的 scale/pan。
  useEffect(() => {
    dragRef.current = null
  }, [index])

  /** 应用新缩放档位；缩回 1x 时位移必须归零，否则图片小了还偏在一边 */
  const applyZoom = useCallback((next: number) => {
    const element = imageRef.current
    const container = stageRef.current
    const nextPan =
      next === 1
        ? { x: 0, y: 0 }
        : element && container
          ? clampPan(panRef.current, next, element, container)
          : panRef.current
    scaleRef.current = next
    panRef.current = nextPan
    setView((prev) => ({ index: prev.index, scale: next, pan: nextPan }))
  }, [])

  const cycleZoom = useCallback(() => {
    const currentStep = ZOOM_STEPS.indexOf(scaleRef.current as (typeof ZOOM_STEPS)[number])
    const next = ZOOM_STEPS[(currentStep + 1) % ZOOM_STEPS.length] as number
    applyZoom(next)
  }, [applyZoom])

  // 退出动画：onClose 不直接卸载，先播 140ms 的缩小淡出再真正关闭——
  // 直接消失会让预览显得「啪」地没了，收尾动画让状态变化可感知。
  // reduced-motion 下 CSS 已把动画归零，animationend 立即触发，等效直接关闭。
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)

  const handleClose = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true

    // reduced-motion（或动画被禁用的环境）：没有收尾动画可播，直接关——
    // 不能依赖 animationend，它在动画不跑时永远不触发。
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) {
      onClose()
      return
    }

    setClosing(true)
  }, [onClose])

  const handleAnimationEnd = useCallback(
    (event: React.AnimationEvent<HTMLDivElement>) => {
      // 只在退出动画时响应：进入动画（md-preview-zoom-in）结束时也会触发
      // animationend，如果不挡掉，预览刚打开就被自己的进入动画关掉。
      // 同时只认 dialog 自己的动画（遮罩的 out 动画在父层，别抢）。
      if (!closingRef.current) return
      if (event.target !== event.currentTarget) return
      onClose()
    },
    [onClose],
  )

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const body = document.body
    const previousOverflow = body.style.overflow
    const previousPaddingRight = body.style.paddingRight

    // 打开时锁滚动并补偿滚动条宽度，关闭时原样恢复
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    body.style.overflow = 'hidden'
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`
    closeRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        handleClose()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        onStep(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        onStep(1)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      body.style.overflow = previousOverflow
      body.style.paddingRight = previousPaddingRight
      previousFocus?.focus()
    }
  }, [handleClose, onStep])

  // 焦点留在浮层内：只有几个按钮，Tab / Shift+Tab 在首尾之间循环
  const handleTab = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Tab') return
    const focusables = dialogRef.current?.querySelectorAll<HTMLElement>('button')
    if (!focusables || focusables.length === 0) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    // 只接管主键；多指手势（捏合缩放）不抢，交给浏览器/系统。
    if (event.button !== 0 || dragRef.current || !event.isPrimary) return
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: event.timeStamp,
      startPan: panRef.current,
      scaleAtStart: scaleRef.current,
    }
  }, [])

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== event.pointerId) return

      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY

      // 方向未定时不 preventDefault：纵向手势交还浏览器，保证手机上还能滚动页面。
      if (Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null
        setDragging(false)
        return
      }

      if (drag.scaleAtStart === 1) {
        // 未放大：拖动只用于「待判定切图」，不移动图片。
        return
      }

      // 放大：拖动平移图片；指针滑出图片仍能跟手。
      event.preventDefault()
      if (!dragging) setDragging(true)
      if (event.currentTarget.hasPointerCapture?.(event.pointerId) === false) {
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      const element = imageRef.current
      const container = stageRef.current
      if (!element || !container) return
      const next = clampPan(
        { x: drag.startPan.x + dx, y: drag.startPan.y + dy },
        drag.scaleAtStart,
        element,
        container,
      )
      panRef.current = next
      setView((prev) => ({ ...prev, pan: next }))
    },
    [dragging],
  )

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== event.pointerId) return
      dragRef.current = null
      setDragging(false)

      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }

      // 放大状态下松手只结束平移，绝不切图：这是「拖图」与「切图」隔离的关键。
      if (drag.scaleAtStart > 1 || total < 2) return

      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY
      if (Math.abs(dy) > Math.abs(dx)) return

      const elapsed = event.timeStamp - drag.startTime
      const velocity = elapsed > 0 ? Math.abs(dx) / elapsed : 0
      // 速度判定也要有最小位移：点击时指针抖动几像素会被算成高速滑动，
      // 要求至少 24px 才能触发，避免「点一下图片就跳到下一张」。
      const isFastSwipe = velocity >= SWIPE_VELOCITY && Math.abs(dx) >= 24
      if (Math.abs(dx) >= SWIPE_DISTANCE || isFastSwipe) {
        onStep(dx < 0 ? 1 : -1)
      }
    },
    [onStep, total],
  )

  const handlePointerCancel = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null
      setDragging(false)
    }
  }, [])

  const zoomLabel = scale === 1 ? t(locale, 'image.zoomIn') : `${scale}x`

  return (
    <div
      className={cn('md-preview', closing && 'md-preview--closing')}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose()
      }}
    >
      <div
        ref={dialogRef}
        className="md-preview__dialog"
        role="dialog"
        aria-modal="true"
        aria-label={
          image?.alt
            ? tf(locale, 'image.previewAlt', { alt: image.alt })
            : t(locale, 'image.preview')
        }
        onKeyDown={handleTab}
        onAnimationEnd={handleAnimationEnd}
      >
        <div className="md-preview__toolbar">
          <button
            type="button"
            className="md-preview__zoom"
            aria-label={t(locale, 'image.zoomToggle')}
            onClick={cycleZoom}
          >
            <i
              className={cn(
                'size-5',
                scale === 1 ? 'i-mingcute-zoom-in-line' : 'i-mingcute-zoom-out-line',
              )}
            />
            <span className="md-preview__zoom-level">{zoomLabel}</span>
          </button>
          <button
            ref={closeRef}
            type="button"
            className="md-preview__close"
            aria-label={t(locale, 'image.close')}
            onClick={handleClose}
          >
            <i className={cn('size-5', 'i-mingcute-close-line')} />
          </button>
        </div>

        {total > 1 ? (
          <>
            <button
              type="button"
              className="md-preview__nav md-preview__nav--prev"
              aria-label={t(locale, 'gallery.previous')}
              onClick={() => onStep(-1)}
            >
              <i className={cn('size-5', 'rotate-180', 'i-mingcute-right-line')} />
            </button>
            <button
              type="button"
              className="md-preview__nav md-preview__nav--next"
              aria-label={t(locale, 'gallery.next')}
              onClick={() => onStep(1)}
            >
              <i className={cn('size-5', 'i-mingcute-right-line')} />
            </button>
          </>
        ) : null}

        {image ? (
          <figure
            ref={stageRef}
            className="md-preview__stage"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
          >
            <img
              ref={imageRef}
              className={cn(
                'md-preview__image',
                scale > 1 && 'md-preview__image--zoomed',
                dragging && 'md-preview__image--dragging',
              )}
              src={image.src}
              alt={image.alt}
              decoding="async"
              draggable={false}
              onDoubleClick={(event) => {
                event.preventDefault()
                cycleZoom()
              }}
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
              }}
            />
            {image.alt ? (
              <figcaption className="md-preview__caption">{image.alt}</figcaption>
            ) : null}
          </figure>
        ) : null}

        {total > 1 ? (
          <p className="md-preview__counter">
            {index + 1} / {total}
          </p>
        ) : null}
      </div>
    </div>
  )
}

/** 全局唯一的预览宿主：挂在 root layout，任何一个正文实例都可驱动它 */
export function ImageViewer(): ReactElement | null {
  const preview = usePreviewState()

  if (!preview || typeof document === 'undefined') return null

  return createPortal(
    <ImagePreview
      images={preview.images}
      index={preview.index}
      onClose={closePreview}
      onStep={stepPreview}
    />,
    document.body,
  )
}
