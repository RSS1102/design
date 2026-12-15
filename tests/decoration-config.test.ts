import { describe, expect, it } from 'vitest'

import {
  BACKGROUND_OPACITY_MAX,
  DEFAULT_THEME_CONFIG,
  cloneDefaultThemeConfig,
  parseAmbient,
  parseBackground,
  parseDecoration,
  parseThemeConfig,
} from '@/core/config/theme'

describe('decoration 默认值', () => {
  it('两个子模块都默认关闭，互不影响', () => {
    expect(DEFAULT_THEME_CONFIG.decoration).toEqual({
      ambient: { enabled: false, effect: null },
      background: { enabled: false, image: null, opacity: 0.1 },
    })
    expect(cloneDefaultThemeConfig().decoration).toEqual(DEFAULT_THEME_CONFIG.decoration)
  })

  it('snippet 缺失时整份配置里 decoration 仍是关闭状态', () => {
    const config = parseThemeConfig(undefined)
    expect(config.decoration.ambient.enabled).toBe(false)
    expect(config.decoration.ambient.effect).toBeNull()
    expect(config.decoration.background.enabled).toBe(false)
    expect(config.decoration.background.image).toBeNull()
  })

  it('旧 snippet 没有 decoration 字段时照常降级为关闭', () => {
    const config = parseThemeConfig({ site: { favicon: null } })
    expect(config.decoration).toEqual(DEFAULT_THEME_CONFIG.decoration)
  })
})

describe('parseAmbient', () => {
  const fallback = cloneDefaultThemeConfig().decoration.ambient

  it('只有显式 enabled: true 才开启', () => {
    expect(parseAmbient({ enabled: true, effect: 'snow' }, fallback).enabled).toBe(true)
    expect(parseAmbient({ enabled: false, effect: 'snow' }, fallback).enabled).toBe(false)
    expect(parseAmbient({ effect: 'snow' }, fallback).enabled).toBe(false)
    expect(parseAmbient({ enabled: 'yes', effect: 'snow' }, fallback).enabled).toBe(false)
    expect(parseAmbient('nonsense', fallback).enabled).toBe(false)
  })

  it('已注册的效果键原样通过', () => {
    expect(parseAmbient({ effect: 'snow' }, fallback).effect).toBe('snow')
    expect(parseAmbient({ effect: 'redPaper' }, fallback).effect).toBe('redPaper')
    expect(parseAmbient({ effect: 'maple' }, fallback).effect).toBe('maple')
    expect(parseAmbient({ effect: 'ginkgo' }, fallback).effect).toBe('ginkgo')
    expect(parseAmbient({ effect: 'blossom' }, fallback).effect).toBe('blossom')
  })

  it('未注册的效果键返回 null，不回退到任何已知效果', () => {
    expect(parseAmbient({ effect: 'firefly' }, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: 'NONE' }, fallback).effect).toBeNull()
    // 大小写敏感：键名以注册表为准
    expect(parseAmbient({ effect: 'Snow' }, fallback).effect).toBeNull()
  })

  it('未配置 / 空值 / 非法类型一律返回 null', () => {
    expect(parseAmbient({}, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: '' }, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: '   ' }, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: 42 }, fallback).effect).toBeNull()
    expect(parseAmbient({ effect: null }, fallback).effect).toBeNull()
  })

  it('enabled 与 effect 独立降级，互不影响', () => {
    const config = parseAmbient({ enabled: true, effect: 'firefly' }, fallback)
    expect(config.enabled).toBe(true)
    expect(config.effect).toBeNull()
  })
})

