import { describe, expect, it } from 'vitest'
import type { EnrichmentResult } from '@/lib/content/link-card'
import { linkCardVariant, pickEnrichment } from '@/lib/content/link-card'
import { renderMarkdown } from '@/lib/content/markdown'

const REPO_URL = 'https://github.com/mx-space/core'

function enrichmentsOf(...entries: EnrichmentResult[]): ReadonlyMap<string, EnrichmentResult> {
  return new Map(entries.map((entry) => [entry.url, entry]))
}

const repo: EnrichmentResult = {
  title: 'mx-space/core',
  description: 'Mix Space 核心服务',
  url: REPO_URL,
  category: 'github',
  subtype: 'repo',
  thumbnailImage: { url: 'https://a.test/avatar.png', alt: 'mx-space' },
  attributes: [
    { key: 'stars', value: 1284, label: 'Stars' },
    { key: 'forks', value: 87, label: 'Forks' },
    { key: 'language', value: 'TypeScript', label: 'Language' },
    { key: 'license', value: 'AGPL-3.0', label: 'License' },
  ],
}

describe('链接卡片：触发判定', () => {
  it('独占一段的裸链接 + 有数据 -> 出卡片', async () => {
    const { html } = await renderMarkdown(REPO_URL, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).toContain('class="md-link-card md-link-card--github"')
    expect(html).toContain('href="https://github.com/mx-space/core"')
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toContain('mx-space')
  })

  it('段落里只有一条链接（带文字也算）-> 出卡片，与 Shiro / core 同判据', async () => {
    const { html } = await renderMarkdown(`[看这里](${REPO_URL})`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).toContain('md-link-card')
  })

  it('句中的裸链接不出卡片', async () => {
    const { html } = await renderMarkdown(`前一句。${REPO_URL} 后一句。`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).not.toContain('md-link-card')
  })

  it('有数据但段落里还有第二段内容时不出卡片', async () => {
    const { html } = await renderMarkdown(`${REPO_URL}\n第二行文字`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).not.toContain('md-link-card')
  })

  it('开了卡片但这条没解析出来 -> 占位卡，并在卡里写明失败（不弹 toast）', async () => {
    // 表里另有一条数据，代表本站确实开了 enrichment
    const { html } = await renderMarkdown(REPO_URL, undefined, {
      enrichments: enrichmentsOf({ ...repo, url: 'https://github.com/other/repo' }),
    })

    expect(html).toContain('md-link-card md-link-card--missing')
    expect(html).toContain(`href="${REPO_URL}"`)
    expect(html).toContain('md-link-card__notice')
    expect(html).toContain('API 存在问题稍后打开也许就能够看到呢～')
    // 骨架条是占位形状，不是加载动画；也不该出现 toast 容器
    expect(html).toContain('md-link-card__skeleton-bar')
    expect(html).not.toContain('sonner')
  })

  it('整张表是空的（本站没开卡片）-> 保持普通链接，不整篇报错', async () => {
    const withEmpty = await renderMarkdown(REPO_URL, undefined, { enrichments: new Map() })
    const without = await renderMarkdown(REPO_URL)

    expect(withEmpty.html).not.toContain('md-link-card')
    // 退化成普通文字链接：带 md-link 语义类（装饰白名单，0.8 定案）
    expect(withEmpty.html).toMatch(
      new RegExp(`<a\\b[^>]*class="md-link link-grow"[^>]*href="${REPO_URL}"[^>]*target="_blank"`),
    )
    expect(withEmpty.html).toBe(without.html)
  })

  it('空表与不传渲染结果一致', async () => {
    const withEmpty = await renderMarkdown(REPO_URL, undefined, { enrichments: new Map() })
    const without = await renderMarkdown(REPO_URL)

    expect(withEmpty.html).toBe(without.html)
  })

  it('危险协议不产出卡片', async () => {
    const { html } = await renderMarkdown('javascript:alert(1)', undefined, {
      enrichments: new Map([['javascript:alert(1)', { ...repo, url: 'javascript:alert(1)' }]]),
    })

    expect(html).not.toContain('md-link-card')
  })
})

