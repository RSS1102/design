'use client'

/**
 * 相册 / 轮播（同一个组件，两种交互形态）
 *
 * 相册与轮播共用一套图片数据结构、一套横向轨道、一套预览入口；
 * 轮播默认铺满一屏一张；两者都提供 MingCute 上一张 / 下一张按钮。
 * 因此不另建「第二套解析系统」，也不建 Carousel 组件。
 *
 * 服务端已经产出可用的静态轨道（无 JS 也能横向滚动、点开原图），
 * `MediaEnhancer` 挂载时把它替换成这个组件，以换取索引同步、按钮、键盘与预览。
 */

import { cn } from '@/lib/utils/cn'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import { useLocale } from '@/lib/i18n/client'
import { t, tf } from '@/lib/i18n/dictionary'
import type { GalleryImage, GalleryLayout, GalleryVariant } from '@/lib/content/gallery'
import { openPreview } from './image-preview'

const DEFAULT_AUTOPLAY_DELAY = 5000

/** 只给悬停/预览用的最小状态：当前索引由滚动位置反推，不额外维护一份 */
export function nearestImageIndex(track: HTMLElement): number {
  const items = Array.from(track.children) as HTMLElement[]
  if (items.length === 0) return 0

  const center = track.scrollLeft + track.clientWidth / 2
  let nearest = 0
  let distance = Number.POSITIVE_INFINITY

  items.forEach((item, index) => {
    const itemCenter = item.offsetLeft + item.offsetWidth / 2
    const next = Math.abs(itemCenter - center)
    if (next < distance) {
      distance = next
      nearest = index
    }
  })

  return nearest
}

interface GalleryProps {
  images: readonly GalleryImage[]
  variant?: GalleryVariant
  layout?: GalleryLayout
  /** 可选能力，默认关闭；一旦用户滚动 / 点击 / 按键就永久停止 */
  autoplay?: boolean
  autoplayDelay?: number
}

