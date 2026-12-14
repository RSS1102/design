// @vitest-environment jsdom
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ArticleRow } from '@/features/articles'
import type { Article } from '@/lib/api'
import { SRC, stripCssComments, themeValues } from './helpers/design-tokens'

afterEach(cleanup)

const read = (path: string) => readFileSync(join(SRC, path), 'utf8')
const css = stripCssComments(read('design-system/styles/reading-fonts.css'))
const assets = join(SRC, 'assets/fonts/zhuque-fangsong')
const manifest = JSON.parse(readFileSync(join(assets, 'manifest.json'), 'utf8')) as {
  codePoints: number
  files: Array<{ name: string; bytes: number; sha256: string; unicodeRange: string }>
}

describe('朱雀阅读字体：资源完整性与缺字回退', () => {
  it('分片与 CSS、manifest 一致，保持完整且互不重叠的编码覆盖', () => {
    expect(css).not.toMatch(/https?:\/\//)
    const faces = css.split('@font-face').slice(1)
    expect(faces).toHaveLength(manifest.files.length)
    expect(
      readdirSync(assets)
        .filter((name) => name.endsWith('.woff2'))
        .sort(),
    ).toEqual(manifest.files.map((file) => file.name).sort())
    const seen = new Set<number>()
    for (const [index, file] of manifest.files.entries()) {
      const bytes = readFileSync(join(assets, file.name))
      expect(bytes.subarray(0, 4).toString()).toBe('wOF2')
      expect(bytes.length).toBe(file.bytes)
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(file.sha256)
      expect(faces[index]).toContain(file.name)
      expect(faces[index]).toContain("font-family: 'Zhuque Fangsong'")
      expect(faces[index]).toContain('font-weight: 400;')
      expect(faces[index]).toContain('font-display: swap;')
      const ranges = faces[index].match(/unicode-range:([^;]+);/)?.[1].replace(/\s/g, '')
      expect(ranges).toBe(file.unicodeRange.replace(/\s/g, ''))
      for (const range of file.unicodeRange.split(',')) {
        const bounds = range.trim().replace('U+', '').split('-')
        const start = Number.parseInt(bounds[0], 16)
        const end = Number.parseInt(bounds.at(-1)!, 16)
        for (let code = start; code <= end; code++) {
          expect(seen.has(code), `重复码位 ${code.toString(16)}`).toBe(false)
          seen.add(code)
        }
      }
    }
    expect(seen.size).toBe(manifest.codePoints)
    for (const char of '朱雀仿宋文章正文首页摘要，。！？“”Aa0123') {
      expect(seen.has(char.codePointAt(0)!)).toBe(true)
    }
    expect(read('assets/fonts/LICENSE-OFL-ZhuqueFangsong.txt')).toContain(
      'SIL OPEN FONT LICENSE Version 1.1',
    )
    const stack = themeValues().get('--font-reading')!
    expect(stack).toMatch(/^'Zhuque Fangsong',\s*'Noto Serif SC'/)
    expect(stack).toMatch(/serif$/)
  })

  it('仅文章显式启用，标题、强调与代码保留独立字体', () => {
    expect(read('app/posts/[category]/[slug]/page.tsx')).toContain('className="prose--article"')
    for (const page of ['app/notes/[nid]/page.tsx', 'app/[slug]/page.tsx']) {
      expect(read(page)).not.toContain('prose--article')
    }
    const prose = stripCssComments(read('design-system/styles/prose.css'))
    expect(prose).toMatch(/\.prose--article\s*\{\s*font-family: var\(--font-reading\)/)
    expect(prose).toMatch(
      /\.prose\.prose--article blockquote\s*\{\s*font-family: var\(--font-reading\)/,
    )
    expect(prose).toMatch(/\.prose :is\(h1[^}]+font-family: var\(--font-sans\)/)
    expect(prose).toMatch(/\.prose--article\s+:is\(strong,[^}]+font-family: var\(--font-sans\)/)
    expect(prose).toMatch(/\.prose code\s*\{\s*font-family: var\(--font-code\)/)
    expect(read('app/layout.tsx')).toContain("import '@/design-system/styles/reading-fonts.css'")
  })
})

describe('首页摘要：真实数据、空值与作用域', () => {
  const article: Article = {
    id: 'font-preview',
    title: '字体标题保持无衬线',
    slug: 'font-preview',
    summary: '这是真实的作者摘要。',
    text: '不应拿正文代替摘要。',
    category: { id: 'essay', name: '随笔', slug: 'essay' },
    tags: [],
    createdAt: '2026-12-14T00:00:00.000Z',
    readCount: null,
    cover: null,
    modifiedAt: null,
    likeCount: null,
    commentCount: null,
    isPinned: false,
  }

  it('首页显示一行阅读字体摘要，保留标题与日期字体', () => {
    const { container } = render(<ArticleRow article={article} timeZone="UTC" minimal />)
    const summary = container.querySelector('[data-excerpt="summary"]')!
    expect(summary.textContent).toBe(article.summary)
    expect(summary.classList.contains('font-reading')).toBe(true)
    expect(summary.classList.contains('line-clamp-1')).toBe(true)
    expect(container.querySelector('h3')?.classList.contains('font-sans')).toBe(true)
    expect(container.querySelector('time')).not.toBeNull()
    expect(container.querySelector('[data-excerpt="text"]')).toBeNull()
  })

  it.each([null, '', '  '])('首页空摘要 %j 不渲染占位，也不取正文替代', (summary) => {
    const { container } = render(
      <ArticleRow article={{ ...article, summary }} timeZone="UTC" minimal />,
    )
    expect(container.querySelector('[data-excerpt]')).toBeNull()
  })

  it('其他列表摘要不跟随首页字体变更', () => {
    const { container } = render(<ArticleRow article={article} timeZone="UTC" />)
    expect(container.querySelector('[data-excerpt="summary"]')?.className).not.toContain(
      'font-reading',
    )
  })
})
