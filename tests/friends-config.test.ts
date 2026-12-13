import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_FRIEND_VISIBLE_STATES,
  DEFAULT_THEME_CONFIG,
  FRIEND_ANNOUNCEMENT_MAX,
  parseFriendAnnouncement,
  parseFriendVisibleStates,
  parseFriends,
  parseThemeConfig,
} from '@/core/config/theme'
import type { FriendLink } from '@/lib/api'

/**
 * 友链页配置：Markdown 公告 + 可见状态白名单
 *
 * 这一组用例钉的是「配置能表达什么、不能表达什么」：
 *   - 不配置时行为与改动前**逐条一致**（pass 进主列表、expired 单开一节）；
 *   - 白名单只认 pass / pending / expired 三个字面名，数字与 blocked / rejected
 *     以及任何未知字符串都是非法项，一律丢弃；
 *   - 未知的 Core state 不展示（fail-closed），绝不回退成「通过」；
 *   - hide 字段永远优先。
 */

const requestMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/api/client/http', () => ({
  requestV2: requestMock,
  postV2: vi.fn(),
}))

const { listExpiredFriendLinks, listFriendLinks, resolveFriendLinkStates } =
  await import('@/lib/api/repositories/site')

beforeEach(() => {
  requestMock.mockReset()
})

describe('Theme：friends.announcement', () => {
  it('字符串原样保留（不做 trim，Markdown 的前导空格有意义）', () => {
    expect(parseFriendAnnouncement('  ## 公告\n\n- 一条')).toBe('  ## 公告\n\n- 一条')
  })

  it('非字符串一律视为没有公告', () => {
    for (const value of [null, undefined, 42, true, {}, ['# 标题']]) {
      expect(parseFriendAnnouncement(value)).toBeNull()
    }
  })

  it('空字符串与纯空白不构成公告', () => {
    expect(parseFriendAnnouncement('')).toBeNull()
    expect(parseFriendAnnouncement('   \n\t ')).toBeNull()
  })

  it(`超过 ${FRIEND_ANNOUNCEMENT_MAX} 字符整字段丢弃，不截断`, () => {
    const exact = 'a'.repeat(FRIEND_ANNOUNCEMENT_MAX)
    expect(parseFriendAnnouncement(exact)).toBe(exact)
    expect(parseFriendAnnouncement('a'.repeat(FRIEND_ANNOUNCEMENT_MAX + 1))).toBeNull()
  })
})

describe('Theme：friends.visibleStates', () => {
  it('三个字面名都接受，顺序按配置给出', () => {
    expect(parseFriendVisibleStates(['expired', 'pass', 'pending'])).toEqual([
      'expired',
      'pass',
      'pending',
    ])
  })

  it('重复项去重', () => {
    expect(parseFriendVisibleStates(['pass', 'pass', 'expired'])).toEqual(['pass', 'expired'])
  })

  it('数字、blocked、rejected、大小写变体与未知字符串都是非法项，逐条丢弃', () => {
    expect(
      parseFriendVisibleStates([
        'pass',
        0,
        1,
        2,
        3,
        4,
        'blocked',
        'rejected',
        'PASS',
        'Pass',
        ' pass',
        'unknown',
        null,
        {},
        ['pass'],
      ]),
    ).toEqual(['pass'])
  })

  it('非数组、空数组、全是非法项都回退默认，而不是「一个都不显示」', () => {
    expect(parseFriendVisibleStates('pass')).toBeNull()
    expect(parseFriendVisibleStates({ pass: true })).toBeNull()
    expect(parseFriendVisibleStates([])).toBeNull()
    expect(parseFriendVisibleStates([3, 'blocked', 'rejected'])).toBeNull()
  })

  it('friends 缺失时与改动前行为一致：默认 [pass, expired]', () => {
    const config = parseThemeConfig({})
    expect(config.friends.visibleStates).toEqual(['pass', 'expired'])
    expect(config.friends.announcement).toBeNull()
    expect(DEFAULT_FRIEND_VISIBLE_STATES).toEqual(['pass', 'expired'])
    expect(DEFAULT_THEME_CONFIG.friends.visibleStates).toEqual(['pass', 'expired'])
  })

  it('friends 段里的非法值不会污染其它字段', () => {
    const config = parseThemeConfig({
      friends: { announcement: 42, visibleStates: ['nope'] },
      footer: { since: 2021 },
    })
    expect(config.friends).toEqual({ announcement: null, visibleStates: ['pass', 'expired'] })
    expect(config.footer.since).toBe(2021)
  })

  it('friends 整段不是对象时按未配置处理', () => {
    for (const value of [null, 'announcement', 3, []]) {
      expect(parseFriends(value, DEFAULT_THEME_CONFIG.friends)).toEqual({
        announcement: null,
        visibleStates: ['pass', 'expired'],
      })
    }
  })
})

