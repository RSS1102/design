import type { Metadata } from 'next'
// KaTeX 已在服务端产出公式 HTML，这里只需要官方排版样式（字体、间距、分数线）。
// 必须排在 globals.css 之前，让 prose.css 的局部覆盖仍然生效。
import 'katex/dist/katex.min.css'
import './globals.css'
// 自托管中文 Web Font：本文件只声明 @font-face，字体栈（--font-sans/--font-sans）定义在 tokens.css 的 @theme 里。
// 保留在 globals.css 之后，与其他样式层保持一致的加载顺序。
import '@/design-system/styles/fonts.css'
// 自托管代码等宽字体（JetBrains Mono）：只声明 @font-face，字体栈（--font-code）定义在 tokens.css 的 @theme 里。
// 手工维护、不参与 fonts.css 的生成流程，原因见该文件头注释。
import '@/design-system/styles/code-fonts.css'
import { SiteHeader } from '@/components/layout/site-header'
import { readingSizeScript } from '@/lib/reading/size'
import { SiteFooter } from '@/components/layout/site-footer'
import { CustomCssLinks } from '@/components/layout/custom-css-links'
import { SocialIconStylesheets } from '@/components/layout/social-icon-stylesheets'
import { AmbientLayer } from '@/components/decoration/ambient-layer'
import { BackgroundDecoration } from '@/components/decoration/background-decoration'
import { ImageViewer } from '@/components/markdown/image-preview'
import { RealtimeRuntime } from '@/components/realtime/realtime-runtime'
import { DevtoolNotice } from '@/components/ui/devtool-notice'
import { SonnerToaster } from '@/components/ui/sonner-toaster'
import { SystemNotificationBridge } from '@/components/ui/system-notification-bridge'
import { ConnectionNoticeBridge } from '@/components/ui/connection-notice-bridge'
import { getThemeConfig } from '@/core/config/theme'
import { describeError } from '@/lib/api'
import { LocaleProvider } from '@/lib/i18n/client'
import { toOgLocale } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { resolveRealtimeConfig } from '@/lib/realtime/config'
import { loadSiteContext, siteBaseUrl, siteDescription, siteTitle } from '@/lib/site'