describe('链接卡片：版式分层', () => {
  it('self 走默认档：同样是有边框的标准卡，没图就不出图位', async () => {
    const post: EnrichmentResult = {
      title: '链接卡片：让独占一段的裸链接长出骨架',
      url: 'https://example.com/posts/2026/link-card',
      category: 'self',
      subtype: 'post',
      description: '站内相关阅读也是一张卡',
    }

    const { html } = await renderMarkdown('https://example.com/posts/2026/link-card', undefined, {
      enrichments: enrichmentsOf(post),
    })

    expect(html).toContain('class="md-link-card"')
    expect(html).toContain('md-link-card__desc')
    expect(html).not.toContain('md-link-card__thumb')
  })

  // 上游给 self 的通用 attributes 会被填成 `Type: Post`，Shiro 的 self 插件
  // 只有 title / desc / image / color 四项，所以站内不渲染属性行。
  it('self 档不渲染属性行（对齐 Shiro 的 self 插件：只有 title / desc / image / color）', async () => {
    const post: EnrichmentResult = {
      title: '链接卡片：让独占一段的裸链接长出骨架',
      url: 'https://example.com/posts/2026/link-card',
      category: 'self',
      subtype: 'post',
      description: '站内相关阅读也是一张卡',
      attributes: [{ key: 'Type', value: 'Post', label: 'Type' }],
    }

    const { html } = await renderMarkdown('https://example.com/posts/2026/link-card', undefined, {
      enrichments: enrichmentsOf(post),
    })

    expect(html).toContain('class="md-link-card"')
    expect(html).not.toContain('md-link-card__meta')
    expect(html).not.toContain('Type')
  })

  it('poster 变体：竖图 + 摘要', async () => {
    const movie: EnrichmentResult = {
      title: '沙丘 2',
      description: '2024',
      url: 'https://www.themoviedb.org/movie/693134-dune-part-two',
      category: 'media',
      subtype: 'movie',
      previewImage: { url: 'https://a.test/poster.webp', alt: '海报' },
      attributes: [{ key: 'rating', value: 8.2, label: 'Rating' }],
    }

    const { html } = await renderMarkdown(movie.url, undefined, {
      enrichments: enrichmentsOf(movie),
    })

    expect(html).toContain('md-link-card--media')
    expect(html).toContain('md-link-card__thumb')
    expect(html).toContain('md-link-card__desc')
    expect(html).toContain('md-link-card__meta')
    expect(html).toContain('Rating')
    expect(html).toContain('8.2')
  })

  it('标题 + 摘要 + 属性行 + 图：不渲染 kicker / 旧 stat 类', async () => {
    const { html } = await renderMarkdown(REPO_URL, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).toContain('md-link-card__title')
    expect(html).toContain('md-link-card__desc')
    expect(html).toContain('md-link-card__meta')
    expect(html).toContain('md-link-card__thumb')
    expect(html).not.toContain('md-link-card__kind')
    expect(html).not.toContain('md-link-card__stat')
  })
})

