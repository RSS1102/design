// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'zh-CN' }))

import { PageLoading } from '@/components/ui/page-loading'
import { PageLoadingArticles } from '@/components/ui/page-loading-articles'

afterEach(cleanup)

const APP = join(process.cwd(), 'src', 'app')

/**
 * 骨架屏契约测试。测的是「形状决定不被静默搞错」：
 *
 *   - 每个挂了 loading.tsx 的路由都指向不会 404 语义冲突的位置——
 *     **详情页（posts/[category]/[slug]、notes/[nid]）必须没有 loading.tsx**，
 *     否则硬 404 会退化成软 404（见 page-loading.tsx 顶部注释）；
 *   - 骨架保持唯一视觉体系：`--surface-sunk` + `animate-pulse` + `aria-busy`，
 *     不出现第二种骨架语言（spinner、第二套颜色）；
 *   - 变体与真实页面结构的对应关系：文章列表是两栏（18rem 侧栏），
 *     专栏是年份分节（年份线 + 左轨），这些栅格值抄错不会报错但会造成跳变。
 */
describe('骨架屏视觉契约', () => {
  it('PageLoading 各变体只使用 --surface-sunk + animate-pulse + aria-busy', async () => {
    for (const variant of ['rows', 'rows-excerpt', 'timeline', 'timeline-years'] as const) {
      cleanup()
      const { container } = render(await PageLoading({ variant }))
      const stage = container.querySelector('[aria-busy="true"]')
      expect(stage, `${variant} 应有 aria-busy 容器`).not.toBeNull()
      expect(stage!.className).toContain('animate-pulse')
      const blocks = stage!.querySelectorAll('div')
      expect(blocks.length).toBeGreaterThan(0)
      for (const block of blocks) {
        const cls = block.className
        if (cls.includes('bg-[')) {
          expect(cls, `${variant} 出现非 surface-sunk 的色块`).toContain('surface-sunk')
        }
        expect(cls.includes('animate-spin'), '骨架不应出现 spinner').toBe(false)
      }
    }
  })

  it('PageLoadingArticles 保留两栏栅格与 18rem 侧栏，且不用 spinner', async () => {
    const { container } = render(await PageLoadingArticles())
    const html = container.innerHTML
    expect(html).toContain('lg:grid-cols-[minmax(0,1fr)_18rem]')
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain('animate-spin')
    expect(html).not.toContain('bg-[var(--surface-raised)]')
    const sunk = container.querySelectorAll('.bg-\\[var\\(--surface-sunk\\)\\]')
    expect(sunk.length).toBeGreaterThan(5)
  })
})

describe('loading.tsx 挂载契约', () => {
  const hasLoading = (rel: string) => {
    try {
      readFileSync(join(APP, rel, 'loading.tsx'), 'utf8')
      return true
    } catch {
      return false
    }
  }

  it('列表页都挂了对应骨架', () => {
    expect(hasLoading('posts'), '/posts 应有 loading.tsx').toBe(true)
    expect(hasLoading('tags/[tag]'), '/tags/[tag] 应有 loading.tsx').toBe(true)
    expect(hasLoading('categories/[slug]'), '/categories/[slug] 应有 loading.tsx').toBe(true)
    expect(hasLoading('notes/series/[slug]'), '/notes/series/[slug] 应有 loading.tsx').toBe(true)
  })

  it('文章与日记详情页不挂 loading.tsx（保硬 404）', () => {
    expect(hasLoading('posts/[category]/[slug]'), '文章详情不得有 loading.tsx').toBe(false)
    expect(hasLoading('notes/[nid]'), '日记详情不得有 loading.tsx').toBe(false)
  })

  it('各 loading.tsx 指向的骨架变体正确', () => {
    const posts = readFileSync(join(APP, 'posts', 'loading.tsx'), 'utf8')
    expect(posts).toContain('PageLoadingArticles')

    const tag = readFileSync(join(APP, 'tags', '[tag]', 'loading.tsx'), 'utf8')
    expect(tag).toMatch(/<PageLoading\s*\/>/)

    const category = readFileSync(join(APP, 'categories', '[slug]', 'loading.tsx'), 'utf8')
    expect(category).toContain('variant="rows-excerpt"')

    const series = readFileSync(join(APP, 'notes', 'series', '[slug]', 'loading.tsx'), 'utf8')
    expect(series).toContain('variant="timeline-years"')
  })
})

describe('骨架栅格与真实页面一致', () => {
  it('专栏骨架的年份分节间距与 series 页相同', async () => {
    const { container } = render(await PageLoading({ variant: 'timeline-years' }))
    const html = container.innerHTML
    // 首年 mt-4、其后 spacing-section，与 series/[slug]/page.tsx 的分节写法一致
    expect(html).toContain('mt-[var(--spacing-section)]')
    expect(html).toContain('mt-12')
    expect(html).toContain('gap-12')
    // 左轨宽度与 index-grid 的天轨一致
    expect(html).toContain('sm:grid-cols-[3.75rem_1fr]')
  })

  it('rows-excerpt 的行节奏与 ArticleRow withExcerpt 对齐', () => {
    const source = readFileSync(
      join(process.cwd(), 'src', 'components', 'ui', 'page-loading.tsx'),
      'utf8',
    )
    // 真实行是「标题 rowtitle → 摘要 text-small → 元信息 meta」，组内 mt-3
    const excerptBlock = source.slice(source.indexOf('excerpt ?'), source.indexOf(') : ('))
    expect(excerptBlock).toContain('h-5')
    expect(excerptBlock).toContain('h-3')
    expect(source).toContain('space-y-3')
  })
})
