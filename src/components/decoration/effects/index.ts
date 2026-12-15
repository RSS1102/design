import type { AmbientEffect } from '../ambient-types'
import { blossomEffect } from './blossom'
import { ginkgoEffect } from './ginkgo'
import { mapleEffect } from './maple'
import { redPaperEffect } from './red-paper'
import { snowEffect } from './snow'

/**
 * 效果注册表。
 *
 * 新增季节效果（花瓣 / 萤火虫等）的步骤：
 *   1. 在本目录新建 `<effect>.ts`，实现 `AmbientEffect` 接口；
 *   2. 加进下面的表；
 *   3. 在 theme parser 的 `AMBIENT_EFFECT_IDS` 里登记键名。
 * 引擎与层组件不需要任何改动。
 */
export const ambientEffects: Readonly<Record<string, AmbientEffect>> = {
  snow: snowEffect,
  redPaper: redPaperEffect,
  maple: mapleEffect,
  ginkgo: ginkgoEffect,
  blossom: blossomEffect,
}

/** 已知效果键：解析 snippet 配置时用它校验 `effect` 字段 */
export const AMBIENT_EFFECT_IDS = Object.keys(ambientEffects) as readonly string[]

export function getAmbientEffect(id: string): AmbientEffect | null {
  return ambientEffects[id] ?? null
}