'use client'

import { cn } from '@/lib/utils/cn'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  getQuickNav,
  hasLanding,
  HOME_NAV,
  isNavItemActive,
  type NavBranchItem,
  type NavEntry,
} from '@/core/navigation'
import type { MessageKey } from '@/lib/i18n/dictionary'
import { useTocItems } from '@/lib/reading/use-toc'
import { OPEN_SEARCH_EVENT } from '@/lib/search-events'
import { CoverImage } from '@/components/ui/cover-image'
import { ICON } from '@/components/ui/icons'
import { TocList } from '@/components/ui/toc-list'
import { SheetHandle } from '@/components/ui/sheet-handle'
import { VaulSheet } from '@/components/ui/vaul-sheet'
import { SearchPanel } from './search-panel'
import { SiteNavMenu } from './site-nav-menu'
import { ToolbarButton, ToolbarGroup } from './toolbar-button'
import { useHeaderScroll } from './use-header-scroll'

/** 收起动画时长：与 globals.css 的 `--nav-exit-duration` 必须一致 */
const EXIT_MS = 200

const MENU_ID = 'site-nav-menu'

/** 服务端没有 layout 阶段；用 useEffect 占位，客户端才真的在绘制前同步 */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

interface SiteHeaderClientProps {
  /**
   * 导航树（`core/navigation` 的 `buildNav()` 结果）。
   *
   * 顶栏与菜单消费的都是这一棵树：顶栏取 `getQuickNav()` 的投影，
   * 菜单按 `section` 分成两段。上一版的 `quickNav` / `menuNav` / `moreNav` /
   * `groups` 四个 props 是同一份 `ALL_NAV` 的四次重新描述，已合并。
   */
  nav: NavEntry[]
  siteName: string
  avatarUrl: string | null
  messages: Record<MessageKey, string>
  /** 是否有搜索模块；关闭时不渲染搜索按钮 */
  searchEnabled: boolean
}

/**
 * 悬浮导航（桌面双态 / 手机单态）
 *
 * 形态：**一套 DOM，三种状态**，由 `<header data-mode>` 切换——
 *   - `top`：页面顶部，通栏透明的 Editorial Bar，与页面容器同宽对齐；
 *   - `hidden`：向下滚动，整块滑出视口，把阅读空间还给正文；
 *   - `floating`：离开顶部后向上滚动，收紧成居中悬浮的玻璃 Dock。
 *
 * 为什么不做两棵 DOM：两套导航轮流出现意味着重复的 HTML ID、两份菜单
 * 开关状态、两条 Tab 顺序，以及「哪一份才是真的」这个永远要解释的问题。
 * 这里导航数据、菜单状态、键盘顺序都只有一份，状态机只在
 * `use-header-scroll.ts` 里判断；CSS 只描述「每种形态长什么样」。
 *
 * 断点仍是项目已有的 md = 48rem：
 *   - ≥48rem：贴顶，三态生效；
 *   - <48rem：贴底悬浮（让出 `env(safe-area-inset-bottom)`），**不随滚动隐藏**
 *     —— 手机上它是唯一的导航，滑走就等于没有导航。三态的视觉规则全部写在
 *     桌面断点里，因此手机不需要 JS 判断视口，也不会被这套逻辑碰到。
 *
 * 信息架构：桌面顶栏是完整的横向导航——首页 / 文章 / 日记 / 探索 / 友链 / 更多，
 * 文章、日记、探索、更多悬停即展开下级；「页面」的目录挂在首页下拉上。
 * 桌面**不提供菜单托盘**（`.nav-actions` 在 ≥48rem 收起），所有入口都在顶栏。
 * 手机只留文章与日记（头像承担首页）+ 菜单键，其余走抽屉；抽屉里还会挂上
 * 当前阅读页的「本文目录」。两端消费的是同一棵树。
 *
 * 为什么状态用「在哪个路由上打开的」而不是布尔值：路由一变 `open` 自然
 * 变 false，不需要在 effect 里 setState 同步，也不会在浏览器后退回到
 * 原路由时把菜单重新弹开。
 */
