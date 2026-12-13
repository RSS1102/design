'use client'

/**
 * 正文图占位解码：把服务端写在 `<img>` 上的 hash 还原成一张极小的模糊图，
 * 作为 background-image 垫在图片下载完成之前。
 *
 * 为什么要客户端做：hash → 像素要过 canvas（blurhash.decode / thumbHashToRGBA
 * 给出的是原始 RGBA），服务端没有 canvas；而且首屏 SSR 只带 data 属性，
 * 解码放在 enhancer 挂载时正好和「加载淡入」同一条生命周期。
 *
 * 两代 hash 都要认：线上 core 发 blurhash（`blur_hash`，base83），
 * 仓库里的 core 已迁到 thumbhash（`thumbhash`，base64，见迁移 0015）。
 * 优先 thumbhash（更小更准），没有再退 blurhash。
 *
 * 解码失败 / 环境无 canvas（jsdom 测试、老浏览器）时静默跳过——
 * 服务端写下的 `background-color: 主色` 仍然在，占位不会开天窗。
 */

import { decode as decodeBlurHash } from 'blurhash'
import { thumbHashToDataURL } from 'thumbhash'

const BLURHASH_COMPONENTS = 4
/** 模糊图的渲染尺寸：够铺满占位框即可，解码成本随像素数线性增长 */
const SAMPLE_SIZE = 24

function pixelsToDataUrl(width: number, height: number, rgba: Uint8ClampedArray): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null
  const image = context.createImageData(width, height)
  image.data.set(rgba)
  context.putImageData(image, 0, 0)
  return canvas.toDataURL('image/png')
}

/** 从 data 属性解出模糊 data URL；失败返回 null */
export function decodePlaceholder(img: HTMLImageElement): string | null {
  const thumb = img.getAttribute('data-thumbhash')
  if (thumb) {
    try {
      // core 存的是 base64（Buffer.from(u8).toString('base64')），
      // 而 thumbHashToDataURL 吃的是原始字节，先解回来
      const binary = atob(thumb)
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
      return thumbHashToDataURL(bytes)
    } catch {
      // hash 非法（截断、版本不符、非 base64）→ 退到 blurhash / 主色兜底
    }
  }

  const blur = img.getAttribute('data-blurhash')
  if (blur) {
    try {
      const rgba = decodeBlurHash(blur, BLURHASH_COMPONENTS, BLURHASH_COMPONENTS)
      const url = pixelsToDataUrl(SAMPLE_SIZE, SAMPLE_SIZE, rgba)
      if (url) return url
    } catch {
      // 同上
    }
  }

  return null
}

/**
 * 给一张图挂占位：解出模糊图写进 background-image，图片真正加载后清掉。
 * 图已经在缓存里（complete）时直接跳过，避免「已显示 → 闪一下模糊 → 再清晰」的反向闪烁。
 */
export function applyPlaceholder(img: HTMLImageElement): void {
  if (img.complete && img.naturalWidth > 0) return
  if (img.dataset['placeholderApplied'] === 'true') return
  img.dataset['placeholderApplied'] = 'true'

  const url = decodePlaceholder(img)
  if (!url) return

  img.style.backgroundImage = `url(${url})`
  img.style.backgroundSize = 'cover'
  img.style.backgroundPosition = 'center'

  const clear = (): void => {
    img.style.backgroundImage = ''
    img.style.backgroundSize = ''
    img.style.backgroundPosition = ''
  }
  img.addEventListener('load', clear, { once: true })
  // error 时也要清：图床挂了会显示 broken 占位框，留着模糊底反而脏
  img.addEventListener('error', clear, { once: true })
}
