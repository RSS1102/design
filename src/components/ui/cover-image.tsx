'use client'

import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

interface CoverImageProps {
  src: string
  alt: string
  width?: number | null
  height?: number | null
  className?: string
  /** 首屏大图使用 eager，其余一律 lazy */
  priority?: boolean
  /** 访客可控的头像地址需要掐掉 referer */
  referrerPolicy?: 'no-referrer' | 'no-referrer-when-downgrade' | 'origin' | 'same-origin'
  /**
   * 加载失败时替换成的节点。
   *
   * 不传就保持原样（浏览器破图）——迁移是逐个调用点做的，不去猜调用方的语义。
   * 传了就要按图片的语义来选：身份型图片给首字（站名/昵称），装饰型给材质
   * （纸色块），不要所有场景共用一个灰块。
   *
   * 兜底节点自己负责填满容器（`size-full`）；外层容器沿用 `className`，
   * 所以宽高比、圆角、描边在加载失败前后不变，不会塌一块。
   */
  fallback?: ReactNode
}

/**
 * 封面图
 *
 * 不使用 next/image：用户的对象存储域名不可预知，主题无法替部署者维护
 * remotePatterns。这里用原生 <img>，保留原始比例与尺寸提示，避免布局跳动。
 *
 * 宽度由调用方决定（封面传 aspect-* + w-full，头像传 size-*）：这里不写
 * w-full，否则 class 冲突只能靠样式表顺序裁决，头像会被撑成整行宽。
 *
 * 失败状态记的是「失败的那个 src」而不是布尔值：换图时 src 一变，
 * 判断自动作废，不需要 effect 去重置——也就不会出现「换了新地址还显示旧兜底」。
 */
export function CoverImage({
  src,
  alt,
  width,
  height,
  className,
  priority,
  referrerPolicy,
  fallback,
}: CoverImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (fallback != null && failedSrc === src) {
    return (
      <span
        className={cn('flex items-center justify-center bg-[var(--surface-sunk)]', className)}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        {fallback}
      </span>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      width={width ?? undefined}
      height={height ?? undefined}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy={referrerPolicy}
      onError={fallback != null ? () => setFailedSrc(src) : undefined}
      className={cn('block bg-[var(--surface-sunk)] object-cover', className)}
    />
  )
}
