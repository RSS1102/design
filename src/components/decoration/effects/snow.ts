import type { AmbientEffect, EffectRenderContext, Particle } from '../ambient-types'

/**
 * Snow —— 冬季环境效果（第一版唯一的季节效果）
 *
 * 冬日。雪。没有故事——落下来就是全部。
 *
 * 视觉基调是「克制」：细小圆点、缓慢下落、轻微横向摆动、低透明度。
 * 不发光、不拖尾、不做景深模糊——Folio 的暖纸色背景上，它只是
 * 「偶尔有雪花经过」的环境氛围，不是粒子特效。
 *
 * 绘制：实心圆。浅色纸面上用中性深灰、暗色纸面上用暖白，透明度都很低，
 * 保证在任何主题下都不与正文争夺注意力。
 */

/** 密度：每 36,000 CSS 像素² 一颗，上限 32 颗（桌面）/ 18 颗（窄视口） */
const DENSITY_DIVISOR = 36_000
const MAX_COUNT = 32
const MOBILE_COUNT = 18

/** 下落速度区间（CSS 像素 / 秒）：雪要慢到「看得出是飘」 */
const SPEED_MIN = 14
const SPEED_MAX = 26

export const snowEffect: AmbientEffect = {
  id: 'snow',

  spawn(particle: Particle, width: number): void {
    particle.x = Math.random() * width
    particle.vy = SPEED_MIN + Math.random() * (SPEED_MAX - SPEED_MIN)
    // 摆动：慢频率 + 小幅度；seed 让每颗雪相位错开
    particle.sway = Math.random() * Math.PI * 2
    particle.swayAmplitude = 4 + particle.seed * 8
    particle.swayFrequency = 0.15 + particle.seed * 0.1
    // 尺寸 2–4.5px：最大的一档在手机上也能看清，又仍是远景雪的尺度；
    // 透明度上限 0.35 不动——改大本身已经提升了辨识度，是氛围不是主角
    particle.size = 2 + particle.seed * 2.5
    particle.opacity = 0.18 + particle.seed * 0.17
  },

  update(particle: Particle, dt: number): void {
    // 横向摆动用正弦；频率换算成角速度
    particle.sway += particle.swayFrequency * dt * Math.PI * 2
    particle.y += particle.vy * dt
    particle.x += Math.cos(particle.sway) * particle.swayAmplitude * dt
  },

  render({ ctx, particle, theme }: EffectRenderContext): void {
    // 用 x + 摆动偏移绘制，粒子本身的 x 只作为基准，回收时重置干净
    const x = particle.x + Math.sin(particle.sway) * particle.swayAmplitude
    ctx.globalAlpha = particle.opacity
    ctx.fillStyle = theme === 'dark' ? 'rgba(244, 238, 230, 1)' : 'rgba(72, 64, 56, 1)'
    ctx.beginPath()
    ctx.arc(x, particle.y, particle.size / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  },

  targetCount(width: number, height: number, mobile: boolean): number {
    if (mobile) return MOBILE_COUNT
    const byArea = Math.round((width * height) / DENSITY_DIVISOR)
    return Math.min(MAX_COUNT, Math.max(8, byArea))
  },
}