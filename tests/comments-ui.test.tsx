// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CommentItem, CommentPage } from '@/lib/api/domain/comment'

/**
 * 评论区（服务端块 + 客户端容器）
 *
 * 服务端块的职责只有「读开关 + 取第一页 + 失败降级」，
 * 客户端容器的职责是「表单 / 分页 / 排序 / 长线程补页」。
 * 两边都不负责渲染整页，因此这里可以直接挂载，不需要完整 App Router 环境。
 */

const api = vi.hoisted(() => ({
  comments: true,
  options: { disabled: false, allowGuest: true },
  firstPageError: null as Error | null,
  firstPage: null as unknown,
  listCalls: 0,
}))

vi.mock('@/core/registry/features', () => ({
  isFeatureEnabled: (key: string) => (key === 'comments' ? api.comments : true),
}))

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    getCommentOptions: async () => api.options,
    getSiteTimezone: () => 'Asia/Shanghai',
    listComments: async () => {
      api.listCalls += 1
      if (api.firstPageError) throw api.firstPageError
      return api.firstPage
    },
  }
})

const { CommentsSection } = await import('@/features/comments')
const { CommentsThread } = await import('@/features/comments/components/comments-thread')

function item(over: Partial<CommentItem> = {}): CommentItem {
  return {
    id: '1',
    text: '第一条评论',
    createdAt: '2026-01-02T03:04:05.000Z',
    author: { name: '喵二', avatar: null, url: null },
    pinned: false,
    parentId: null,
    replyCount: 0,
    hiddenCount: 0,
    nextCursor: null,
    replies: [],
    ...over,
  }
}

function page(over: Partial<CommentPage> = {}): CommentPage {
  return { items: [], total: 0, page: 1, totalPages: 1, hasNext: false, ...over }
}

/** 记录请求（含方法/请求体），按 URL 决定返回体；返回 `ok:false` 表示 HTTP 层失败 */
function stubFetch(handler: (url: string, init?: RequestInit) => unknown | null) {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, init })
    const body = handler(url, init)
    if (body === null) return { ok: false, json: async () => ({}) } as Response
    return { ok: true, json: async () => body } as Response
  })
  vi.stubGlobal('fetch', fn)
  return calls
}

/**
 * IntersectionObserver 打桩
 *
 * 分页改成哨兵自动触发后，jsdom 里没有真的滚动，所以手动把「进入视口」
 * 这件事插进观察者回调：`triggerLoadMore()` 就是「滚到底」。
 */
class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = []

  callback: IntersectionObserverCallback

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    MockIntersectionObserver.instances.push(this)
  }

  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }

  trigger() {
    act(() => {
      this.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      )
    })
  }
}

function triggerLoadMore() {
  const observer = MockIntersectionObserver.instances.at(-1)
  if (!observer) throw new Error('列表底部没有挂上哨兵')
  observer.trigger()
}

/** jsdom 的 matchMedia 恒不匹配：先存原值，窄屏用例按查询词覆写 */
const originalMatchMedia = window.matchMedia

