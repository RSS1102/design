// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ReadingSize } from '@/components/reading/reading-size'
import { readingSizeKey, readingSizeScript } from '@/lib/reading/size'
import { SRC, TOKENS } from './helpers/design-tokens'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  delete document.documentElement.dataset.readingSize
})

it('三档 A 图标依次增大，辅助技术读取对应的字号名称', () => {
  const view = render(<ReadingSize locale="zh-CN" />)
  for (const [index, name] of ['小号', '中号', '大号'].entries()) {
    const radio = view.getByRole('radio', { name })
    const icon = radio.closest('label')?.querySelector('svg')
    expect(icon?.getAttribute('aria-hidden')).toBe('true')
    expect(icon?.getAttribute('width')).toBe(String([14, 18, 22][index]))
  }
})

it('默认中号，切换后在下次页面首帧前恢复', () => {
  const view = render(<ReadingSize locale="zh-CN" />)
  expect(view.getByRole('radio', { name: '中号', checked: true })).toBeTruthy()
  fireEvent.click(view.getByRole('radio', { name: '大号' }))
  expect(localStorage.getItem(readingSizeKey)).toBe('large')
  expect(document.documentElement.dataset.readingSize).toBe('large')
  view.unmount()
  delete document.documentElement.dataset.readingSize
  new Function(readingSizeScript)()
  const next = render(<ReadingSize locale="en" />)
  expect(next.getByRole('radio', { name: 'Large', checked: true })).toBeTruthy()
})

it('拒绝异常偏好，存储被禁时仍能切换', () => {
  localStorage.setItem(readingSizeKey, 'huge')
  new Function(readingSizeScript)()
  expect(document.documentElement.dataset.readingSize).toBeUndefined()
  const deny = () => {
    throw new Error('denied')
  }
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(deny)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(deny)
  new Function(readingSizeScript)()
  const view = render(<ReadingSize locale="zh-CN" />)
  fireEvent.click(view.getByRole('radio', { name: '小号' }))
  expect(document.documentElement.dataset.readingSize).toBe('small')
})

it('文章独享阅读字号，日记和自定义页不启用', () => {
  const read = (path: string) => readFileSync(join(SRC, path), 'utf8')
  expect(read('app/posts/[category]/[slug]/page.tsx')).toContain('className="prose--article"')
  for (const path of ['app/notes/[nid]/page.tsx', 'app/[slug]/page.tsx']) {
    expect(read(path)).not.toMatch(/prose--article|<ReadingSize/)
  }
  const tokens = readFileSync(TOKENS, 'utf8')
  for (const [name, value] of Object.entries({
    sm: 0.9375,
    md: 1.0625,
    lg: 1.1875,
    'md-mobile': 1,
    'lg-mobile': 1.125,
  })) {
    expect(tokens).toContain(`--reading-size-${name}: ${value}rem;`)
  }
})
