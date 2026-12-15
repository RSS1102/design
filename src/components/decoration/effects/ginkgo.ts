import type { AmbientEffect, EffectRenderContext, Particle } from '../ambient-types'

/**
 * Ginkgo —— 秋季银杏叶效果
 *
 * 喻家山下的银杏，金黄金黄的。
 *
 * 银杏标志性的扇形叶 + 中间一道缺刻，Canvas Path 矢量绘制，
 * 缓慢旋转、飘落。金黄单色剪影，密度与枫叶同档。
 */

/** 密度：每 55,000 CSS 像素² 一片，上限 10 片（桌面）/ 6 片（窄视口） */
const DENSITY_DIVISOR = 55_000
const MAX_COUNT = 10
const MOBILE_COUNT = 6

/** 下落速度区间（CSS 像素 / 秒）：银杏叶轻盈，比枫叶稍慢 */
const SPEED_MIN = 13
const SPEED_MAX = 24

export const ginkgoEffect: AmbientEffect = {
  id: 'ginkgo',

  spawn(particle: Particle, width: number): void {
    particle.x = Math.random() * width
    particle.vy = SPEED_MIN + Math.random() * (SPEED_MAX - SPEED_MIN)
    particle.sway = Math.random() * Math.PI * 2
    // 银杏飘落：中等横摆，轨迹比枫叶收敛
    particle.swayAmplitude = 7 + particle.seed * 10
    particle.swayFrequency = 0.09 + particle.seed * 0.08
    // 尺寸 7–12px
    particle.size = 7 + particle.seed * 5
    particle.opacity = 0.45 + particle.seed * 0.2
    particle.rotation = Math.random() * Math.PI * 2
    // 银杏旋转向慢：缓慢改变朝向
    particle.rotationSpeed = (particle.seed - 0.5) * 0.9
  },

  update(particle: Particle, dt: number): void {
    particle.sway += particle.swayFrequency * dt * Math.PI * 2
    particle.y += particle.vy * dt
    particle.x += Math.cos(particle.sway) * particle.swayAmplitude * dt
    particle.rotation += particle.rotationSpeed * dt
  },

  render({ ctx, particle, theme }: EffectRenderContext): void {
    const x = particle.x + Math.sin(particle.sway) * particle.swayAmplitude

    ctx.save()
    ctx.translate(x, particle.y)
    ctx.rotate(particle.rotation)
    const s = particle.size / 2
    ctx.globalAlpha = particle.opacity
    // 浅色用金黄，暗色用亮金
    ctx.fillStyle = theme === 'dark' ? 'rgba(224, 178, 74, 1)' : 'rgba(206, 156, 48, 1)'

    // 扇形：从叶柄点向上张开 ~120° 的扇面，外缘是圆弧
    // 银杏缺刻：外缘中央向下凹一小口（用两段弧线 + 中间缺口近似）
    const spread = (Math.PI * 2) / 3 // 120°
    const start = -Math.PI / 2 - spread / 2
    const notch = 0.12 // 缺刻深度（占半径比例）

    ctx.beginPath()
    ctx.moveTo(0, s * 0.25) // 叶柄连接点（略偏下，叶片主体在上方）
    // 左边沿直线到扇缘起点
    ctx.lineTo(Math.cos(start) * s, Math.sin(start) * s)
    // 扇缘外弧：从左缘经缺刻到右缘
    // 缺刻左半：弧到缺刻口
    ctx.arc(0, 0, s, start, -Math.PI / 2 - notch, false)
    // 缺刻：向圆心收一小段再出去，形成中央凹口
    ctx.lineTo(0, -s * (1 - notch * 2.2))
    ctx.lineTo(Math.cos(-Math.PI / 2 + notch) * s, Math.sin(-Math.PI / 2 + notch) * s)
    // 缺刻右半：弧到右缘
    ctx.arc(0, 0, s, -Math.PI / 2 + notch, start + spread, false)
    // 右边沿收回叶柄点
    ctx.closePath()
    ctx.fill()

    // 叶柄：一小段向下的线
    ctx.strokeStyle = ctx.fillStyle
    ctx.lineWidth = Math.max(0.5, s * 0.1)
    ctx.beginPath()
    ctx.moveTo(0, s * 0.2)
    ctx.lineTo(0, s * 0.65)
    ctx.stroke()

    ctx.restore()
    ctx.globalAlpha = 1
  },

  targetCount(width: number, height: number, mobile: boolean): number {
    if (mobile) return MOBILE_COUNT
    const byArea = Math.round((width * height) / DENSITY_DIVISOR)
    return Math.min(MAX_COUNT, Math.max(3, byArea))
  },
}