export function Gallery({
  images,
  variant = 'gallery',
  layout = 'track',
  autoplay = false,
  autoplayDelay = DEFAULT_AUTOPLAY_DELAY,
}: GalleryProps): ReactElement {
  const locale = useLocale()
  const trackRef = useRef<HTMLUListElement>(null)
  const indexRef = useRef(0)
  const frameRef = useRef<number | null>(null)
  const autoplayRef = useRef(autoplay)
  const [index, setIndex] = useState(0)
  const [failed, setFailed] = useState<ReadonlySet<number>>(() => new Set())

  const total = images.length
  const isCarousel = variant === 'carousel'
  const isGrid = layout === 'grid'

  const activate = useCallback((next: number) => {
    indexRef.current = next
    setIndex(next)
  }, [])

  const scrollToIndex = useCallback((next: number, behavior: ScrollBehavior = 'smooth') => {
    const track = trackRef.current
    if (!track) return
    const item = track.children.item(next) as HTMLElement | null
    if (!item) return

    // 居中滚动：当前项落在轨道正中，两侧留出相邻图作为提示
    const left = item.offsetLeft - (track.clientWidth - item.offsetWidth) / 2
    if (typeof track.scrollTo === 'function') {
      track.scrollTo({ left, behavior })
    } else {
      track.scrollLeft = left
    }
  }, [])

  const goTo = useCallback(
    (next: number, behavior: ScrollBehavior = 'smooth') => {
      if (total === 0) return
      const clamped = Math.min(Math.max(next, 0), total - 1)
      activate(clamped)
      scrollToIndex(clamped, behavior)
    },
    [activate, scrollToIndex, total],
  )

  const step = useCallback(
    (delta: number) => {
      if (total < 2) return
      // 不循环：到头就停（与箭头的首尾隐藏一致——视觉边界诚实，
      // 键盘 ←/→ 与箭头同一行为；自动播放的反向逻辑单独处理）
      const next = Math.min(Math.max(indexRef.current + delta, 0), total - 1)
      activate(next)
      scrollToIndex(next)
    },
    [activate, scrollToIndex, total],
  )

  // 滚动即更新索引：用 rAF 合并同一帧内的多次 scroll 事件
  const handleScroll = useCallback(() => {
    if (frameRef.current !== null) return
    const track = trackRef.current
    if (!track) return

    const schedule =
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame.bind(window)
        : (callback: FrameRequestCallback) => window.setTimeout(() => callback(0), 16)

    frameRef.current = schedule(() => {
      frameRef.current = null
      const nearest = nearestImageIndex(track)
      if (nearest !== indexRef.current) activate(nearest)
    })
  }, [activate])

  // 卸载：丢掉还没执行的帧回调
  useEffect(
    () => () => {
      if (frameRef.current === null) return
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(frameRef.current)
      } else {
        window.clearTimeout(frameRef.current)
      }
      frameRef.current = null
    },
    [],
  )

  useEffect(() => {
    autoplayRef.current = autoplay
    if (!autoplay || total < 2) return
    if (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }

    const timer = window.setInterval(() => {
      if (!autoplayRef.current) return
      // 到头停住（step 不循环）：自动播放走到最后一张就停，不绕回——
      // 与箭头/键盘的边界行为一致。autoplay 默认关闭，这里只是兜底。
      if (indexRef.current >= total - 1) {
        autoplayRef.current = false
        window.clearInterval(timer)
        return
      }
      step(1)
    }, autoplayDelay)

    return () => window.clearInterval(timer)
  }, [autoplay, autoplayDelay, step, total])

  const stopAutoplay = useCallback(() => {
    autoplayRef.current = false
  }, [])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    stopAutoplay()
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      step(-1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      step(1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      goTo(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      goTo(total - 1)
    }
  }

  return (
    <div
      className="md-gallery__root"
      data-layout={layout}
      role="group"
      aria-roledescription={isGrid ? 'gallery' : isCarousel ? 'carousel' : 'gallery'}
      aria-label={tf(locale, isCarousel ? 'gallery.carousel' : 'gallery.album', {})}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={stopAutoplay}
      onWheel={stopAutoplay}
    >
      <div className="md-gallery__stage">
        <ul ref={trackRef} className="md-gallery__track" onScroll={handleScroll}>
          {images.map((image, position) => (
            <li className="md-gallery__item" key={`${image.src}#${position}`}>
              {failed.has(position) ? (
                <span className="md-gallery__broken">
                  <span>{image.alt || t(locale, 'gallery.broken')}</span>
                  {/* 失败兜底：保留原图链接（Shiro 的错误条同款思路）——
                      图床挂了也至少能拿到原图，布局不塌陷 */}
                  <a
                    className="md-gallery__broken-link"
                    href={image.src}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t(locale, 'gallery.viewOriginal')}
                  </a>
                </span>
              ) : (
                <a
                  className="md-gallery__link"
                  href={image.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => {
                    event.preventDefault()
                    stopAutoplay()
                    openPreview(images, position)
                  }}
                >
                  <img
                    src={image.src}
                    alt={image.alt}
                    title={image.title}
                    /* 宽高来自服务端静态轨道上的同名属性（media-enhancer 回读）。
                       带上它们，浏览器在下载前就能算出 aspect-ratio 并占位。 */
                    width={image.width}
                    height={image.height}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    /* 相册图全部是 loading="lazy"：视口外永远不触发 load，
                       打 --pending 会让它永远透明（实测翻车）。未就绪时由
                       .md-gallery__link 的 surface 底色兜底占位，图加载完
                       自然显现，不做 opacity 淡入——避免任何闪烁。 */
                    className="md-gallery__img"
                    onError={() =>
                      setFailed((previous) => {
                        const next = new Set(previous)
                        next.add(position)
                        return next
                      })
                    }
                  />
                </a>
              )}
            </li>
          ))}
        </ul>

        {total > 1 && !isGrid ? (
          <>
            {/* 首尾张隐藏对应方向的箭头（Shiro 同款）：没有上一张时不画左箭头，
                避免「点了没反应」的 dead control；step 是循环的，但视觉边界
                应该诚实——到头了就告诉用户到头了。 */}
            {index > 0 ? (
              <button
                type="button"
                className="md-gallery__nav md-gallery__nav--prev"
                aria-label={t(locale, 'gallery.previous')}
                onClick={() => {
                  stopAutoplay()
                  step(-1)
                }}
              >
                <i className={cn('size-5', 'rotate-180', 'i-mingcute-right-line')} />
              </button>
            ) : null}
            {index < total - 1 ? (
              <button
                type="button"
                className="md-gallery__nav md-gallery__nav--next"
                aria-label={t(locale, 'gallery.next')}
                onClick={() => {
                  stopAutoplay()
                  step(1)
                }}
              >
                <i className={cn('size-5', 'i-mingcute-right-line')} />
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      {!isGrid ? (
        <p className="md-gallery__counter">
          {total === 0 ? 0 : index + 1} / {total}
        </p>
      ) : null}

      {total > 1 && !isGrid ? (
        <div className="md-gallery__dots">
          {images.map((image, position) => (
            <button
              type="button"
              key={`${image.src}#dot-${position}`}
              className="md-gallery__dot"
              aria-label={tf(locale, 'gallery.position', { count: position + 1 })}
              aria-current={position === index ? 'true' : undefined}
              onClick={() => {
                stopAutoplay()
                goTo(position)
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