describe('链接卡片：provider 属性行', () => {
  async function htmlFor(data: EnrichmentResult): Promise<string> {
    const { html } = await renderMarkdown(data.url, undefined, {
      enrichments: enrichmentsOf(data),
    })
    return html
  }

  it('github/repo：修饰类 + Stars / Forks / Language / License，label 来自数据', async () => {
    const html = await htmlFor(repo)

    expect(html).toContain('class="md-link-card md-link-card--github"')
    expect(html).toContain('md-link-card__meta')
    expect(html).toContain('md-link-card__meta-item')
    expect(html).toContain('md-link-card__meta-label')
    expect(html).toContain('md-link-card__meta-value')
    for (const value of [
      'Stars',
      '1284',
      'Forks',
      '87',
      'Language',
      'TypeScript',
      'License',
      'AGPL-3.0',
    ]) {
      expect(html).toContain(value)
    }
    expect(html.match(/md-link-card__meta-item/g)).toHaveLength(4)
  })

  it('github/issue 与 github/pr：State / Number / Comments 等属性行', async () => {
    const issue = await htmlFor({
      title: 'enrichment module',
      url: 'https://github.com/mx-space/core/issues/2689',
      category: 'github',
      subtype: 'issue',
      attributes: [
        { key: 'state', value: 'closed', label: 'State' },
        { key: 'number', value: 2689, label: 'Number' },
        { key: 'comments', value: 12, label: 'Comments' },
      ],
    })

    expect(issue).toContain('md-link-card--github')
    expect(issue).toContain('md-link-card__meta')
    for (const value of ['State', 'closed', 'Number', '2689', 'Comments', '12']) {
      expect(issue).toContain(value)
    }

    const pr = await htmlFor({
      title: 'feat: link-card provider',
      url: 'https://github.com/mx-space/core/pull/2690',
      category: 'github',
      subtype: 'pr',
      attributes: [
        { key: 'state', value: true, label: 'Merged' },
        { key: 'number', value: 2690, label: 'Number' },
      ],
    })

    expect(pr).toContain('md-link-card--github')
    expect(pr).toContain('md-link-card__meta')
    expect(pr).toContain('Merged')
    expect(pr).toContain('>true<')
    expect(pr).toContain('2690')
  })

  it('media/movie 与 media/tv：摘要不截断 + Rating / Votes 属性行', async () => {
    const movie = await htmlFor({
      title: '沙丘 2',
      description: 'Denis Villeneuve · 2024\n一部关于沙漠与命运的史诗。',
      url: 'https://www.themoviedb.org/movie/693134-dune-part-two',
      category: 'media',
      subtype: 'movie',
      previewImage: { url: 'https://a.test/poster.webp', alt: '海报' },
      attributes: [
        { key: 'rating', value: 8.2, label: 'Rating' },
        { key: 'votes', value: 5432, label: 'Votes' },
      ],
    })

    expect(movie).toContain('class="md-link-card md-link-card--media"')
    expect(movie).toContain('md-link-card__meta')
    expect(movie).toContain('Rating')
    expect(movie).toContain('8.2')
    expect(movie).toContain('Votes')
    expect(movie).toContain('5432')
    // 摘要原样进入 HTML，截断与换行由 CSS 的 line-clamp 接管
    expect(movie).toContain('Denis Villeneuve · 2024\n一部关于沙漠与命运的史诗。')

    const tv = await htmlFor({
      title: '沙丘：预言',
      url: 'https://www.themoviedb.org/tv/1234-dune-prophecy',
      category: 'media',
      subtype: 'tv',
      attributes: [{ key: 'rating', value: 7.5, label: 'Rating' }],
    })

    expect(tv).toContain('md-link-card--media')
    expect(tv).toContain('md-link-card__meta')
    expect(tv).toContain('7.5')
  })

  it('academic/paper：Author 属性行', async () => {
    const html = await htmlFor({
      title: 'A Survey of Link Preview Systems',
      url: 'https://arxiv.org/abs/2405.00001',
      category: 'academic',
      subtype: 'paper',
      attributes: [
        { key: 'author', value: 'Innei et al.', label: 'Author' },
        { key: 'year', value: 2024, label: 'Year' },
      ],
    })

    expect(html).toContain('class="md-link-card md-link-card--academic"')
    expect(html).toContain('md-link-card__meta')
    expect(html).toContain('Author')
    expect(html).toContain('Innei et al.')
    expect(html).toContain('2024')
  })

  it('属性行最多四项，percent 补 %，rating 保持原值，label 缺失退回 key', async () => {
    const html = await htmlFor({
      title: 'metrics',
      url: 'https://example.com/metrics',
      category: 'web',
      attributes: [
        { key: 'accuracy', value: 98.5, label: 'Accuracy', format: 'percent' },
        { key: 'rating', value: 4.5, label: 'Rating', format: 'rating' },
        { key: 'uptime', value: 99, label: 'Uptime', format: 'percent' },
        { key: 'flag', value: false },
        { key: 'overflow', value: 'never' },
      ],
    })

    expect(html.match(/md-link-card__meta-item/g)).toHaveLength(4)
    expect(html).toContain('98.5%')
    expect(html).toContain('4.5')
    expect(html).not.toContain('4.5%')
    expect(html).toContain('99%')
    expect(html).toContain('>false<')
    expect(html).not.toContain('never')
    // label 缺失时显示 key 原文
    expect(html).toContain('>flag<')
  })

  it('属性 key / label / value 都转义，不信任上游数据', async () => {
    const html = await htmlFor({
      title: 'xss',
      url: 'https://example.com/xss',
      category: 'github',
      subtype: 'repo',
      attributes: [
        // label 留空 -> 退回 key，顺带验证 key 也是纯文本转义
        {
          key: '<b>key</b>',
          value: '<img src=x onerror=alert(1)>',
        },
        {
          key: 'stars',
          value: '" onclick="alert(1)',
          label: '<b>bold</b>',
        },
      ],
    })

    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('<b>bold</b>')
    expect(html).not.toContain('onclick="alert(1)"')
    expect(html).toContain('&lt;b&gt;key&lt;/b&gt;')
    expect(html).toContain('&lt;b&gt;bold&lt;/b&gt;')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    // 引号落在文本节点里，清洗后仍是文字，不会变成属性
    expect(html).toContain('<span class="md-link-card__meta-value">" onclick="alert(1)</span>')
  })
})

