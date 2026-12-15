/**
 * Ambient 环境装饰系统 —— 类型定义
 *
 * 设计边界（第一版）：
 *   - 只有「粒子装饰」这一种效果形态（雪花 / 未来的红纸、落叶、花瓣）。
 *   - 效果之间只共享粒子引擎；每个效果自己决定外观、密度、运动方式。
 *   - 引擎不关心画的是什么：它只推进 Particle、调用 Effect 的绘制。
 *
 * 克制原则：装饰属于背景、不属于内容。低密度、慢速、低透明度，
 * 永不遮挡正文（pointer-events: none + 层叠在正文之下）。
 */

/** 粒子状态：引擎负责推进这些字段，效果只读取它们 */
export interface Particle {
  /** 视口坐标（CSS 像素），原点为画布左上角 */
  x: number
  y: number
  /** 下落速度（CSS 像素 / 秒） */
  vy: number
  /** 横向摆动相位（秒），配合效果自己的摆动公式使用 */
  sway: number
  /** 摆动幅度（CSS 像素） */
  swayAmplitude: number
  /** 摆动频率（Hz 量级，效果内换算） */
  swayFrequency: number
  /** 当前不透明度（0–1），效果按自身透明度设定 */
  opacity: number
  /** 尺寸基数（CSS 像素），效果自行缩放 */
  size: number
  /** 当前旋转角（弧度）。引擎不推进它——由需要旋转的效果在 update 里自己积分 */
  rotation: number
  /** 旋转角速度（弧度 / 秒）。不需要旋转的效果保持 0 */
  rotationSpeed: number
  /** 随机种子 0–1：让每个粒子拿到不同的相位 / 摆动参数，避免整屏同步 */
  seed: number
}

/** 引擎每帧传给效果的上下文 */
export interface EffectRenderContext {
  /** 2D 绘图上下文；效果负责 save/restore 自己的变换 */
  ctx: CanvasRenderingContext2D
  /** 粒子（CSS 像素坐标，画布已按 DPR 缩放，效果不需要换算） */
  particle: Particle
  /** 当前主题；效果据此选择绘制颜色（浅色纸面上用深灰，暗色用暖白） */
  theme: 'light' | 'dark'
}

/**
 * 效果插件接口。
 *
 * 新增季节效果（红纸 / 枫叶 / 银杏 / 花瓣）只需实现这个接口并注册进
 * `effects/index.ts` 的注册表，引擎与层组件不需要任何改动。
 */
export interface AmbientEffect {
  /** 注册表键名，与 snippet 配置里的 `effect` 值对应 */
  readonly id: string
  /**
   * 计算粒子的运动 / 外观参数。引擎在生成粒子时调用一次，
   * 效果在这里决定速度区间、摆动幅度、透明度、尺寸——
   * 各效果的「性格」（雪缓摆、叶翻转、花瓣轻盈）全部从这里出。
   */
  spawn(particle: Particle, width: number, height: number): void
  /**
   * 推进一个粒子一帧。引擎负责重力式下落积分与「落出屏幕后回收」，
   * 效果只负责自己的横向摆动公式（如需旋转等状态可以写在 effect 闭包里，
   * 但不得持有跨帧的 DOM / 粒子引用）。
   */
  update(particle: Particle, dt: number, time: number): void
  /** 绘制一个粒子。效果必须自行 save/restore，并遵守克制的透明度。 */
  render(ctx: EffectRenderContext): void
  /**
   * 视口面积对应的目标粒子数。引擎据此在 resize 时增减粒子（复用池，
   * 不在帧循环里 new 对象）。
   */
  targetCount(width: number, height: number, mobile: boolean): number
}