describe('parseBackground', () => {
  const fallback = cloneDefaultThemeConfig().decoration.background
  const image = 'https://cdn.example.com/folio/winter.webp'

  it('只接受 https 绝对地址', () => {
    expect(parseBackground({ image }, fallback).image).toBe(image)
    expect(parseBackground({ image: 'http://cdn.example.com/a.webp' }, fallback).image).toBeNull()
    expect(parseBackground({ image: 'javascript:alert(1)' }, fallback).image).toBeNull()
    expect(parseBackground({ image: 'data:image/png;base64,AAAA' }, fallback).image).toBeNull()
    expect(parseBackground({ image: '//cdn.example.com/a.webp' }, fallback).image).toBeNull()
    expect(parseBackground({ image: '/local/a.webp' }, fallback).image).toBeNull()
  })

  it('未配置 / 空值 / 非法类型时 image 为 null', () => {
    expect(parseBackground({}, fallback).image).toBeNull()
    expect(parseBackground({ image: '' }, fallback).image).toBeNull()
    expect(parseBackground({ image: '   ' }, fallback).image).toBeNull()
    expect(parseBackground({ image: 42 }, fallback).image).toBeNull()
    expect(parseBackground('nonsense', fallback).image).toBeNull()
  })

  it('enabled 只有显式 true 才开启', () => {
    expect(parseBackground({ enabled: true, image }, fallback).enabled).toBe(true)
    expect(parseBackground({ enabled: false, image }, fallback).enabled).toBe(false)
    expect(parseBackground({ image }, fallback).enabled).toBe(false)
    expect(parseBackground({ enabled: 'yes', image }, fallback).enabled).toBe(false)
  })

  it('opacity 钳制在 0–上限，非法值回退默认', () => {
    expect(parseBackground({ image, opacity: 0.2 }, fallback).opacity).toBe(0.2)
    expect(parseBackground({ image, opacity: 0 }, fallback).opacity).toBe(0)
    expect(parseBackground({ image, opacity: 1 }, fallback).opacity).toBe(BACKGROUND_OPACITY_MAX)
    expect(parseBackground({ image, opacity: 99 }, fallback).opacity).toBe(BACKGROUND_OPACITY_MAX)
    expect(parseBackground({ image, opacity: -1 }, fallback).opacity).toBe(0)
    expect(parseBackground({ image, opacity: '0.5' }, fallback).opacity).toBe(0.1)
    expect(parseBackground({ image, opacity: Number.NaN }, fallback).opacity).toBe(0.1)
    expect(parseBackground({ image }, fallback).opacity).toBe(0.1)
  })
})

describe('parseDecoration', () => {
  const fallback = cloneDefaultThemeConfig().decoration

  it('两个子模块独立解析、独立降级', () => {
    const config = parseDecoration(
      {
        ambient: { enabled: true, effect: 'firefly' },
        background: { enabled: true, image: 'http://insecure.example.com/a.webp' },
      },
      fallback,
    )
    // ambient 配错效果不影响 background，background 配错地址也不影响 ambient
    expect(config.ambient).toEqual({ enabled: true, effect: null })
    expect(config.background).toEqual({ enabled: true, image: null, opacity: 0.1 })
  })

  it('只配一个子模块时另一个保持默认关闭', () => {
    const onlyBackground = parseDecoration({ background: { enabled: true } }, fallback)
    expect(onlyBackground.background.enabled).toBe(true)
    expect(onlyBackground.ambient).toEqual(fallback.ambient)

    const onlyAmbient = parseDecoration({ ambient: { enabled: true, effect: 'snow' } }, fallback)
    expect(onlyAmbient.ambient).toEqual({ enabled: true, effect: 'snow' })
    expect(onlyAmbient.background).toEqual(fallback.background)
  })

  it('非对象输入整体降级', () => {
    expect(parseDecoration('nonsense', fallback)).toEqual(fallback)
    expect(parseDecoration(null, fallback)).toEqual(fallback)
  })

  it('parseThemeConfig 透传 decoration 配置', () => {
    const config = parseThemeConfig({
      decoration: {
        ambient: { enabled: true, effect: 'ginkgo' },
        background: { enabled: true, image: 'https://cdn.example.com/a.webp', opacity: 0.15 },
      },
    })
    expect(config.decoration).toEqual({
      ambient: { enabled: true, effect: 'ginkgo' },
      background: { enabled: true, image: 'https://cdn.example.com/a.webp', opacity: 0.15 },
    })
  })
})