describe('链接卡片：数据整形', () => {
  it('键按原文命中；尾斜杠差异也能兜底命中', () => {
    const map = enrichmentsOf(repo)
    expect(pickEnrichment(map, REPO_URL)).toBe(repo)
    expect(pickEnrichment(map, `${REPO_URL}/`)).toBe(repo)
    expect(pickEnrichment(map, 'https://github.com/other/repo')).toBeUndefined()
    expect(pickEnrichment(undefined, REPO_URL)).toBeUndefined()
  })

  it('变体映射只看 category + subtype，不看 URL', () => {
    expect(linkCardVariant({ title: 't', url: 'u', category: 'self' })).toBe('default')
    expect(linkCardVariant({ title: 't', url: 'u', category: 'github', subtype: 'repo' })).toBe(
      'github',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'github', subtype: 'issue' })).toBe(
      'github',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'github', subtype: 'pr' })).toBe(
      'github',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'media', subtype: 'movie' })).toBe(
      'media',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'media', subtype: 'tv' })).toBe(
      'media',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'media', subtype: 'music' })).toBe(
      'default',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'academic', subtype: 'paper' })).toBe(
      'academic',
    )
    expect(linkCardVariant({ title: 't', url: 'u', category: 'academic' })).toBe('default')
    expect(linkCardVariant({ title: 't', url: 'u', category: 'web' })).toBe('default')
  })
})

describe('链接卡片：脚注引用处（对齐 Kami）', () => {
  it('正文引用了一条「整条就是链接」的脚注 -> 卡片出现在引用段之后', async () => {
    const { html } = await renderMarkdown(
      `稳定版：v25.8 ^[见 1][^1]\n\n[^1]: ${REPO_URL}`,
      undefined,
      {
        enrichments: enrichmentsOf(repo),
      },
    )

    const para = html.indexOf('<p>稳定版')
    const card = html.indexOf('md-link-card')
    const footnotes = html.indexOf('footnotes__list')

    expect(para).toBeGreaterThanOrEqual(0)
    expect(card).toBeGreaterThan(para)
    // 卡片在正文里，不在文末脚注列表里
    expect(card).toBeLessThan(footnotes)
  })

  it('脚注里那条链接本身不出卡（列表保持链接）', async () => {
    const { html } = await renderMarkdown(`正文[^1]。\n\n[^1]: ${REPO_URL}`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    const list = html.slice(html.indexOf('footnotes__list'))
    expect(list).not.toContain('md-link-card')
  })

  it('定义不是「整条一条链接」时不出卡', async () => {
    const { html } = await renderMarkdown(`正文[^1]。\n\n[^1]: 参考 ${REPO_URL} 一文`, undefined, {
      enrichments: enrichmentsOf(repo),
    })

    expect(html).not.toContain('md-link-card')
  })
})
