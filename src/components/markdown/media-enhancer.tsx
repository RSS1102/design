'use client'

/**
 * 图片增强器
 *
 * 正文来自服务端产出的 HTML 字符串（`dangerouslySetInnerHTML`），React 不拥有这些节点。
 * 这里沿用 Mermaid 补水的同一套做法：**服务端先产出可用的静态结构，客户端再增强**。
 *
 *   - 相册：给 `.md-gallery` 追加一个挂载点，用 portal 把 `<Gallery>` 挂进去；
 *     服务端产出的静态轨道原样保留，只靠 `data-enhanced` 在样式里隐藏，
 *     这样卸载后自动回到「一排可横向滚动的图片」，不需要手工回写 innerHTML
 *   - 普通图片：加可聚焦语义，点击 / 回车打开统一预览
 *   - 加载失败：打上 `md-image--broken`，样式里退化成占位块
 *
 * 作用范围限定在单个 Prose 容器内，定位逻辑见 `./content-scope`。
 */

import { useEffect, useRef, useState, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import type { GalleryImage, GalleryLayout, GalleryVariant } from '@/lib/content/gallery'
import { useLocale } from '@/lib/i18n/client'
import { t, tf } from '@/lib/i18n/dictionary'
import { locateProseScope } from './content-scope'
import { Gallery } from './gallery'
import { openPreview } from './image-preview'
import { applyPlaceholder } from './placeholder'

const GALLERY_SELECTOR = '.md-gallery[data-gallery-id]'
/** 容器属性：样式据此隐藏服务端静态轨道 */
const ENHANCED_FLAG = 'enhanced'
/** Prose 容器属性：表示已被某个增强器认领 */
const SCOPE_FLAG = 'mediaEnhanced'
const MOUNT_CLASS = 'md-gallery__mount'

interface GalleryHost {
  /** 服务端生成的相册 id，用作 portal 的稳定 key */
  id: string
  node: HTMLElement
  images: GalleryImage[]
  variant: GalleryVariant
  layout: GalleryLayout
}

interface MountedGallery {
  container: HTMLElement
  mount: HTMLElement
}

function readGalleryImages(node: HTMLElement): GalleryImage[] {
  const images: GalleryImage[] = []

  for (const img of Array.from(node.querySelectorAll<HTMLImageElement>('.md-gallery__item img'))) {
    const src = img.getAttribute('src')
    if (!src) continue

    const title = img.getAttribute('title')
    const image: GalleryImage = { src, alt: img.getAttribute('alt') ?? '' }
    if (title) image.title = title
    // 尺寸也一起回读：增强后的 <img> 是**新建**的节点，不继承服务端属性。
    // 不回读就会丢掉「下载前占位」的能力，470 张图的相册一次性抖一次高度。
    const width = Number(img.getAttribute('width'))
    const height = Number(img.getAttribute('height'))
    if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
      image.width = width
      image.height = height
    }
    images.push(image)
    // 占位解码给静态轨道上的图（增强后会隐藏，但无 JS / 卸载时还要靠它）
    applyPlaceholder(img)
  }

  return images
}

/** 从事件目标回溯到「可预览的普通图片」；相册与链接内的图片不参与 */
function resolvePlainImage(target: EventTarget | null): { src: string; alt: string } | null {
  if (!(target instanceof Element)) return null

  const img = target.closest('img')
  if (!(img instanceof HTMLImageElement)) return null
  if (!img.classList.contains('md-image')) return null
  if (!img.closest('.prose')) return null
  if (img.closest('.md-gallery') || img.closest('a')) return null

  const src = img.getAttribute('src')
  if (!src) return null
  return { src, alt: img.getAttribute('alt') ?? '' }
}

function markBroken(img: HTMLImageElement, locale: string): void {
  if (!img.classList.contains('md-image')) return
  if (img.classList.contains('md-image--broken')) return
  img.classList.add('md-image--broken')

  // 失败兜底：图片旁补一个「查看原图」链接（Shiro 错误条同款思路）——
  // 图床挂了也至少能拿到原图，且不破坏布局（占位框已由 CSS 撑好）
  const src = img.getAttribute('src')
  if (!src || img.nextElementSibling?.classList.contains('md-image__fallback')) return

  const link = document.createElement('a')
  link.className = 'md-image__fallback'
  link.href = src
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.textContent = locale === 'zh' ? '查看原图' : 'View original'
  img.insertAdjacentElement('afterend', link)
}

