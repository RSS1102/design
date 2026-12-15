import type { AmbientEffect, EffectRenderContext, Particle } from '../ambient-types'

/**
 * Blossom —— 春日樱花花瓣效果
 *
 * 春日万物复苏，珞珈山的樱花开始渐开。两种形态混着飘落：
 * 单瓣樱瓣（顶端 V 形缺刻的矢量 Path，约八成）与完整五瓣小花
 *（五瓣绕花心排布、中心留孔，约两成）。轻盈旋转、缓慢飘落，
 * 淡粉单色剪影。密度与银杏同档，比落叶更轻——花瓣是被风托着的，不是坠下来的。
 */

/** 密度：每 55,000 CSS 像素² 一片，上限 10 片（桌面）/ 6 片（窄视口） */
const DENSITY_DIVISOR = 55_000
const MAX_COUNT = 10
const MOBILE_COUNT = 6

/** 下落速度区间（CSS 像素 / 秒）：花瓣最轻，比银杏更慢 */
const SPEED_MIN = 11
const SPEED_MAX = 20

/**
 * 单瓣樱瓣：从瓣根向上展开的椭圆状轮廓，顶端带樱瓣标志性的 V 形缺刻。
 * 调用前 ctx 已平移到粒子位置并旋转，s 为半径基数。
 */
function drawPetal(ctx: CanvasRenderingContext2D, s: number): void {
  const notch = 0.18 // 顶端缺刻深度（占半径比例）
  ctx.beginPath()
  ctx.moveTo(0, s * 0.9) // 瓣根（略偏下，瓣身主体在上方）
  // 右半：从瓣根向外鼓出的弧线到缺刻右口
  ctx.quadraticCurveTo(s * 0.95, s * 0.1, s * 0.55, -s * (1 - notch))
  // 缺刻：V 形收向瓣身中轴再出去
  ctx.lineTo(0, -s * (1 - notch * 1.6))
  ctx.lineTo(-s * 0.55, -s * (1 - notch))
  // 左半：对称弧线收回瓣根
  ctx.quadraticCurveTo(-s * 0.95, s * 0.1, 0, s * 0.9)
  ctx.closePath()
  ctx.fill()
}

/**
 * 完整五瓣小花：五个单瓣绕花心旋转排布，中心留一小孔（花心）。
 * 尺寸取 0.8 倍，比单瓣收敛——小花开着，不像被风吹散。
 * 调用前 ctx 已平移到粒子位置并旋转，s 为半径基数。
 */
function drawFullBlossom(ctx: CanvasRenderingContext2D, s: number, particle: Particle): void {
  const petalS = s * 0.8
  for (let i = 0; i < 5; i++) {
    ctx.save()
    ctx.rotate((i * Math.PI * 2) / 5 + particle.seed * 0.6)
    drawPetal(ctx, petalS)
    ctx.restore()
  }
  // 花心：留白小圆（用 destination-out 抠出，避免叠色加深）
  const prev = ctx.globalCompositeOperation
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  ctx.arc(0, 0, petalS * 0.16, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalCompositeOperation = prev
}

export const blossomEffect: AmbientEffect = {
  id: 'blossom',

  spawn(particle: Particle, width: number): void {
    particle.x = Math.random() * width
    particle.vy = SPEED_MIN + Math.random() * (SPEED_MAX - SPEED_MIN)
    particle.sway = Math.random() * Math.PI * 2
    // 花瓣被风托着飘：横向摆动比落叶更明显、更绵长
    particle.swayAmplitude = 9 + particle.seed * 12
    particle.swayFrequency = 0.08 + particle.seed * 0.07
    // 尺寸 6–10px
    particle.size = 6 + particle.seed * 4
    particle.opacity = 0.4 + particle.seed * 0.2
    particle.rotation = Math.random() * Math.PI * 2
    // 缓慢自转，像被风带着翻身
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
    // 浅色用樱粉，暗色用亮粉（保持淡彩，不与正文争注意力）
    ctx.fillStyle = theme === 'dark' ? 'rgba(236, 178, 190, 1)' : 'rgba(216, 150, 162, 1)'

    // 粒子按 seed 分两形态：约八成是被风吹落的单瓣，约两成是完整的五瓣小花。
    // 完整花略小一点、转得慢一点（花在枝头感，不抢单瓣的「飘」感）。
    if (particle.seed > 0.8) {
      drawFullBlossom(ctx, s, particle)
    } else {
      drawPetal(ctx, s)
    }

    ctx.restore()
    ctx.globalAlpha = 1
  },

  targetCount(width: number, height: number, mobile: boolean): number {
    if (mobile) return MOBILE_COUNT
    const byArea = Math.round((width * height) / DENSITY_DIVISOR)
    return Math.min(MAX_COUNT, Math.max(3, byArea))
  },
}