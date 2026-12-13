// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CoverImage } from '@/components/ui/cover-image'

/**
 * CoverImage 的失败兜底
 *
 * 钉三件事：
 * 1. 不传 fallback 时行为不变（还是那个 <img>，不做静默替换）；
 * 2. 传了 fallback，onError 之后换成兜底节点，且外层容器沿用调用点的
 *    className —— 宽高比/圆角不塌；
 * 3. 失败状态记的是「哪个 src 挂了」，换图之后自动作废，不会拿旧兜底顶新图。
 */

afterEach(() => {
  cleanup()
})

describe('CoverImage：不传 fallback 保持原行为', () => {
  it('渲染原生 img，不挂 onError', () => {
    const { container } = render(<CoverImage src="https://cdn.test/a.jpg" alt="封面" />)
    const img = container.querySelector('img')
    expect(img).not.toBeNull()
    expect(img?.getAttribute('src')).toBe('https://cdn.test/a.jpg')
    // 没有兜底就没有替换逻辑，浏览器自己画破图
    fireEvent.error(img!)
    expect(container.querySelector('img')).not.toBeNull()
  })
})

describe('CoverImage：传 fallback 时换节点', () => {
  it('加载失败后换成兜底内容，容器 class 保留', () => {
    const { container } = render(
      <CoverImage
        src="https://cdn.test/404.jpg"
        alt=""
        className="aspect-[16/9] w-full rounded-[4px]"
        fallback={<span data-testid="fb">兜底</span>}
      />,
    )
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    const box = container.firstElementChild as HTMLElement
    expect(box.getAttribute('class')).toContain('aspect-[16/9]')
    expect(box.getAttribute('class')).toContain('rounded-[4px]')
    expect(screen.getByTestId('fb').textContent).toBe('兜底')
  })

  it('有 alt 的图失败后仍是可读的 img 角色，装饰图则完全隐藏', () => {
    const { container, unmount } = render(
      <CoverImage src="https://cdn.test/404.jpg" alt="文章封面" fallback={<span />} />,
    )
    fireEvent.error(container.querySelector('img')!)
    expect(screen.getByRole('img', { name: '文章封面' })).not.toBeNull()
    unmount()

    const deco = render(
      <CoverImage src="https://cdn.test/404.jpg" alt="" fallback={<span />} />,
    )
    fireEvent.error(deco.container.querySelector('img')!)
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('换 src 后重新尝试加载，不沿用上一张的失败状态', () => {
    const { container, rerender } = render(
      <CoverImage src="https://cdn.test/old.jpg" alt="" fallback={<span data-testid="fb" />} />,
    )
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()

    rerender(
      <CoverImage src="https://cdn.test/new.jpg" alt="" fallback={<span data-testid="fb" />} />,
    )
    const img = container.querySelector('img')
    expect(img).not.toBeNull()
    expect(img?.getAttribute('src')).toBe('https://cdn.test/new.jpg')
  })
})