function mockNarrowScreen() {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('width < 40rem'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

function fillForm(value = { author: '喵二', mail: 'a@b.co', text: '写得不错' }) {
  fireEvent.change(screen.getByLabelText('昵称'), { target: { value: value.author } })
  fireEvent.change(screen.getByLabelText('邮箱（不公开）'), { target: { value: value.mail } })
  fireEvent.change(screen.getByLabelText('评论', { selector: 'textarea' }), {
    target: { value: value.text },
  })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  // matchMedia 由窄屏用例按需覆写，跑完还原，避免串到别的用例
  window.matchMedia = originalMatchMedia
})

beforeEach(() => {
  api.comments = true
  api.options = { disabled: false, allowGuest: true }
  api.firstPageError = null
  api.firstPage = page()
  api.listCalls = 0
  MockIntersectionObserver.instances = []
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
  window.localStorage.clear()
})

async function renderSection(refId = '42') {
  const ui = await CommentsSection({ refId })
  return render(ui)
}

describe('CommentsSection（服务端块）', () => {
  it('站点关闭评论时给一条说明，且不去取评论列表', async () => {
    api.options = { disabled: true, allowGuest: false }
    await renderSection()

    expect(screen.getByText(/本站已关闭评论/)).toBeTruthy()
    expect(api.listCalls).toBe(0)
    // 关闭时不展示任何可提交入口
    expect(screen.queryByRole('button', { name: '发送' })).toBeNull()
  })

  it('取数失败只降级这一块，不抛到页面', async () => {
    api.firstPageError = new Error('core 502')
    await renderSection()

    expect(screen.getByText('评论加载失败，稍后刷新可重试。')).toBeTruthy()
  })

  it('功能开关关闭时整块不渲染', async () => {
    api.comments = false
    const ui = await CommentsSection({ refId: '42' })
    expect(ui).toBeNull()
  })

  it('有评论时首屏直接带出标题、总数与列表', async () => {
    api.firstPage = page({ items: [item()], total: 1 })
    await renderSection()

    expect(screen.getByRole('heading', { name: /评论/ })).toBeTruthy()
    expect(screen.getByText('1')).toBeTruthy()
    expect(screen.getByText('第一条评论')).toBeTruthy()
    expect(screen.getByText('喵二')).toBeTruthy()
  })

  it('空评论区不显示排序控件，只留一句邀请；输入区与常驻工具条保留', async () => {
    await renderSection()

    expect(screen.getByText('还没有评论，留下第一条。')).toBeTruthy()
    expect(screen.queryByRole('group', { name: '评论排序' })).toBeNull()
    expect(screen.getByLabelText('评论', { selector: 'textarea' })).toBeTruthy()
    // 工具条常驻：Markdown 提示、表情入口、计数、悄悄话与发送一开始就在
    expect(screen.getByText('支持 Markdown 与 GFM')).toBeTruthy()
    expect(screen.getByLabelText('插入 Emoji')).toBeTruthy()
    expect(screen.getByLabelText('悄悄话')).toBeTruthy()
    expect(screen.getByRole('button', { name: /发送/ })).toBeTruthy()
    expect(screen.getByText('0/500')).toBeTruthy()
  })

  it('站点不接受匿名时不给表单，只给一句说明', async () => {
    api.options = { disabled: false, allowGuest: false }
    api.firstPage = page({ items: [item()], total: 1 })
    await renderSection()

    expect(screen.getByText(/本站当前不接受匿名评论/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '发送' })).toBeNull()
    expect(screen.queryByRole('button', { name: '回复' })).toBeNull()
  })
})

