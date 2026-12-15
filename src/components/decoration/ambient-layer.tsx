'use client'

import { useEffect, useRef, useState } from 'react'
import { AmbientEngine } from './ambient-engine'
import { getAmbientEffect } from './effects'
import type { Particle } from './ambient-types'

/**
 * AmbientLayer —— 环境装饰的统一挂载点
 *
 * 职责边界：
 *   - 创建画布、维护引擎生命周期、响应尺寸 / 可见性 / 减少动效偏好。
 *   - 不认识雪花怎么画：一切交给注册表里的 Effect。
 *
 * 层级：作为 `.site-shell` 的第一个子元素，`position: fixed` +
 * `z-index: -1`。`.site-shell` 有 `z-index: var(--z-base)` + `relative`，
 * 自身形成层叠上下文——负 z-index 画在该上下文的最底层，也就是
 * 「body 纸色背景之上、所有在流正文与交互层之下」。不需要新增 token。
 *
 * 默认克制：只在 snippet 显式开启时由 layout 挂载（`theme.ambient.enabled`），
 * reduced-motion 下不启动动画；页面切后台时暂停 rAF。
 */

export interface AmbientLayerProps {
  /** 效果键（snippet `ambient.effect`），默认 snow */
  effect?: string
}

export function AmbientLayer({ effect = 'snow' }: AmbientLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // reduced-motion 在运行期可能变化；用它驱动「是否启动引擎」
  const [reduced, setReduced] = useState(false)

  // 初始值只在挂载时读一次：SSR 与首帧都用「不减弱」，
  // effect 里立即用真实值校正，避免闪烁由 React 状态而不是 CSS 承担
  useEffect(() => {
    const canvas = canvasRef.current
    const effectImpl = getAmbientEffect(effect)
    // 未注册的效果键：不建引擎、不启动动画（layout 已挡住 null，
    // 这里是组件被直接使用时的第二道防线）
    if (!canvas || !effectImpl) return
    const engine = new AmbientEngine(canvas, {
      effect: effectImpl,
      // 主题跟随 `data-theme`：防闪脚本在 <html> 上维护这个属性
      getTheme: () =>
        document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    })

    if (engine.prefersReducedMotion()) {
      setReduced(true)
    }

    const resize = () => {
      engine.resize(window.innerWidth, window.innerHeight)
    }
    resize()

    const startIfEligible = () => {
      if (!document.hidden && !engine.prefersReducedMotion()) engine.start()
    }
    startIfEligible()

    const onVisibility = () => {
      if (document.hidden) engine.stop()
      else startIfEligible()
    }
    const onResize = () => resize()

    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVisibility)
    const offMotion = engine.onReducedMotionChange((isReduced) => {
      setReduced(isReduced)
      if (isReduced) engine.stop()
      else startIfEligible()
    })

    return () => {
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      offMotion()
      engine.dispose()
    }
  }, [effect])

  // 未注册的效果键：连画布都不输出（不创建 Canvas、零客户端开销）。
  // reduced-motion 用户：画布留在 DOM（结构不变），但引擎不启动、不绘制
  if (!getAmbientEffect(effect)) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[-1] h-full w-full"
      style={reduced ? { display: 'none' } : undefined}
    />
  )
}

/* 让粒子类型在组件文件里可见（引擎与效果共用），避免消费方误引用内部类型 */
export type { Particle }