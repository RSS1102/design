import type { FeatureManifest } from '../types'

export const friendsFeature: FeatureManifest = {
  key: 'friends',
  name: '友链',
  description:
    '按主题配置的可见状态白名单展示友链（默认「已通过 + 已过期」，已过期的单开一类列在下方；屏蔽 / 拒绝永远不展示），并可查看、复制本站的 MX 友链数据以及提交申请。',
  routes: ['/friends'],
  endpoints: ['GET /aggregate', 'GET /links/all', 'GET /links/audit', 'POST /links/audit'],
}