describe('CommentsThread（客户端容器）', () => {
  function mount(initial: CommentPage, allowGuest = true) {
    return render(
      <CommentsThread
        refId="42"
        timeZone="Asia/Shanghai"
        allowGuest={allowGuest}
        initial={initial}
      />,
    )
  }

  it('版面顺序：标题 → 输入区 → 列表（输入区不被长列表推到屏幕外）', () => {
    const { container } = mount(page({ items: [item()], total: 1 }))

    const composer = container.querySelector('.comment-composer')
    const list = container.querySelector('.comments__list')
    expect(composer).not.toBeNull()
    expect(list).not.toBeNull()

    // Node.DOCUMENT_POSITION_FOLLOWING = 4
    expect(composer!.compareDocumentPosition(list!) & 4).toBe(4)
  })

  it('分页：滚到列表底部自动取下一页并追加，不清掉已有内容', async () => {
    const calls = stubFetch((url) =>
      url.includes('page=2')
        ? page({ items: [item({ id: '2', text: '第二条' })], total: 2 })
        : page(),
    )

    mount(page({ items: [item()], total: 2, hasNext: true }))
    // 有下一页时不该先摆一个按钮出来
    expect(screen.queryByRole('button', { name: '加载更多评论' })).toBeNull()

    triggerLoadMore()

    await waitFor(() => expect(screen.getByText('第二条')).toBeTruthy())
    expect(screen.getByText('第一条评论')).toBeTruthy()
    expect(calls[0].url).toContain('/api/comments?')
    expect(calls[0].url).toContain('page=2')
    expect(calls[0].url).toContain('sort=pinned')
    // 取完最后一页后既没有哨兵按钮也没有哨兵
    expect(document.querySelector('.comments__more-sentinel')).toBeNull()
  })

  it('分页失败：保留旧内容，居中给重试按钮，并弹 toast', async () => {
    stubFetch(() => null)
    const { notificationStore } = await import('@/lib/notifications/store')
    notificationStore.clear()

    mount(page({ items: [item()], total: 2, hasNext: true }))
    triggerLoadMore()

    await waitFor(() => expect(screen.getByText('加载失败，请稍后再试')).toBeTruthy())
    expect(screen.getByText('第一条评论')).toBeTruthy()

    // 重试按钮居中排，不在左侧
    const retry = screen.getByRole('button', { name: '加载更多评论' })
    expect(retry.closest('.comments__more-center')).not.toBeNull()

    // 底部那行小字常在视口外，所以同时发一条错误通知
    const queued = notificationStore.getSnapshot()
    expect(queued.some((n) => n.level === 'error' && n.title.includes('加载失败'))).toBe(true)
  })

  it('长线程：按根评论游标补回中间回复，补完不再提示还有多少条', async () => {
    const calls = stubFetch((url) => {
      if (url.includes('/api/comments/thread')) {
        return {
          items: [item({ id: '9', parentId: '1', text: '补回来的中间回复' })],
          remaining: 0,
          nextCursor: null,
        }
      }
      return page()
    })

    mount(page({ items: [item({ replyCount: 5, hiddenCount: 3, nextCursor: 'c1' })], total: 1 }))
    fireEvent.click(screen.getByRole('button', { name: '还有 3 条回复' }))

    await waitFor(() => expect(screen.getByText('补回来的中间回复')).toBeTruthy())
    expect(calls[0].url).toContain('rootId=1')
    expect(calls[0].url).toContain('cursor=c1')
    expect(screen.queryByRole('button', { name: /还有 \d+ 条回复/ })).toBeNull()
  })

  it('长线程补页没有进展时收掉入口，不留下无限请求的死循环', async () => {
    const calls = stubFetch((url) => {
      if (url.includes('/api/comments/thread')) {
        return { items: [], remaining: 3, nextCursor: 'c1' }
      }
      return page()
    })

    mount(page({ items: [item({ hiddenCount: 3, nextCursor: 'c1' })], total: 1 }))
    fireEvent.click(screen.getByRole('button', { name: '还有 3 条回复' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /还有 \d+ 条回复/ })).toBeNull(),
    )
    expect(calls).toHaveLength(1)
  })

  it('长线程补页失败只提示，不影响已显示的回复', async () => {
    stubFetch(() => null)

    mount(page({ items: [item({ hiddenCount: 2, nextCursor: 'c1' })], total: 1 }))
    fireEvent.click(screen.getByRole('button', { name: '还有 2 条回复' }))

    await waitFor(() => expect(screen.getByText('回复加载失败，请稍后再试')).toBeTruthy())
    expect(screen.getByText('第一条评论')).toBeTruthy()
  })

  it('排序：切换后重新取第一页，按钮状态跟随', async () => {
    const calls = stubFetch(() =>
      page({ items: [item({ id: '3', text: '最早的评论' })], total: 1 }),
    )

    mount(page({ items: [item()], total: 3 }))
    fireEvent.click(screen.getByRole('button', { name: '最早' }))

    await waitFor(() => expect(screen.getByText('最早的评论')).toBeTruthy())
    expect(calls[0].url).toContain('sort=oldest')
    expect(calls[0].url).toContain('page=1')
    expect(screen.getByRole('button', { name: '最早' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('切换排序失败时给出提示，不把列表清空', async () => {
    stubFetch(() => null)

    mount(page({ items: [item()], total: 3 }))
    fireEvent.click(screen.getByRole('button', { name: '最新' }))

    await waitFor(() => expect(screen.getByText('切换排序失败，请稍后再试')).toBeTruthy())
    expect(screen.getByText('第一条评论')).toBeTruthy()
  })
})

describe('评论表单', () => {
  function mount() {
    return render(
      <CommentsThread refId="42" timeZone="Asia/Shanghai" allowGuest initial={page()} />,
    )
  }

  it('输入不合法时就地拦下，不发请求', async () => {
    const calls = stubFetch(() => ({ status: 'ok' }))

    mount()
    fireEvent.change(screen.getByLabelText('昵称'), { target: { value: '喵二' } })
    fireEvent.change(screen.getByLabelText('邮箱（不公开）'), { target: { value: 'a@b.co' } })
    fireEvent.submit(screen.getByRole('form', { name: '发表评论' }))

    expect(screen.getByRole('status').textContent).toBe('请写点什么')
    expect(calls).toHaveLength(0)
  })

  it('工具条常驻：计数随输入变化，悄悄话说明直接挂在悄悄话控件上', () => {
    mount()

    expect(screen.getByText('0/500')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('评论', { selector: 'textarea' }), {
      target: { value: '有内容了' },
    })
    expect(screen.getByText('4/500')).toBeTruthy()

    const tooltip = screen.getByRole('tooltip', { hidden: true })
    expect(screen.getByRole('checkbox', { name: '悄悄话' }).getAttribute('aria-describedby')).toBe(
      tooltip.id,
    )
    expect(tooltip.textContent).toBe(
      '悄悄话用于直接评论给站长听，并不出现在公开评论区，如果你想收到后续回复请查看邮件，评论后无法显示你的公开评论痕迹，除了站长别人无法回复你。',
    )
  })

  it('emoji 浮层：按钮开合与 aria 状态正确（picker 本体 dynamic 懒加载，jsdom 不渲染内容）', async () => {
    mount()

    const toggle = screen.getByLabelText('插入 Emoji')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const dialog = screen.getByRole('dialog', { name: '插入 Emoji' })
    expect(dialog).toBeTruthy()

    // ferrucc picker 是 next/dynamic + ssr:false，jsdom 里不渲染条目——
    // 允许放宽为断言浮层壳存在；Esc 关闭仍走 composer 自己的收口逻辑。
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: '插入 Emoji' })).toBeNull()
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    // 再次打开：浮层壳仍在，说明开关不依赖 picker 加载结果
    fireEvent.click(toggle)
    await waitFor(() => expect(screen.getByRole('dialog', { name: '插入 Emoji' })).toBeTruthy())
  })

  it('颜文字浮层：Shiro 原版 341 条列表可用，点条目插入文本后关闭', () => {
    mount()
    const textarea = screen.getByLabelText('评论', {
      selector: 'textarea',
    }) as HTMLTextAreaElement

    fireEvent.click(screen.getByLabelText('插入颜文字'))
    const dialog = screen.getByRole('dialog', { name: '插入颜文字' })
    // 原版数据 344 个条目、341 个去重值（照 Shiro 原样保留重复项）
    expect(within(dialog).getAllByRole('button')).toHaveLength(344)

    // '(o^▽^o)' 是 Shiro 原版列表的第一条
    fireEvent.click(screen.getByRole('button', { name: '(o^▽^o)' }))
    expect(textarea.value).toBe('(o^▽^o)')
    expect(screen.queryByRole('dialog', { name: '插入颜文字' })).toBeNull()
  })

  it('提交成功统一提示「评论已提交」，不顺带推断审核状态', async () => {
    const calls = stubFetch((_url, init) =>
      init?.method === 'POST' ? { status: 'ok' } : page({ items: [item()], total: 1 }),
    )

    mount()
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    await waitFor(() => expect(screen.getByText('评论已提交')).toBeTruthy())
    expect(document.body.textContent).not.toContain('审核')

    const post = calls.find((call) => call.init?.method === 'POST')
    expect(post).toBeTruthy()
    const body = JSON.parse(String(post?.init?.body)) as Record<string, string>
    expect(body).toMatchObject({ refId: '42', author: '喵二', mail: 'a@b.co', text: '写得不错' })
  })

  it('选择悄悄话后仍通过原字段提交', async () => {
    const calls = stubFetch((_url, init) => (init?.method === 'POST' ? { status: 'ok' } : page()))

    mount()
    fillForm()
    fireEvent.click(screen.getByRole('checkbox', { name: '悄悄话' }))
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    await waitFor(() => expect(screen.getByText('评论已提交')).toBeTruthy())
    const post = calls.find((call) => call.init?.method === 'POST')
    const body = JSON.parse(String(post?.init?.body)) as Record<string, unknown>
    expect(body.isWhispers).toBe(true)
  })

  it('提交中禁用按钮：连点两次也只发一条', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'POST') {
          calls.push('POST')
          await gate
          return { ok: true, json: async () => ({ status: 'ok' }) } as Response
        }
        return { ok: true, json: async () => page() } as Response
      }),
    )

    mount()
    fillForm()
    const submit = screen.getByRole('button', { name: /发送|发送中/ })
    fireEvent.click(submit)
    fireEvent.click(submit)

    expect(submit.hasAttribute('disabled')).toBe(true)
    release()
    await waitFor(() => expect(screen.getByText('评论已提交')).toBeTruthy())
    expect(calls).toHaveLength(1)
  })

  it('服务端拒绝时用映射后的文案，不暴露上游响应', async () => {
    stubFetch((_url, init) =>
      init?.method === 'POST' ? { status: 'error', reason: 'guest-blocked' } : page(),
    )

    mount()
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('不接受匿名评论'))
    expect(screen.queryByText(/upstream/)).toBeNull()
  })

  it('只记昵称与网址：邮箱不写进 localStorage', async () => {
    stubFetch((_url, init) => (init?.method === 'POST' ? { status: 'ok' } : page()))

    mount()
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: '发送' }))
    await waitFor(() => expect(screen.getByText('评论已提交')).toBeTruthy())

    const stored = window.localStorage.getItem('folio-comment-identity') ?? ''
    expect(stored).toContain('喵二')
    expect(stored).not.toContain('a@b.co')
  })
})

