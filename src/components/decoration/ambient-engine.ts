import type { AmbientEffect, Particle } from './ambient-types'

/**
 * Ambient 通用粒子引擎
 *
 * 只做五件事：粒子池初始化、逐帧推进、绘制调用、落屏回收、rAF 生命周期。
 * 不认识「雪」「叶」——它只把粒子交给注入的 Effect。
 *
 * 性能约束（第一版硬规则）：
 *   - 粒子对象只在 resize / 密度变化时增删，帧循环里零分配。
 *   - 每帧一次 clearRect + 逐粒子绘制；不做累积拖尾。
 *   - DPR 画布：backing store 按设备像素缩放，坐标始终是 CSS 像素。
 */

/** 粒子落出底部后的回收带：留出摆动余量再重置，避免边缘闪现 */
const RECYCLE_MARGIN = 40

export interface AmbientEngineOptions {
  /** 目标效果；引擎通过它拿密度 / 运动 / 绘制 */
  effect: AmbientEffect
  /** 主题色来源由效果内部决定；引擎只在每帧把当前主题传下去 */
  getTheme: () => 'light' | 'dark'
}

export class AmbientEngine {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly effect: AmbientEffect
  private readonly getTheme: AmbientEngineOptions['getTheme']
  private readonly particles: Particle[] = []
  private readonly reduceMotion: MediaQueryList | null
  private width = 0
  private height = 0
  private dpr = 1
  private rafId: number | null = null
  private running = false
  /** 上一帧的时间戳（ms）；暂停后重新计时，避免恢复瞬间的大 dt 跳变 */
  private lastTime: number | null = null

  constructor(canvas: HTMLCanvasElement, options: AmbientEngineOptions) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.effect = options.effect
    this.getTheme = options.getTheme
    // 运行期变化（用户中途打开「减弱动态效果」）也要响应，所以持有 MQL 监听
    this.reduceMotion =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
  }

  /** 用户偏好减弱动态效果：直接不启动，也不建粒子 */
  prefersReducedMotion(): boolean {
    return this.reduceMotion?.matches ?? false
  }

  /** 调整画布尺寸（CSS 像素）并按视口面积重算粒子数量 */
  resize(width: number, height: number): void {
    this.width = Math.max(0, width)
    this.height = Math.max(0, height)
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)

    this.canvas.width = Math.round(this.width * this.dpr)
    this.canvas.height = Math.round(this.height * this.dpr)
    this.ctx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)

    // 视口变矮时立刻回收已落出新底部的粒子，不等它慢慢飘出去
    // （否则窗口从 900px 缩到 500px，中部会短暂滞留一批看不见的粒子）
    for (const particle of this.particles) {
      if (particle.y > this.height + RECYCLE_MARGIN) {
        particle.y = Math.random() * (this.height + RECYCLE_MARGIN) - RECYCLE_MARGIN
      }
    }

    this.syncParticleCount()
  }

  /** 启动动画循环（幂等；已运行时无操作） */
  start(): void {
    if (this.running || this.width === 0 || this.height === 0) return
    this.running = true
    this.lastTime = null
    this.syncParticleCount()
    this.rafId = requestAnimationFrame((time) => this.frame(time))
  }

  /** 暂停动画循环：保留粒子状态，恢复时从原处继续 */
  stop(): void {
    this.running = false
    this.lastTime = null
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  /** 卸载：停动画即可；粒子池随引擎一起被 GC */
  dispose(): void {
    this.stop()
    this.particles.length = 0
  }

  /** 减少动态效果偏好变化时的回调注册（由层组件决定重启动画） */
  onReducedMotionChange(listener: (reduced: boolean) => void): () => void {
    const mql = this.reduceMotion
    if (!mql) return () => {}
    const handler = (event: MediaQueryListEvent) => listener(event.matches)
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }

  /* ── 内部 ─────────────────────────────────────────────── */

  private frame(time: number): void {
    if (!this.running) return

    // dt 上限 50ms：标签页恢复 / 掉帧时不让粒子一帧跨半个屏幕
    const dt = this.lastTime === null ? 0 : Math.min((time - this.lastTime) / 1000, 0.05)
    this.lastTime = time
    const seconds = time / 1000

    const ctx = this.ctx
    if (ctx) {
      ctx.clearRect(0, 0, this.width, this.height)
      const theme = this.getTheme()
      for (const particle of this.particles) {
        this.effect.update(particle, dt, seconds)
        this.recycle(particle)
        this.effect.render({ ctx, particle, theme })
      }
    }

    this.rafId = requestAnimationFrame((next) => this.frame(next))
  }

  /** 落出底部（含摆动余量）的粒子从顶部回收，换个随机 x 重新入场 */
  private recycle(particle: Particle): void {
    if (particle.y <= this.height + RECYCLE_MARGIN) return
    particle.y = -RECYCLE_MARGIN
    // x 留出横摆 + 尺寸的余量，避免粒子在画布左右边缘突兀裁切
    const margin = particle.swayAmplitude + particle.size
    particle.x = margin + Math.random() * Math.max(0, this.width - margin * 2)
    particle.sway = Math.random() * Math.PI * 2
  }

  /** 按目标数量增减粒子；只动池子两端，已有粒子不重建 */
  private syncParticleCount(): void {
    const mobile = this.width < 640
    const target = this.effect.targetCount(this.width, this.height, mobile)

    while (this.particles.length > target) this.particles.pop()
    while (this.particles.length < target) {
      const particle: Particle = {
        x: 0,
        y: 0,
        vy: 0,
        sway: 0,
        swayAmplitude: 0,
        swayFrequency: 0,
        opacity: 0,
        size: 0,
        rotation: 0,
        rotationSpeed: 0,
        seed: Math.random(),
      }
      // 入场位置：x 全域随机；y 首屏随机铺满（避免开场「一条雪花线」从顶落下），
      // 之后的回收才从顶部进入
      this.effect.spawn(particle, this.width, this.height)
      particle.y = Math.random() * (this.height + RECYCLE_MARGIN) - RECYCLE_MARGIN
      this.particles.push(particle)
    }
  }
}