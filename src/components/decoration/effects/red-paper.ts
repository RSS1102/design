import type { AmbientEffect, EffectRenderContext, Particle } from '../ambient-types'

/**
 * Red Paper —— 春节红纸屑效果
 *
 * Chinese New Year。爆竹声里落下来的红纸屑，年味儿本身就是全部故事。
 *
 * 少量红色纸片，下落中翻转、旋转。用 2D 旋转 + scaleX 周期变化模拟
 * 纸面翻折的立体感（纸"翻面"时宽度收窄），不引入任何 3D。
 *
 * 克制：密度远低于雪花（每 60,000px² 一张），红色降低饱和度
 * 融入暖纸色调，不做纸屑雨。
 */

/** 密度：每 60,000 CSS 像素² 一张，上限 12 张（桌面）/ 7 张（窄视口） */
const DENSITY_DIVISOR = 60_000
const MAX_COUNT = 12
const MOBILE_COUNT = 7

/** 下落速度区间（CSS 像素 / 秒）：纸片比雪慢一点，飘感更强 */
const SPEED_MIN = 10
const SPEED_MAX = 20

/** 翻面模拟：scaleX = |cos(flipPhase)|，避免纸片长时间缩成一条线 */
const FLIP_MIN_SCALE = 0.35

export const redPaperEffect: AmbientEffect = {
  id: 'redPaper',

  spawn(particle: Particle, width: number): void {
    particle.x = Math.random() * width
    particle.vy = SPEED_MIN + Math.random() * (SPEED_MAX - SPEED_MIN)
    particle.sway = Math.random() * Math.PI * 2
    // 纸片横摆比雪大：飘得更远
    particle.swayAmplitude = 8 + particle.seed * 14
    particle.swayFrequency = 0.1 + particle.seed * 0.08
    // 纸片尺寸 4–8px，比雪花大一号（它是主角，但仍小）
    particle.size = 4 + particle.seed * 4
    particle.opacity = 0.4 + particle.seed * 0.2
    // 自转慢、翻面相位随机错开
    particle.rotation = Math.random() * Math.PI * 2
    particle.rotationSpeed = (particle.seed - 0.5) * 1.6
  },

  update(particle: Particle, dt: number): void {
    particle.sway += particle.swayFrequency * dt * Math.PI * 2
    particle.y += particle.vy * dt
    particle.x += Math.cos(particle.sway) * particle.swayAmplitude * dt
    particle.rotation += particle.rotationSpeed * dt
  },

  render({ ctx, particle, theme }: EffectRenderContext): void {
    const x = particle.x + Math.sin(particle.sway) * particle.swayAmplitude
    // 翻面：用时间无关的相位（rotation 兼作翻面驱动），scaleX 收窄模拟翻折
    const flip = Math.abs(Math.cos(particle.rotation * 1.5))
    const scaleX = FLIP_MIN_SCALE + (1 - FLIP_MIN_SCALE) * flip

    ctx.save()
    ctx.translate(x, particle.y)
    ctx.rotate(particle.rotation)
    ctx.scale(scaleX, 1)
    ctx.globalAlpha = particle.opacity
    // 深浅两种红：浅色纸面上用沉稳的深红，暗色用亮一点的暖红
    ctx.fillStyle = theme === 'dark' ? 'rgba(214, 96, 82, 1)' : 'rgba(178, 62, 52, 1)'
    const half = particle.size / 2
    // 略长的矩形 = 小纸片；圆角一点，不那么锋利
    ctx.beginPath()
    ctx.roundRect(-half, -half * 0.7, particle.size, particle.size * 0.7, 1)
    ctx.fill()
    ctx.restore()
    ctx.globalAlpha = 1
  },

  targetCount(width: number, height: number, mobile: boolean): number {
    if (mobile) return MOBILE_COUNT
    const byArea = Math.round((width * height) / DENSITY_DIVISOR)
    return Math.min(MAX_COUNT, Math.max(4, byArea))
  },
}