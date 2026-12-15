import type { AmbientEffect, EffectRenderContext, Particle } from '../ambient-types'

/**
 * Maple —— 秋季枫叶效果
 *
 * 秋深了，枫叶红透。风一起，叶子就开始往下落——风感是四种效果里最强的。
 *
 * 枫叶轮廓用 Canvas Path 矢量绘制（不加载图片），旋转 + 横向漂移。
 * 暖橙红单色剪影，克制密度。
 *
 * 叶形：五裂掌形叶的简化轮廓——用 5 个主裂片 + 基部收窄的多边形，
 * 加上短叶柄。视觉上是「一片枫叶的形状」，不是植物插画。
 */

/** 密度：每 55,000 CSS 像素² 一片，上限 10 片（桌面）/ 6 片（窄视口） */
const DENSITY_DIVISOR = 55_000
const MAX_COUNT = 10
const MOBILE_COUNT = 6

/** 下落速度区间（CSS 像素 / 秒）：叶片比雪快一点，但旋转拖出飘落感 */
const SPEED_MIN = 16
const SPEED_MAX = 28

/** 单位叶形（size = 1 时的半径），绘制时按 particle.size 缩放 */
const LOBE_ANGLES = [-Math.PI / 2, -Math.PI / 2 + (2 * Math.PI) / 5, -Math.PI / 2 + (4 * Math.PI) / 5, -Math.PI / 2 + (6 * Math.PI) / 5, -Math.PI / 2 + (8 * Math.PI) / 5]

export const mapleEffect: AmbientEffect = {
  id: 'maple',

  spawn(particle: Particle, width: number): void {
    particle.x = Math.random() * width
    particle.vy = SPEED_MIN + Math.random() * (SPEED_MAX - SPEED_MIN)
    particle.sway = Math.random() * Math.PI * 2
    // 枫叶横向漂移最明显：风把叶子吹得远
    particle.swayAmplitude = 10 + particle.seed * 16
    particle.swayFrequency = 0.08 + particle.seed * 0.07
    // 尺寸 8–14px：叶片比雪花大得多，但仍是小剪影
    particle.size = 8 + particle.seed * 6
    particle.opacity = 0.5 + particle.seed * 0.2
    particle.rotation = Math.random() * Math.PI * 2
    particle.rotationSpeed = (particle.seed - 0.5) * 1.2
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
    // 浅色用暖橙红，暗色用亮一点的琥珀
    ctx.fillStyle = theme === 'dark' ? 'rgba(216, 122, 62, 1)' : 'rgba(190, 82, 44, 1)'

    // 五裂掌形轮廓：主裂片尖端 + 裂片间凹谷交替连线
    ctx.beginPath()
    ctx.moveTo(0, s * 0.35) // 叶柄根部（基部收窄）
    for (let i = 0; i < LOBE_ANGLES.length; i++) {
      const angle = LOBE_ANGLES[i]
      // 尖端
      ctx.lineTo(Math.cos(angle) * s, Math.sin(angle) * s)
      // 裂片之间的凹谷（半径约为尖端的 45%）
      const valley = angle + Math.PI / 5
      ctx.lineTo(Math.cos(valley) * s * 0.45, Math.sin(valley) * s * 0.45)
    }
    ctx.closePath()
    ctx.fill()

    // 叶柄：一小段向下的线
    ctx.strokeStyle = ctx.fillStyle
    ctx.lineWidth = Math.max(0.5, s * 0.12)
    ctx.beginPath()
    ctx.moveTo(0, s * 0.3)
    ctx.lineTo(0, s * 0.75)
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