/**
 * 主题的每个页面都依赖后端实时内容，因此不做构建期静态预渲染：
 *   - 构建不需要数据库/后端可用；
 *   - fetch 层仍按 revalidate/tags 做数据缓存与按需失效。
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const [{ identity }, locale, theme] = await Promise.all([
    loadSiteContext(),
    getLocale(),
    getThemeConfig(),
  ])
  const title = siteTitle(identity)
  const description = siteDescription(identity)
  const base = siteBaseUrl(identity)
  /*
   * favicon 优先级：theme snippet 的 `site.favicon` > 后端 seo.icon > 不设置。
   * 不设置时 Next 会自动用 `src/app/icon.svg`（见该文件的 file convention）。
   * 两者都来自远端配置，可能带查询串，因此先收窄为非空字符串再输出——
   * 空串（线上 seo.icon 实测就是 ""）不能进 metadata，否则浏览器拿到空 href。
   */
  const icon = theme.site.favicon || identity?.icon || undefined

  return {
    ...(base ? { metadataBase: base } : {}),
    title: { default: title, template: `%s · ${title}` },
    description,
    keywords: identity?.keywords.length ? identity.keywords : undefined,
    applicationName: title,
    icons: icon ? { icon } : undefined,
    openGraph: {
      type: 'website',
      title,
      description,
      siteName: title,
      // `zh_CN` / `zh_TW` / `en_US`：OG 用下划线，不能直接复用 `<html lang>`
      locale: toOgLocale(locale),
    },
    twitter: { card: 'summary' },
    alternates: { types: { 'application/rss+xml': '/feed' } },
    robots: { index: true, follow: true },
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [{ identity, error }, locale, theme] = await Promise.all([
    loadSiteContext(),
    getLocale(),
    getThemeConfig(),
  ])
  // 实时连接的 origin 只在服务端解析：浏览器只拿到 origin，拿不到任何后端配置
  const realtime = resolveRealtimeConfig(locale)

  return (
    // `data-scroll-behavior="smooth"`：告诉 Next「全站的平滑滚动是我有意加的」
    // （globals.css 里 `html { scroll-behavior: smooth }`）。加上它，Next 在路由
    // 过渡时会临时把平滑关掉，新页面一次性落到目标位置；不加则过渡滚动是动画的，
    // 途中一帧帧派发 scroll，导航形态跟着翻（hidden → floating → top），看起来
    // 就是「跳转后导航还悬浮着」。缺了它 Next 会在控制台警告。
    <html lang={locale} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        {/*
          防闪：首帧之前决定 data-theme，避免先画浅色再翻黑。
          三态语义与 ThemeToggle 完全一致：
            - 键为 `dark`  → 深色
            - 键为 `light` → 浅色
            - 键不存在     → 跟随系统（`system` 不落盘，删除键即恢复跟随）
          这段必须早于任何渲染，且只做「算一次、写一个属性」，不派发事件。
        */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var s=localStorage.getItem('folio-theme');var d=s==='dark'||(s!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){}})()",
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: readingSizeScript }} />
        {/*
          语言上下文：客户端组件用它取当前语言，服务端组件仍直接 `t(locale, key)`。
          `children` 是作为 slot 传进来的，包一层 Client Component 不会让整棵树
          变成客户端渲染。
        */}
        <LocaleProvider locale={locale}>
          <a
            href="#main"
            className="text-small fixed top-3 left-4 z-[var(--z-overlay)] -translate-y-24 rounded-[var(--radius-sm)] border border-[var(--edge)] bg-[var(--surface-raised)] px-3 py-2 transition-transform duration-[var(--duration-fast)] focus:translate-y-0"
          >
            {t(locale, 'state.skipToContent')}
          </a>

          {/* 材质装饰层（颗粒 / 环境光）已移除：现代阅读方向下噪点会让页面偏复古 */}

          {/* 拥有者自定义样式表：`custom.css` 是一组外部 URL，由组件渲染成
              <link rel="stylesheet">。顺序、去重、上限都在 theme 模块里处理，
              这里只做「有就输出、没有就不输出」。 */}
          <CustomCssLinks custom={theme.custom} />

          {/* 图标字体：只有存在 css 类型社交图标时才输出，避免多余请求 */}
          <SocialIconStylesheets social={theme.social} />

          <div className="site-shell flex min-h-dvh flex-col">
            {/*
              页面装饰（`theme.decoration`）：两个平级、独立启用的层，都默认关闭。
                - background：静态插画，z-index -2，纯 CSS，无客户端 JS
                - ambient：动态粒子，z-index -1，Canvas + rAF
              作为 shell 的前两个子元素、负 z-index，画在「body 纸色背景之上、
              正文与交互层之下」（.site-shell 自身是层叠上下文，见本文件下方通知层注释）。
            */}
            {theme.decoration.background.enabled ? (
              <BackgroundDecoration {...theme.decoration.background} />
            ) : null}
            {theme.decoration.ambient.enabled && theme.decoration.ambient.effect ? (
              <AmbientLayer effect={theme.decoration.ambient.effect} />
            ) : null}

            <SiteHeader identity={identity} />

            {identity ? null : (
              <div role="status" className="border-b border-[var(--edge)] bg-[var(--surface-sunk)]">
                <div className="mx-auto max-w-[var(--container-wide)] px-5 py-3 sm:px-8">
                  <p className="text-meta font-mono break-all text-[var(--text-secondary)]">
                    {tf(locale, 'state.backendMissing', { error: describeError(error) })}
                  </p>
                </div>
              </div>
            )}

            <main id="main" className="flex-1">
              {children}
            </main>

            <SiteFooter identity={identity} />

            {/*
              通知必须挂在 **`.site-shell` 内部**，不能放在它外面。

              原因：`.site-shell` 有 `z-index: 1` + `position: relative`，
              自己形成了一个层叠上下文。页面里的模态（搜索面板 50、订阅对话框 90）
              都在它内部，那些 z-index 只表示「上下文内部的排名」，对外整体只是 1。
              如果通知挂在 shell 外面（比如 z=40），比较对象就变成 shell 整体的 1，
              于是通知会盖住**所有**模态——包括对话框，这正是要避免的。

              放进同一个上下文后，比较就回到同一把尺子上：
                通知 40  <  搜索面板 50  <  图片预览 80  <  对话框 90
              模态一打开，通知自然退到遮罩之下（仍在 DOM 里，关掉后继续可见）。
              fixed 定位不参与 flex 布局，塞进 `.site-shell` 不会影响页面结构。

              连接状态只有这一个视觉出口：Sonner 通知。曾经右下角还挂着一颗
              状态胶囊与通知同屏重复，已删除；状态变化的唯一通路是
              ConnectionNoticeBridge → notificationStore → SonnerToaster。
            */}
            <SonnerToaster locale={locale} />
          </div>

          {/* 全局唯一的图片预览宿主：正文里的普通图片 / 相册 / 轮播共用 */}
          <ImageViewer />

          {/* 全站唯一的实时连接宿主：不渲染可见内容，只维护连接与事件总线 */}
          <RealtimeRuntime origin={realtime.origin} lang={realtime.lang} />

          {/* 页面切到后台时把新通知镜像到系统通知；未开启或未授权时什么都不做 */}
          <SystemNotificationBridge />

          {/* 连接断开 / 恢复的重要事件走一次 Sonner 通知；这是连接状态的唯一视觉出口 */}
          <ConnectionNoticeBridge locale={locale} />

          {/* 仅在 Theme Snippet 显式开启时挂载；默认不输出任何客户端 JS */}
          {theme.bandevtool.enabled ? <DevtoolNotice /> : null}
        </LocaleProvider>
      </body>
    </html>
  )
}