export function MediaEnhancer(): ReactElement {
  const locale = useLocale()
  const markerRef = useRef<HTMLSpanElement>(null)
  const [hosts, setHosts] = useState<GalleryHost[]>([])

  useEffect(() => {
    const scope = locateProseScope(markerRef.current, SCOPE_FLAG)
    if (!scope) return
    scope.dataset[SCOPE_FLAG] = 'true'

    const found: GalleryHost[] = []
    const mounted: MountedGallery[] = []
    for (const node of Array.from(scope.querySelectorAll<HTMLElement>(GALLERY_SELECTOR))) {
      if (node.dataset[ENHANCED_FLAG] === 'true') continue

      const images = readGalleryImages(node)
      if (images.length === 0) continue

      // 挂载点放在静态轨道前面：查询 `.md-gallery__link` 时先命中增强后的结构
      const mount = document.createElement('div')
      mount.className = MOUNT_CLASS
      node.dataset[ENHANCED_FLAG] = 'true'
      node.prepend(mount)
      mounted.push({ container: node, mount })

      found.push({
        id: node.dataset.galleryId ?? `gallery-${mounted.length}`,
        node: mount,
        images,
        variant: node.classList.contains('md-gallery--carousel') ? 'carousel' : 'gallery',
        layout: node.dataset['layout'] === 'grid' ? 'grid' : 'track',
      })
    }

    // 一个实例只接管一个正文容器，因此整体覆盖而不是追加：
    // StrictMode 下 effect 会「挂载 → 清理 → 再挂载」，追加会留下指向已摘除节点的 portal
    setHosts(found)

    // 普通图片：可聚焦 + 预览语义；SSR 阶段就 404 的图片直接标记
    for (const img of Array.from(scope.querySelectorAll<HTMLImageElement>('.prose img'))) {
      if (img.classList.contains('md-image')) continue
      if (img.closest('.md-gallery') || img.closest('a')) continue

      // 先解占位再打 pending：解出的模糊图垫在底下，图片下载完成由 applyPlaceholder
      // 自己清掉 background-image；没有 hash 时服务端写的主色兜底仍在。
      applyPlaceholder(img)
      img.classList.add('md-image')
      img.tabIndex = 0
      img.setAttribute('role', 'button')
      img.setAttribute(
        'aria-label',
        img.alt ? tf(locale, 'media.previewAlt', { alt: img.alt }) : t(locale, 'media.preview'),
      )

      if (img.complete && img.naturalWidth === 0) {
        markBroken(img, locale)
      } else if (!img.complete && img.naturalWidth === 0 && img.loading !== 'lazy') {
        // 加载淡入：只对「非懒加载且尚未就绪」的图打 pending——
        // 懒加载图在视口外永远不触发 load，打 pending 会让它永远透明
        // （实测翻车现场）；已就绪的图（complete 或 naturalWidth > 0）
        // 不打类直接显示，避免「已显示 → 突然透明 → 再淡入」的反向闪烁。
        img.classList.add('md-image--pending')
        img.addEventListener(
          'load',
          () => {
            img.classList.remove('md-image--pending')
            img.classList.add('md-image--loaded')
          },
          { once: true },
        )
      }
    }

    const handleClick = (event: MouseEvent): void => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

      const image = resolvePlainImage(event.target)
      if (!image) return

      event.preventDefault()
      openPreview([image], 0)
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' && event.key !== ' ') return

      const image = resolvePlainImage(event.target)
      if (!image) return

      event.preventDefault()
      openPreview([image], 0)
    }

    const handleError = (event: Event): void => {
      if (event.target instanceof HTMLImageElement) markBroken(event.target, locale)
    }

    document.addEventListener('click', handleClick)
    document.addEventListener('keydown', handleKeyDown)
    // img 的 error 事件不冒泡，用捕获阶段统一接住
    document.addEventListener('error', handleError, true)

    return () => {
      document.removeEventListener('click', handleClick)
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('error', handleError, true)

      // 拆掉挂载点、摘掉标记：静态轨道随之恢复可见（服务端结构从未被改写）
      for (const { container, mount } of mounted) {
        mount.remove()
        delete container.dataset[ENHANCED_FLAG]
      }
      delete scope.dataset[SCOPE_FLAG]
      setHosts([])
    }
  }, [locale])

  return (
    <>
      {/* 只用来定位本实例的正文容器，不进布局、不进可访问性树 */}
      <span ref={markerRef} hidden />
      {hosts.map((host) =>
        createPortal(<Gallery images={host.images} variant={host.variant} layout={host.layout} />, host.node, host.id),
      )}
    </>
  )
}