export function SiteHeaderClient({
  nav,
  siteName,
  avatarUrl,
  messages,
  searchEnabled,
}: SiteHeaderClientProps) {
  const pathname = usePathname()
  const tocItems = useTocItems()
  // 顶栏直接可见的高频入口：同一棵树上的投影，不另存一份清单
  const quickNav = getQuickNav(nav)
  // 「更多」容器的 branch：手机托盘与桌面悬停下拉读同一份
  const moreBranch = quickNav.find((item) => !hasLanding(item))?.branch
  const [searchOpen, setSearchOpen] = useState(false)
  const [openAt, setOpenAt] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)
  /**
   * 路由切换后把桌面悬停下拉「按住」：面板先不渲染，直到指针重新落到入口上
   * 或焦点回到导航里。
   *
   * 下拉的展开条件写在 CSS 里（`.nav-flyout:hover` / `:focus-within`），状态机
   * 管不到它：header 跨路由存活，点下拉里的链接跳走之后，面板会原封不动挂在
   * 新页面上、盖住头图。`:hover` 无法从 JS 侧撤销，只能先不渲染面板。
   */
  const [flyoutDismissed, setFlyoutDismissed] = useState(false)

  /**
   * 手机「更多」托盘：顶栏的「更多」是容器（无落地页），桌面靠悬停下拉、
   * 手机靠这个托盘展示同一份 branch。点入口开托盘，点外部/Esc/拖拽收起。
   */
  const [moreOpen, setMoreOpen] = useState(false)

  /**
   * 路由一变，立刻作废「在哪个路由上打开的」。
   *
   * 这是「随输入变化调整 state」而不是同步外部系统，所以在渲染期直接改状态，
   * 不用 effect（effect 里 setState 会多一次提交，还会让菜单在新页面上闪一下）。
   * 只隐藏不清理的话，浏览器后退回到原路由会把菜单重新弹开。
   */
  const [routeOfState, setRouteOfState] = useState(pathname)
  if (routeOfState !== pathname) {
    setRouteOfState(pathname)
    setOpenAt(null)
    setClosing(false)
    setMoreOpen(false)
  }

  const open = openAt === pathname
  const mounted = open || closing

  /**
   * 下拉悬停的冻结标志。
   *
   * 指针停在「文章 / 日记」的下拉上时，导航不该因为一次滚轮就滑走——
   * 菜单是卡片的子节点，卡片走了菜单也就没了。用 ref 而不是 state：
   * 指针每进出一次下拉就 setState，会把整棵导航（含菜单子树）重渲染一遍。
   *
   * 冻结期间滚过的距离要补算：`holdFrom` 记下进入下拉时的位置，指针离开时
   * 若页面已经挪动过，就按新位置重新落定（否则那条通栏透明的 Editorial Bar
   * 会一直停在正文上方）。
   */
  const flyoutHold = useRef(false)
  const holdFrom = useRef<number | null>(null)

  const rootRef = useRef<HTMLDivElement>(null)
  /** 导航托盘 Portal 锚点：header 最前的空节点，面板挂进它里面 */
  const navPortalRef = useRef<HTMLSpanElement>(null)
  const mountedRef = useRef(false)

  /**
   * 路由切换：把悬停 / 焦点态一起归零（抽屉开关由上面的 `openAt` 负责）。
   *
   * 三件事：
   *   1. `flyoutDismissed`：面板的显隐写在 CSS 里（`:hover` / `:focus-within`），
   *      JS 撤销不掉，只能让面板节点暂时不存在。指针重新落到入口上时再渲染。
   *      必须在 effect 里复位而不是渲染期——渲染期的 setState 会被 React 丢弃
   *      （同一次渲染里再渲染回来，状态就丢了）。
   *   2. 焦点还落在导航里就 blur 掉——`:focus-within` 是面板常开的主因：
   *      点击下拉里的链接后 SPA 跳转，header 不卸载，那个链接就一直持有焦点。
   *   3. 清掉 `flyoutHold`：冻结标志会让 `useHeaderScroll` 的路由落定写不进去
   *      （`commit` 在冻结期间直接丢弃），新页面上滚动就再也换不了形态。
   *
   * 必须声明在 `useHeaderScroll()` **之前**：layout effect 按 hook 顺序执行，
   * 冻结标志要先解开，路由落定才生效。
   */
  useIsomorphicLayoutEffect(() => {
    // 首次挂载不是路由切换：面板必须正常渲染，等用户自己悬停
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    flyoutHold.current = false
    holdFrom.current = null
    // 悬停下拉是纯 CSS 展开的，路由一变就把它按住（面板先不渲染）
    setFlyoutDismissed(true)
    const active = document.activeElement
    if (active instanceof HTMLElement && rootRef.current?.contains(active)) active.blur()
  }, [pathname])

  // 搜索面板或菜单打开时锁定导航；下拉悬停同样冻结（两者都不允许滑走）
  const { mode, resync } = useHeaderScroll(searchOpen || open, flyoutHold)

  const cardRef = useRef<HTMLDivElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const exitTimer = useRef<number | null>(null)

  const clearExitTimer = useCallback(() => {
    if (exitTimer.current !== null) {
      window.clearTimeout(exitTimer.current)
      exitTimer.current = null
    }
  }, [])

  useEffect(() => () => clearExitTimer(), [clearExitTimer])

  const closeMenu = useCallback(
    (restoreFocus: boolean) => {
      clearExitTimer()
      setOpenAt(null)
      // 关闭动画：面板在 DOM 里多留一帧时长做反向收起；减弱动效时直接卸载
      if (prefersReducedMotion()) {
        setClosing(false)
      } else {
        setClosing(true)
        exitTimer.current = window.setTimeout(() => {
          exitTimer.current = null
          setClosing(false)
        }, EXIT_MS)
      }
      if (restoreFocus) triggerRef.current?.focus()
    },
    [clearExitTimer],
  )

  const openMenu = useCallback(
    (focusFirst: boolean) => {
      clearExitTimer()
      setClosing(false)
      setOpenAt(pathname)
      if (focusFirst) {
        // 等面板挂载后再取焦点，否则查询到的是上一帧的空节点
        window.requestAnimationFrame(() => {
          const first = panelRef.current?.querySelector<HTMLElement>('a, button, summary')
          first?.focus()
        })
      }
    },
    [clearExitTimer, pathname],
  )

  // 点击菜单外部收起；Escape 收起并把焦点还给触发按钮
  useEffect(() => {
    if (!mounted) return

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeMenu(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        closeMenu(true)
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [mounted, closeMenu])

  // ⌘K / Ctrl+K 打开搜索，Esc 关闭；不拦截输入框里的普通输入
  useEffect(() => {
    if (!searchEnabled) return

    const onKeyDown = (event: KeyboardEvent) => {
      const isK = event.key.toLowerCase() === 'k'
      if (isK && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setSearchOpen((value) => !value)
        return
      }
      // Escape 只在面板由本组件打开时处理；面板内部也有自己的处理
      if (event.key === 'Escape') setSearchOpen(false)
    }

    const openSearch = () => setSearchOpen(true)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener(OPEN_SEARCH_EVENT, openSearch)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener(OPEN_SEARCH_EVENT, openSearch)
    }
  }, [searchEnabled])

  /** 解除下拉冻结：冻结期间页面挪动过就按新位置落定，别让旧形态留在屏幕上 */
  const releaseFlyoutHold = useCallback(() => {
    if (!flyoutHold.current) return
    flyoutHold.current = false
    if (holdFrom.current !== null && Math.abs(window.scrollY - holdFrom.current) > 1) resync()
    holdFrom.current = null
  }, [resync])

  const closeSearch = useCallback(() => setSearchOpen(false), [])

  /**
   * Spotlight：鼠标在卡片内移动时把指针位置写进两个 CSS 变量。
   *
   * 刻意**不进 React 状态**：pointermove 每秒几十次，setState 会让整棵导航
   * 反复重渲染（还带上菜单子树）。这里只在 rAF 里改自身 style，
   * 由 CSS 的 radial-gradient 消费，React 完全不参与。
   * 只在「有精确指针 + 未要求减弱动效」时挂监听：触屏与键盘用户不会残留光斑。
   *
   * 右下工具胶囊用的是同一个 hook、同一套变量：两处是同一块玻璃的两种尺寸，
   * 光斑逻辑没有第二份实现。
   */
  useSpotlight(cardRef)
  useSpotlight(dockRef)

  return (
    <>
      <header ref={rootRef} data-mode={mode} className="site-nav">
        {/*
         * 导航托盘的 Portal 锚点：放在 header 最前（scrim 与胶囊之前）。
         * 层次靠 DOM 顺序：panel（锚点内）→ scrim → nav-shell（胶囊）。
         * portal 不能挂 header 根——Radix Portal 追加到容器末尾，面板会
         * 排在 scrim/胶囊之后、把它们整块盖住（实测层叠全乱）。
         */}
        <span ref={navPortalRef} aria-hidden="true" style={{ display: 'contents' }} />

        {/* 抽屉与胶囊是兄弟：panel → scrim → nav-shell（胶囊）就是层次——
            抽屉最下、安全区遮罩垫在抽屉之上、胶囊压在最后。 */}
        {mounted ? (
          <SiteNavMenu
            id={MENU_ID}
            closing={closing}
            nav={nav}
            messages={messages}
            onNavigate={() => closeMenu(false)}
            onDismiss={() => closeMenu(false)}
            panelRef={panelRef}
            container={navPortalRef}
            tocSlot={
              tocItems.length >= 2 ? (
                <div className="nav-toc__list">
                  <TocList items={tocItems} onSelect={() => closeMenu(false)} />
                </div>
              ) : undefined
            }
          />
        ) : null}

        {/*
          导航岛的安全区遮罩：只铺胶囊那一条（视口底边 → 胶囊上沿），
          不压正文。渲染在抽屉之后、胶囊之前，所以它垫在抽屉上面、
          又不会盖住胶囊。`pointer-events: none` 由 CSS 保证。
        */}
        {mounted ? (
          <span
            aria-hidden="true"
            className="nav-scrim"
            data-motion={closing ? 'leave' : 'enter'}
          />
        ) : null}

        <div className="nav-shell">
          <div
            ref={cardRef}
            className="nav-card"
            /*
             * 指针进出下拉时写冻结标志。`pointerover` 会从子元素冒泡上来，
             * 所以直接看落点是否在 `.nav-flyout` 里；离开整张卡片时清掉
             * （下拉面板是卡片的子孙，指进去不会触发 pointerleave）。
             * 触屏没有 hover，这里拿到的永远是 false，不影响手机行为。
             */
            onPointerOver={(event) => {
              const target = event.target as Element | null
              const inside = Boolean(target?.closest?.('.nav-flyout'))
              /*
               * 路由切换后被按住的面板：指针落到「面板以外」的卡片内容上才算
               * 用户真的回来了（按住期间面板不渲染，所以不可能是它自己）。
               * 刻意**不**在 pointerleave 里解除——指针原本停在面板上，面板一撤
               * 它就落在卡片外，解除会立刻把面板重新挂回指针底下。
               */
              if (flyoutDismissed && !target?.closest?.('.nav-flyout__panel')) {
                setFlyoutDismissed(false)
              }
              if (inside) {
                if (!flyoutHold.current) holdFrom.current = window.scrollY
                flyoutHold.current = true
              } else {
                releaseFlyoutHold()
              }
            }}
            onPointerLeave={releaseFlyoutHold}
            // 键盘用户 Tab 回导航：按住的悬停态不能挡住 `:focus-within`
            onFocus={() => setFlyoutDismissed(false)}
          >
            {/*
             * 玻璃单独一层：不能直接给 .nav-card 加 backdrop-filter ——
             * 滤镜会让卡片成为 position: fixed 后代的包含块，
             * 移动端菜单面板会被缩进卡片内部而不是横跨视口。
             */}
            <span aria-hidden="true" className="nav-glass glass-nav" />
            {/* 光斑层：永远在内容之下、不接收指针事件 */}
            <span aria-hidden="true" className="nav-spotlight" />

            {/* 快捷栏：桌面为 首页 / 文章 / 日记 / 探索 / 友链；手机上头像承担首页 */}
            <nav aria-label={messages['nav.quick']} className="nav-quick">
              <ul className="nav-quick__list">
                {/*
                 * 头像回首页，两端都在：它是站点身份，也是最快的一条回首页
                 * 路径。桌面同时还有「首页」文字入口（旧版就是这样并存的）：
                 * 头像认身份、文字认导航。
                 */}
                <li className="nav-home">
                  <Link
                    href={HOME_NAV.href}
                    aria-current={pathname === HOME_NAV.href ? 'page' : undefined}
                    aria-label={messages[HOME_NAV.label]}
                    title={siteName}
                    className="nav-avatar"
                  >
                    {avatarUrl ? (
                      <CoverImage
                        src={avatarUrl}
                        alt=""
                        width={40}
                        height={40}
                        className="nav-avatar__image"
                        fallback={
                          <span aria-hidden="true" className="nav-avatar__fallback">
                            {siteName.trim().charAt(0) || '·'}
                          </span>
                        }
                      />
                    ) : (
                      <span aria-hidden="true" className="nav-avatar__fallback">
                        {siteName.trim().charAt(0) || '·'}
                      </span>
                    )}
                  </Link>
                </li>

                {quickNav.map((item) => {
                  // 列表页上「当前页」归列表那一行（见 isNavItemActive）
                  const active = isNavItemActive(item, pathname, item.branch?.listHref)
                  // 只在桌面顶栏出现的入口：手机断点由 CSS 收起
                  const compact = item.inBar === 'desktop' ? 'hide' : undefined
                  const branch = item.branch

                  // 没有下级的入口就是一条普通链接
                  if (!branch) {
                    return (
                      <li key={item.href} data-compact={compact}>
                        <Link
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          data-active={active ? 'true' : undefined}
                          // 手机断点收起：手机上的首页入口是头像
                          data-compact={compact}
                          className="nav-link"
                        >
                          {messages[item.label]}
                        </Link>
                      </li>
                    )
                  }

                  /*
                   * 桌面用悬停下拉展示下级：鼠标移到入口上就看得见分类，
                   * 不必先打开菜单。移动端没有 hover，这一段由 CSS 收掉，
                   * 仍然走菜单按钮（`SiteNavMenu` 里同一份 `branch`）。
                   * 焦点进入时同样展开（`:focus-within`），键盘用户不必点开。
                   *
                   * 顶栏刻意**不加任何箭头或 more 图标**：入口读起来就是一条
                   * 普通导航链接，是否还有一层只在鼠标停上去（或菜单抽屉里）
                   * 才显现，不靠装饰性符号暗示。
                   *
                   * 下拉里通常**不出现「全部 X」那一行**：有鼠标时「点入口 = 去那里」
                   * 是同一件事，再列一行只是把同一个目的地说两遍。手机相反——
                   * 没有悬停，抽屉里必须保留这一行做二次确认，对手指来说
                   * 「展开子项」与「进入列表页」是两次不同的点击。
                   *
                   * 例外是「入口 ≠ 列表页」的目录：日记的入口 `/notes` 跳到最新
                   * 一篇，列表在 `/notes/list`。这时如果仍省掉这一行，桌面端就没有
                   * 任何路径进时间线——所以 `listHref` 与 `href` 不同时必须补出来。
                   */
                  const flyoutList =
                    branch.listHref && branch.listHref !== item.href ? branch.listHref : null

                  return (
                    <li key={item.href} className="nav-flyout" data-compact={compact}>
                      {hasLanding(item) ? (
                        <Link
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          data-active={active ? 'true' : undefined}
                          className="nav-link"
                        >
                          {messages[item.label]}
                        </Link>
                      ) : (
                        /*
                         * 「更多」是容器，没有 `/more` 这个路由，所以不是链接。
                         * 手机点它开全局托盘（VaulSheet）展示同一份 branch；
                         * 桌面仍是悬停下拉（`nav-flyout`，CSS 控制）。
                         */
                        <button
                          type="button"
                          data-active={active ? 'true' : undefined}
                          className="nav-link"
                          onClick={() => setMoreOpen(true)}
                        >
                          {messages[item.label]}
                        </button>
                      )}

                      {/*
                        路由切换后先不渲染面板：`:hover` / `:focus-within` 写在 CSS 里，
                        JS 撤销不掉，只能让面板暂时不存在，指针重新落到入口上再恢复。
                      */}
                      {flyoutDismissed ? null : (
                        <div className="nav-flyout__panel">
                          <div className="nav-flyout__card">
                            <ul className="nav-flyout__list">
                              {flyoutList && branch.entryLabel ? (
                                <li>
                                  <Link
                                    href={flyoutList}
                                    aria-current={flyoutList === pathname ? 'page' : undefined}
                                    className="nav-row nav-row--child"
                                  >
                                    {messages[branch.entryLabel]}
                                  </Link>
                                </li>
                              ) : null}
                              {branch.status === 'ok' ? (
                                branch.items.map((child) => {
                                  // 「更多」的子项存的是字典键（见 NavBranchItem.labelKey）；
                                  // 分类 / 专栏 / 页面取到的是成品名字，原样渲染。
                                  const childLabel = child.labelKey
                                    ? messages[child.labelKey]
                                    : child.label
                                  return (
                                    <li key={child.href}>
                                      <Link
                                        href={child.href}
                                        aria-current={child.href === pathname ? 'page' : undefined}
                                        title={childLabel}
                                        className="nav-row nav-row--child"
                                      >
                                        {childLabel}
                                      </Link>
                                    </li>
                                  )
                                })
                              ) : (
                                <li className="nav-flyout__empty">
                                  {
                                    messages[
                                      branch.status === 'error'
                                        ? branch.errorLabel
                                        : branch.emptyLabel
                                    ]
                                  }
                                </li>
                              )}
                            </ul>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </nav>

            {/*
              右侧动作区：只有菜单按钮。
              四段胶囊里「头像 / 文章 / 日记 / 更多」是平级入口，中间不再画分隔线
              —— 那条线会把托盘键孤立成「另一类控件」，而它现在只是最后一格。
              单独成组是为了让桌面端能把「身份与入口」和「菜单」分别贴在
              卡片两端（space-between），不必为此改动快捷栏的 DOM。
            */}
            <div className="nav-actions">
              <button
                ref={triggerRef}
                type="button"
                aria-expanded={open}
                aria-controls={MENU_ID}
                aria-label={messages['action.menu']}
                title={messages['action.menu']}
                data-open={open ? 'true' : undefined}
                className="nav-menu-trigger"
                onClick={(event) => {
                  // detail === 0：键盘触发的 click（Enter / Space），把焦点带进菜单
                  if (open) closeMenu(false)
                  else openMenu(event.detail === 0)
                }}
              >
                {/*
                  图标换成语义化的「分类 / 各类内容」而不是手写两道横线：
                  两横线的 morph 动画（收成叉）确实漂亮，但它读起来更像
                  「收起侧栏」而不是「打开托盘」。展开后换成关闭图标，
                  状态反馈保留；图标字体做不了 transform 变形，动画因此
                  退到 180ms 的淡入淡出（见 .nav-menu-icon 的 transition）。
                */}
                <i
                  aria-hidden="true"
                  className={cn('nav-menu-icon', open ? ICON.menuOpen : ICON.menu)}
                />
              </button>
            </div>
          </div>
        </div>

        {/*
          无 JS 兜底：菜单按钮需要 JS 才能展开，因此把完整入口在这里以普通链接
          给出来。它只在脚本不可用时显示，有 JS 时不占空间、也不会被读成第二份导航。
          清单同样来自 `nav`（父级 + 它自己的子项），不再手抄一份 href。
        */}
        <noscript>
          <div className="nav-noscript">
            <a href={HOME_NAV.href}>{messages[HOME_NAV.label]}</a>
            {/*
              跳过「自己不是可去目的地」的纯目录入口（目前只有「页面」）：
              它的 `href` 只是 branch 的挂载键，`/pages` 并不是主题的路由，
              在这里给它一条链接就是死链。它的子项由下面那段照常列出。
            */}
            {nav.filter(hasLanding).map((entry) => (
              <a key={entry.href} href={entry.href}>
                {messages[entry.label]}
              </a>
            ))}
            {nav.flatMap((entry) =>
              (entry.branch?.items ?? []).map((item) => (
                <a key={item.href} href={item.href}>
                  {item.label}
                </a>
              )),
            )}
            {/*
              搜索不在这里：面板依赖 JS，脚本不可用时它根本打不开，
              给一条指向已删除的 `/search` 的链接只会是死链。
            */}
          </div>
        </noscript>
      </header>

      {/* 固定顶栏不占文档流：≥48rem 时用占位块让正文不被卡片盖住（移动端贴底，不需要） */}
      <div aria-hidden="true" className="site-nav-spacer" />

      {/*
        菜单展开时工具浮标让位：面板在移动端几乎满宽，浮标会压在菜单项上。
        位于页面顶部时同样不显示：已经在最顶上，「回到顶部」没有可去之处。
        「是否在顶部」直接复用顶栏状态机的 `top` 态（离开 72px / 回到 40px 的迟滞），
        不另起一套 scroll 监听——两者因此同时切换，不会一个先变一个后变。

        阅读详情页（博客 / 日记）桌面端整块隐藏：右侧阅读辅助栏常驻 sticky，
        底部的进度环回顶按钮已经跟随视口，右下角再驻留一个回顶是重复入口。
        移动端（<80rem）保留：辅助区跟随只覆盖桌面，手机的快速回顶仍靠这块浮标
        （是否要换形态——比如并入底部操作排——待研究，见 DESIGN-SYSTEM §阅读辅助）。
      */}
      <div
        ref={dockRef}
        className="toolbar-dock"
        data-nav-open={open ? 'true' : undefined}
        data-at-top={mode === 'top' ? 'true' : undefined}
        data-has-reading-aside={/^\/(posts|notes)\/[^/]+/.test(pathname) ? 'true' : undefined}
      >
        {/*
         * 与顶栏同一块玻璃：材质层 `.glass-nav` 与光斑层 `.nav-spotlight` 都是
         * 导航卡片那两个类，这里只是换了个尺寸更小的宿主（竖排三格）。
         * 不复制一套参数——顶栏将来换模糊半径或遮罩浓度，这里自动跟上。
         */}
        <span aria-hidden="true" className="nav-glass glass-nav" />
        <span aria-hidden="true" className="nav-spotlight" />

        {/*
         * 搜索不在这里：面板由 ⌘K / Ctrl+K 与各页的搜索入口打开，
         * 它是全站唯一的搜索形态（独立的 `/search` 页面已删除）。
         * 主题与语言已迁到页脚（全站只有那一处设置入口），右下角只剩回顶。
         */}
        <ToolbarGroup label={messages['toolbar.group']}>
          <ToolbarButton
            label={messages['action.backToTop']}
            onClick={() => {
              const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
              window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
            }}
          >
            <ArrowUpIcon />
          </ToolbarButton>
        </ToolbarGroup>
      </div>

      {searchEnabled ? (
        <SearchPanel
          open={searchOpen}
          onClose={closeSearch}
          labels={{
            title: messages['action.search'],
            placeholder: messages['search.placeholder'],
            empty: messages['search.empty'],
            emptyHint: messages['search.emptyHint'],
            loading: messages['search.loading'],
            failed: messages['search.failed'],
            hint: messages['search.hint'],
            hitSummary: messages['search.hitSummary'],
            loadMore: messages['search.loadMore'],
            kindPost: messages['search.kindPost'],
            kindNote: messages['search.kindNote'],
          }}
        />
      ) : null}

      {/*
        手机「更多」托盘：全局托盘（VaulSheet）承载顶栏「更多」的 branch。
        点入口打开，点外部 / Esc / 拖拽收起；点任意子项后收起（路由已变）。
      */}
      <MoreSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        items={moreBranch?.items ?? []}
        messages={messages}
        pathname={pathname}
        onNavigate={() => setMoreOpen(false)}
      />
    </>
  )
}

/**
 * 把指针坐标写进宿主自身的 `--nav-pointer-x/y`，供 `.nav-spotlight` 消费。
 *
 * 宿主可以是导航卡片，也可以是右下工具胶囊：光斑层按 `inset: 0` 铺满宿主，
 * 坐标相对宿主的 border box 计算，所以尺寸无关。
 */
function useSpotlight(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const host = ref.current
    if (!host || typeof window.matchMedia !== 'function') return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    let clientX = 0
    let clientY = 0

    const apply = () => {
      frame = 0
      const rect = host.getBoundingClientRect()
      host.style.setProperty('--nav-pointer-x', `${clientX - rect.left}px`)
      host.style.setProperty('--nav-pointer-y', `${clientY - rect.top}px`)
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      clientX = event.clientX
      clientY = event.clientY
      if (!frame) frame = window.requestAnimationFrame(apply)
    }

    host.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      host.removeEventListener('pointermove', onMove)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [ref])
}

/** `prefers-reduced-motion` 只影响关闭动画，不影响启停本身 */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function ArrowUpIcon() {
  // 与阅读辅助区的回顶入口同一图标（mingcute arrow-up-circle），全站一个样
  return <i className={cn('size-[1.05rem]', 'i-mingcute-arrow-up-circle-line')} />
}

interface MoreSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 「更多」容器的子项（与桌面悬停下拉同一份 branch） */
  items: NavBranchItem[]
  messages: Record<MessageKey, string>
  pathname: string
  /** 点任意子项后收起（路由已变，托盘不该留在新页面上） */
  onNavigate: () => void
}

/**
 * 手机「更多」托盘：全局托盘（VaulSheet）承载顶栏「更多」的下级。
 *
 * 桌面靠悬停下拉（`nav-flyout`，CSS 控制），手机没有 hover——点入口开这个
 * 托盘，点外部 / Esc / 拖拽收起。子项与桌面下拉读同一份 branch，不是第二份清单。
 */
function MoreSheet({ open, onOpenChange, items, messages, pathname, onNavigate }: MoreSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  return (
    <>
      {/*
       * dock 底下的渐变遮罩：托盘打开时垫在工具浮标（`.toolbar-dock`）之下，
       * 给 dock 一层「被托盘压住」的层次感（与导航托盘的 `.nav-scrim` 同款）。
       * dock 空着（托盘没开）时不渲染——没有托盘就没有要垫的东西。
       */}
      {open ? <span aria-hidden="true" className="nav-more-sheet__scrim" /> : null}
      <VaulSheet
        variant="donate"
        open={open}
        onOpenChange={onOpenChange}
        modal
        className="nav-more-sheet"
        panelRef={panelRef}
      >
        {/* 顶部拖动区（把手 + 标题）与其它托盘同款：往下拖收起，点把手也收起 */}
        <SheetHandle
          panelRef={panelRef}
          onDismiss={() => onOpenChange(false)}
          label={messages['action.close']}
          gesture="external"
        >
          <header className="nav-more-sheet__head">
            <h2 className="nav-more-sheet__title">{messages['nav.more']}</h2>
          </header>
        </SheetHandle>
        <div className="nav-more-sheet__body" data-sheet-scroll="">
          <nav aria-label={messages['nav.more']} className="nav-more-sheet__list">
            <ul className="nav-list">
              {items.map((item) => {
                // 「更多」的子项存的是字典键（见 NavBranchItem.labelKey）
                const label = item.labelKey ? messages[item.labelKey] : item.label
                const active = item.href === pathname
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      data-active={active ? 'true' : undefined}
                      title={label}
                      className="nav-row nav-row--child"
                      onClick={onNavigate}
                    >
                      {label}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </div>
      </VaulSheet>
    </>
  )
}
