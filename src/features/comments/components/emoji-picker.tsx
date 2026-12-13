'use client'

import dynamic from 'next/dynamic'
import { useEffect } from 'react'
import { EmojiPicker } from '@ferrucc-io/emoji-picker'

/**
 * ferrucc emoji 面板（与 Shiro 同源：@ferrucc-io/emoji-picker@0.1.2）
 *
 * 设计取舍：
 *   - 纯客户端组件，且只在点「插入 Emoji」后按需加载：`next/dynamic` + `ssr:false`，
 *     不进首屏 bundle（Shiro 同款做法）。
 *   - 插入行为仍由 CommentComposer 的 insertAtCursor 负责：ferrucc 只回调选中的
 *     emoji 字符串，不碰我们的 textarea 焦点/光标。
 *   - 搜索框照 Shiro 的做法不渲染（不挂 EmojiPicker.Header/Input）。
 *   - 浮层外壳（定位/圆角/边框/背景/阴影）沿用现有 `comment-composer__picker-panel`
 *     的设计 token；ferrucc 自带的 Tailwind 类用 `--emoji-picker-flush` 容器类
 *     限定收掉（宽度/边框/阴影/聚焦环），不全局污染。
 */
const EmojiPickerPanel = dynamic(
  () =>
    Promise.resolve(function EmojiPickerLazy({ onEmojiSelect }: { onEmojiSelect: (e: string) => void }) {
      return (
        <EmojiPicker
          className="w-full border-0 shadow-none outline-none focus:ring-0"
          emojisPerRow={12}
          emojiSize={28}
          onEmojiSelect={onEmojiSelect}
        >
          <EmojiPicker.Group>
            <EmojiPicker.List />
          </EmojiPicker.Group>
        </EmojiPicker>
      )
    }),
  { ssr: false },
)

interface CommentEmojiPickerProps {
  /** 关闭浮层（Esc/外部点击时由 composer 调用） */
  onClose: () => void
  onEmojiSelect: (emoji: string) => void
}

export function CommentEmojiPicker({ onClose, onEmojiSelect }: CommentEmojiPickerProps) {
  // 兜底：Esc 可能落在 picker 内部（ferrucc 的 tabIndex 容器），统一在这里收口
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return <EmojiPickerPanel onEmojiSelect={onEmojiSelect} />
}