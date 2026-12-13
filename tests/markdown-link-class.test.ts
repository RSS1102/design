import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderInline, renderMarkdown } from '@/lib/content/markdown'

/**
 * 正文链接的语义类（0.8 定案：装饰白名单）
 *
 * `.prose a.md-link` 才画那条双层下划线；相册、角标、锚点、提及、链接卡都不挂
 * 这个类，所以默认就是普通链接——不需要任何 `background: none` 豁免。
 *
 * 这里钉住的是**产出方契约**：哪些 `<a>` 该有 `md-link link-grow`、哪些不该有。
 * 样式侧的正确性由 `design-color-system.test.ts` 覆盖。
 */

const mdLinkCount = (html: string) => (html.match(/class="md-link link-grow"/g) ?? []).length

describe('正文文字链接获得 md-link', () => {
  it('普通行内链接', async () => {
    const { html } = await renderMarkdown('看 [这篇文章](https://example.com/a)。')
    expect(html).toContain('class="md-link link-grow"')
    expect(html).toContain('href="https://example.com/a"')
  })

  it('裸 URL（GFM autolink）也算文字链接', async () => {
    const { html } = await renderMarkdown('访问 https://example.com/b 看看')
    expect(html).toContain('class="md-link link-grow"')
    expect(html).toContain('href="https://example.com/b"')
  })

  it('带 title 的链接：class 与 title 同时存在', async () => {
    const { html } = await renderMarkdown('[示例](https://example.com/c "标题")')
    expect(html).toMatch(/class="md-link link-grow"[^>]*title="标题"/)
  })

  it('指向站内的相对链接同样归类', async () => {
    const { html } = await renderMarkdown('[关于](/about)')
    expect(html).toContain('class="md-link link-grow"')
    expect(html).toContain('href="/about"')
  })

  it('renderInline（摘要 / 公告）与正文同一套规则', () => {
    const html = renderInline('摘要里的 [链接](https://example.com/d)')
    expect(html).toContain('class="md-link link-grow"')
  })
})

describe('非文字链接不获得 md-link', () => {
  it('图片即链接（[![alt](img)](href)）不挂类', async () => {
    const { html } = await renderMarkdown('[![图片说明](https://img.example/x.webp)](https://example.com/e)')
    expect(html).toContain('<img')
    expect(mdLinkCount(html), '图片链接不该拿文字链接的下划线').toBe(0)
  })

  it('文字 + 图片混排的链接不挂类（整块是媒体点击区）', async () => {
    const { html } = await renderMarkdown(
      '[看看 ![预览](https://img.example/y.webp) 这个](https://example.com/f)',
    )
    expect(html).toContain('<img')
    expect(mdLinkCount(html)).toBe(0)
  })

  it('相册图片链接只有自己的类', async () => {
    const { html } = await renderMarkdown(
      ['::: gallery', '![图一](https://img.example/1.webp)', '![图二](https://img.example/2.webp)', ':::'].join(
        '\n',
      ),
    )
    expect(html).toContain('md-gallery__link')
    expect(mdLinkCount(html), '相册里的整图是点击区，不是文字链接').toBe(0)
  })

  it('标题锚点不挂类', async () => {
    const { html } = await renderMarkdown('## 一节')
    expect(html).toContain('class="heading-anchor"')
    expect(mdLinkCount(html)).toBe(0)
  })

  it('社交提及徽章不挂类', async () => {
    const { html } = await renderMarkdown('联系 [Innei]{GH@Innei} 谢谢')
    expect(html).toContain('md-mention')
    expect(mdLinkCount(html), '提及是徽章形态，不参与文字链接下划线').toBe(0)
  })

  it('脚注引用与回链不挂类', async () => {
    const { html } = await renderMarkdown(['正文[^1]', '', '[^1]: 脚注内容'].join('\n'))
    expect(html).toContain('footnote-ref')
    expect(mdLinkCount(html)).toBe(0)
  })

  it('危险协议不产出链接，更不会有类', async () => {
    const { html } = await renderMarkdown('[点我](javascript:alert(1))')
    expect(html).not.toContain('<a')
    expect(mdLinkCount(html)).toBe(0)
  })
})

describe('md-link 只是样式类，不是安全边界', () => {
  it('作者手写同名 class 不会被当作可信标记（sanitize 只保留 class 字符串）', async () => {
    // 手写 <a class="md-link link-grow"> 会保留类名（class 属性在 sanitize 白名单里），
    // 但它没有任何特权：不产生额外结构、不影响 JS 行为。这里记录这一事实，
    // 防止后人误以为它是可信类型标记而依赖它做安全判断。
    const { html } = await renderMarkdown('<a class="md-link link-grow" href="https://example.com/g">手写</a>')
    expect(html).toContain('href="https://example.com/g"')
  })
})

/**
 * .link-grow 的站点级消费者（0.8 定案：阅读语境判据三问）
 *
 * 判据：是内容的一部分吗？用户在探索信息吗？文字本身是主要交互对象吗？
 * 全「是」才挂：正文链接（renderer 赋予，上面已覆盖）、文章 tag、版权 CC。
 * RSS / 友链是功能入口，不挂——用源码断言钉住这个「负空间」。
 */
describe('link-grow 的消费边界（tag / CC 挂，RSS / 友链不挂）', () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

  it('文章 tag 挂 link-grow（内容的分类延伸）', () => {
    const page = read('src/app/posts/[category]/[slug]/page.tsx')
    expect(page).toMatch(/className="link-grow[^"]*"/)
  })

  it('版权 CC 链接挂 link-grow（许可条款的阅读延伸）', () => {
    const copyright = read('src/components/reading/article-copyright.tsx')
    expect(copyright).toMatch(/className="article-info__link link-grow"/)
  })

  it('订阅 RSS 链接不挂 link-grow（功能入口，保持变色反馈）', () => {
    const modal = read('src/components/ui/subscribe-modal.tsx')
    expect(modal).not.toContain('link-grow')
  })

  it('友链申请页链接不挂 link-grow（外部资源入口）', () => {
    const app = read('src/features/friends/friend-application.tsx')
    expect(app).not.toContain('link-grow')
  })
})
