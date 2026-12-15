/**
 * 连接事件 → 通知队列的桥（框架无关）
 *
 * 这里是连接状态的**唯一**通知通路：Status Capsule 已删除，Sonner 是连接
 * 状态唯一的视觉出口。桥把「进入故障」与「故障结束」两个**边沿**翻译成
 * 通知，交给 notificationStore（Sonner 只负责渲染）：
 *
 * - 一次断开只通知一次：重连期间快照会随重试次数（attempt）反复更新，
 *   但 `kind` 保持不变 —— 桥只认 kind 的边沿，不做计数；
 * - 浏览器离线与 Socket.IO 断开去重：两者在 statusStore 里都落到
 *   `offline` / `realtime` 两个 kind 上，故障相位内 kind 互换（例如网络恢复后
 *   Socket 仍在重连）不再重复提醒，恢复时统一补一条成功；
 * - **恢复是替换而不是追加**：断线提示在恢复时已经过期或与事实不符
 *   （屏幕上还挂着「网络不可用」但连接其实已恢复），所以恢复相位先把
 *   本次故障那条提示从队列里 dismiss 掉，再补一条成功提示。视觉上同一
 *   位置由 success 顶替，不会两条并存；
 * - 初始化与普通状态同步不触发：挂载时按当前快照定初始相位，不回放历史；
 *   `connecting` / `online` / `idle` 不进入故障相位。api 失败是内容层事件，
 *   与连接断开互不干扰：它单独发一条 warning，恢复时不弹「连接已恢复」
 *   （那属于连接事件）；故障相位内 kind 落到 api 同样保持安静。
 *
 * 通知语义复用 notificationStore（dedupeKey 兜底 + 统一队列渲染），
 * 不另起 Toast 通道。文案由调用方按 locale 从字典取，与 statusStore
 * 的 kind 一一对应。
 */

import type { StatusSnapshot } from '@/lib/status/store'
import type { NotificationInput } from './store'

export interface ConnectionNoticeCopy {
  offline: NotificationInput
  realtime: NotificationInput
  api: NotificationInput
  recovered: NotificationInput
}

export interface ConnectionNoticeBridgeOptions {
  /** statusStore 的订阅对（可注入测试替身） */
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => StatusSnapshot
  /** 通常是 notificationStore.notify；注入以便测试 */
  notify: (input: NotificationInput) => unknown
  /**
   * 从队列里移除一条通知（通常是 notificationStore.dismiss）。
   *
   * 恢复时用它撤掉本次故障那条提示，让 success 顶替而不是并存。
   * 必须是**幂等**的：目标 id 不存在时静默 no-op（store 本身满足）。
   * 不注入时恢复只补一条成功提示，断线提示留在原地过期。
   */
  dismiss?: (id: string) => void
  copy: ConnectionNoticeCopy
}

const DOWN_KINDS: ReadonlySet<string> = new Set(['offline', 'realtime'])

/** 返回退订函数；组件卸载时调用，避免 StrictMode 双挂载重复桥接 */
export function createConnectionNoticeBridge(options: ConnectionNoticeBridgeOptions): () => void {
  const { subscribe, getSnapshot, notify, dismiss, copy } = options

  // 初始相位按当前快照判定：挂载时已经断开就只记相位，不补发通知。
  // 这一轮也是「本轮故障」，先占一个周期号，恢复提示的 key 才不会从 0 开始。
  let down = DOWN_KINDS.has(getSnapshot().kind ?? '')
  // api 失败是独立的单次事件：进入时发一条，之后保持安静直到恢复
  let apiNotified = false
  // 本次故障那条提示的 id：恢复时撤掉它，让 success 顶替而不是并存。
  // 只记一条 —— offline 与 realtime 属于同一轮故障，合并显示即可。
  let downNoticeId: string | null = null
  // 故障周期计数：每进入一次故障 +1。
  //
  // 通知的 dedupeKey 带上周期号，是为了让**每一轮故障**都能各自弹出一条
  // 提示。固定 key 会被 notificationStore 的 5 秒去重窗口吞掉：若 5 秒内
  // 断开 → 恢复 → 再断开 → 再恢复，第二轮的断线提示与恢复提示都会被去重，
  // 界面既不报错也不报恢复（恢复时还会把不存在的提示撤掉）。
  let cycle = down ? 1 : 0

  return subscribe(() => {
    const kind = getSnapshot().kind

    if (kind !== null && DOWN_KINDS.has(kind)) {
      // 故障相位内：attempt 递增、offline ↔ realtime 互换都保持安静
      if (down) return
      down = true
      cycle += 1
      const input =
        kind === 'offline'
          ? { ...copy.offline, dedupeKey: `connection.offline#${cycle}` }
          : { ...copy.realtime, dedupeKey: `connection.realtime#${cycle}` }
      const id = notify(input)
      // 被去重吞掉时返回 null：没有可撤的提示，恢复时也不必撤
      downNoticeId = typeof id === 'string' ? id : null
      return
    }

    if (kind === 'api') {
      // 内容层失败：与连接断开各报一次，互不吞并
      if (apiNotified) return
      apiNotified = true
      notify({ ...copy.api, dedupeKey: 'content.api' })
      return
    }

    // api 恢复：内容层静默归位，不发「连接已恢复」（那属于连接事件）
    apiNotified = false

    // recovered / null / api 都意味着实时链路已回到可用状态
    // （api 是内容层失败，不属于连接事件，实时连接本身不再处于断开相位）
    if (!down) return
    down = false
    // 先撤掉本次故障那条提示（它此时多半已与事实不符），再补一条成功提示。
    // dismiss 幂等：提示已过期或从未出现时静默跳过。
    if (downNoticeId !== null) {
      dismiss?.(downNoticeId)
      downNoticeId = null
    }
    notify({ ...copy.recovered, dedupeKey: `connection.recovered#${cycle}` })
  })
}