/** core `/links/all` 的一行；state 用真实编码，hide 缺省即未隐藏 */
function row(id: string, state: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    name: `站点 ${id}`,
    url: `https://example.com/${id}`,
    state,
    ...extra,
  }
}

const ROWS = [
  row('pass', 0),
  row('pass-hidden', 0, { hide: true }),
  row('pending', 1),
  row('expired', 2),
  row('blocked', 3),
  row('rejected', 4),
  // 后端将来新增的状态码：白名单里没有对应名字，必须不出现
  row('future', 9),
]

function mockRows(rows: unknown[] = ROWS) {
  requestMock.mockResolvedValue({ data: rows })
}

async function collect(visibleStates: Parameters<typeof listFriendLinks>[0]) {
  const [links, expired] = await Promise.all([
    listFriendLinks(visibleStates),
    listExpiredFriendLinks(visibleStates),
  ])
  return { links: ids(links), expired: ids(expired) }
}

function ids(links: FriendLink[]): string[] {
  return links.map((link) => link.id)
}

describe('友链取数：按 visibleStates 白名单过滤', () => {
  it('默认白名单 = 改动前行为：主列表只有 pass，expired 单独一节', async () => {
    mockRows()
    const { links, expired } = await collect(DEFAULT_FRIEND_VISIBLE_STATES)
    expect(links).toEqual(['pass'])
    expect(expired).toEqual(['expired'])
  })

  it('写全三个字面名时 pending 也进主列表，expired 仍单开一节（不重复出现）', async () => {
    mockRows()
    const { links, expired } = await collect(['pass', 'pending', 'expired'])
    expect(links).toEqual(['pass', 'pending'])
    expect(expired).toEqual(['expired'])
  })

  it('只写 pending 时主列表只有审核中，过期段为空且不发请求', async () => {
    mockRows()
    const [links, expired] = [
      ids(await listFriendLinks(['pending'])),
      ids(await listExpiredFriendLinks(['pending'])),
    ]
    expect(links).toEqual(['pending'])
    expect(expired).toEqual([])
    // 主列表一次 + 过期段不请求 = 1
    expect(requestMock).toHaveBeenCalledTimes(1)
  })

  it('只写 expired 时主列表为空，过期段单列', async () => {
    mockRows()
    expect(await collect(['expired'])).toEqual({ links: [], expired: ['expired'] })
  })

  it('hide 永远优先：即使是 pass 且在白名单里也不展示', async () => {
    mockRows()
    const [links, expired] = [
      ids(await listFriendLinks(['pass', 'pending', 'expired'])),
      ids(await listExpiredFriendLinks(['pass', 'pending', 'expired'])),
    ]
    expect(links).not.toContain('pass-hidden')
    expect(expired).not.toContain('pass-hidden')
  })

  it('屏蔽 / 拒绝 / 未知 state 不展示：白名单里没有任何名字能表达它们', async () => {
    mockRows()
    const [links, expired] = [
      ids(await listFriendLinks(['pass', 'pending', 'expired'])),
      ids(await listExpiredFriendLinks(['pass', 'pending', 'expired'])),
    ]
    for (const hidden of ['blocked', 'rejected', 'future']) {
      expect(links).not.toContain(hidden)
      expect(expired).not.toContain(hidden)
    }
  })

  it('误配的非法状态名被丢弃后为空集合：一页都不显示，也不发请求', async () => {
    mockRows()
    // 类型上不可能出现，运行时来自不可信配置的反序列化结果
    const bogus = ['blocked', 'rejected'] as unknown as Parameters<typeof listFriendLinks>[0]
    expect(await listFriendLinks(bogus)).toEqual([])
    expect(await listExpiredFriendLinks(bogus)).toEqual([])
    expect(requestMock).not.toHaveBeenCalled()
  })

  it('字面名映射就是 core 的 0 / 1 / 2', () => {
    expect([...resolveFriendLinkStates(['pass', 'pending', 'expired'])]).toEqual([0, 1, 2])
    expect([...resolveFriendLinkStates(['expired'])]).toEqual([2])
    expect(resolveFriendLinkStates([]).size).toBe(0)
  })
})