describe('回复', () => {
  it('回复表单写明回复对象，并带上 parentId', async () => {
    const calls = stubFetch((_url, init) => (init?.method === 'POST' ? { status: 'ok' } : page()))

    render(
      <CommentsThread
        refId="42"
        timeZone="Asia/Shanghai"
        allowGuest
        initial={page({ items: [item({ replyCount: 1, hiddenCount: 1 })], total: 1 })}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: '回复' }))

    // 标题写明回给谁，和「取消回复」一起出现
    expect(screen.getByText('回复 喵二', { selector: '.comment-composer__title' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '取消回复' })).toBeTruthy()

    const replyForm = screen.getByRole('form', { name: /^回复/ })
    fireEvent.change(within(replyForm).getByLabelText('昵称'), { target: { value: '喵二' } })
    fireEvent.change(within(replyForm).getByLabelText('邮箱（不公开）'), {
      target: { value: 'a@b.co' },
    })
    fireEvent.change(within(replyForm).getByLabelText('评论', { selector: 'textarea' }), {
      target: { value: '回你一句' },
    })
    fireEvent.click(within(replyForm).getByRole('button', { name: '回复' }))

    const post = calls.find((call) => call.init?.method === 'POST')
    expect(post?.url).toContain('/api/comments/reply')
    expect(JSON.parse(String(post?.init?.body))).toMatchObject({ parentId: '1' })
  })

  it('取消回复后表单收起', () => {
    render(
      <CommentsThread
        refId="42"
        timeZone="Asia/Shanghai"
        allowGuest
        initial={page({ items: [item()], total: 1 })}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: '回复' }))
    expect(
      within(screen.getByRole('form', { name: /^回复/ })).getByLabelText('评论', {
        selector: 'textarea',
      }),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '取消回复' }))
    expect(screen.queryByRole('form', { name: /^回复/ })).toBeNull()
  })
})

