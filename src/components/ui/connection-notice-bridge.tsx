'use client'

/**
 * 连接事件 → Sonner 通知的挂载点
 *
 * 与 `SystemNotificationBridge` 同一模式的薄壳：队列语义全部在
 * notificationStore（边沿判定在 `lib/notifications/connection-bridge.ts`），
 * 这里只提供 statusStore 的订阅对与按 locale 取好的文案。
 * 状态胶囊已删除，这是连接状态唯一的视觉出口；文案按 kind 从 `status.*`
 * 字典取（api 失败也经此桥发一条内容层 warning，恢复时静默归位）。
 * 语言切换时桥随 effect 重建，相位按当前快照重判，不会补发。
 *
 * `dismiss` 注入通知队列的移除能力：恢复时桥用它撤掉本次故障那条提示，
 * 让「连接已恢复」顶替而不是与断线提示并存。
 */

import { useEffect } from 'react'
import { statusStore } from '@/lib/status/store'
import { notificationStore } from '@/lib/notifications/store'
import { createConnectionNoticeBridge } from '@/lib/notifications/connection-bridge'
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'

export interface ConnectionNoticeBridgeProps {
  locale?: Locale
}

export function ConnectionNoticeBridge({ locale = DEFAULT_LOCALE }: ConnectionNoticeBridgeProps) {
  useEffect(() => {
    return createConnectionNoticeBridge({
      subscribe: statusStore.subscribe,
      getSnapshot: statusStore.getSnapshot,
      notify: notificationStore.notify,
      dismiss: notificationStore.dismiss,
      copy: {
        offline: { level: 'error', title: t(locale, 'status.offline') },
        realtime: { level: 'warning', title: t(locale, 'status.realtime') },
        api: { level: 'warning', title: t(locale, 'status.api') },
        recovered: { level: 'success', title: t(locale, 'status.recovered') },
      },
    })
  }, [locale])

  return null
}
