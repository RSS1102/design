import type { ThemeBackground } from '@/core/config/theme'

/**
 * BackgroundDecoration —— 静态背景插画层
 *
 * 与 ambient 粒子层是两件事，只在配置命名空间上同属 `decoration`：
 *   - 这里是**静态图片**：纯 CSS，无客户端 JS、无 rAF、不受 reduced-motion 影响。
 *   - 粒子在 `ambient-layer.tsx`：Canvas + rAF。
 *
 * 层级：`.site-shell` 的第一个子元素，`z-index: -2`，垫在 ambient canvas（-1）
 * 之下、正文与交互层之下——春节红纸会飘在插画上面，而不是被插画盖住。
 *
 * 图片要求：**必须是透明底 PNG / WebP**。这里不使用 `mix-blend-mode: multiply`
 * 去迁就白底图：`.site-shell` 自成层叠上下文，混合只会发生在该上下文内部，
 * 叠不到 body 的纸色上；而且白底 JPEG 的压缩色差在低透明度下会浮出一块淡矩形。
 *
 * 默认关闭：`enabled: false` 或 `image: null` 时不输出任何 DOM，零请求。
 * 样式（锚点、尺寸、打印与窄屏隐藏）在 `background-decoration.css`。
 */
export function BackgroundDecoration({ image, opacity }: ThemeBackground) {
  if (!image) return null

  return (
    <div
      aria-hidden="true"
      className="background-decoration z-[-2]"
      // URL 已在 parser 里校验（仅 https、长度上限），这里只做 CSS 字符串转义
      style={{
        backgroundImage: `url("${escapeCssUrl(image)}")`,
        opacity,
      }}
    />
  )
}

/** 转义 CSS url() 里会提前结束字符串的字符，避免配置值破坏样式声明 */
function escapeCssUrl(url: string): string {
  return url.replace(/["\\]/g, '\\$&')
}