describe('评论表单（手机窄屏）', () => {
  function mount() {
    return render(
      <CommentsThread refId="42" timeZone="Asia/Shanghai" allowGuest initial={page()} />,
    )
  }

  it('颜文字面板改为底部托盘：portal 到 body，关闭按钮可收', () => {
    mockNarrowScreen()
    mount()
    const textarea = screen.getByLabelText('评论', {
      selector: 'textarea',
    }) as HTMLTextAreaElement

    fireEvent.click(screen.getByLabelText('插入颜文字'))
    const sheet = document.querySelector('.bottom-sheet.comment-composer__picker-sheet')
    expect(sheet).not.toBeNull()
    // 托盘形态挂在全局 BottomSheet 上（与赞赏托盘、导航抽屉同款），且 portal 到 body
    expect(sheet!.parentElement).toBe(document.body)
    const dialog = within(sheet as HTMLElement).getByRole('dialog', { name: '插入颜文字' })
    expect(within(dialog).getByRole('button', { name: '(o^▽^o)' })).toBeTruthy()

    // 托盘头部有关闭按钮；点条目仍插入文本并收掉托盘
    expect(within(sheet as HTMLElement).getByRole('button', { name: '关闭面板' })).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: '(o^▽^o)' }))
    expect(textarea.value).toBe('(o^▽^o)')
    expect(document.querySelector('.comment-composer__picker-sheet')).toBeNull()

    // 再开一次，用头部关闭按钮收
    fireEvent.click(screen.getByLabelText('插入颜文字'))
    expect(document.querySelector('.comment-composer__picker-sheet')).not.toBeNull()
    fireEvent.click(
      within(document.querySelector('.comment-composer__picker-sheet') as HTMLElement).getByRole(
        'button',
        { name: '关闭面板' },
      ),
    )
    expect(document.querySelector('.comment-composer__picker-sheet')).toBeNull()
  })

  it('emoji 面板同样走底部托盘，Esc 收起', () => {
    mockNarrowScreen()
    mount()

    fireEvent.click(screen.getByLabelText('插入 Emoji'))
    const sheet = document.querySelector('.bottom-sheet.comment-composer__picker-sheet')
    expect(sheet).not.toBeNull()
    expect(within(sheet as HTMLElement).getByRole('dialog', { name: '插入 Emoji' })).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('.comment-composer__picker-sheet')).toBeNull()
  })
})
