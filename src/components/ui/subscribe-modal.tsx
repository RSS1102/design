'use client'

import { useCallback, useId, useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { SubscribeType } from '@/lib/api/contracts/v2/interaction'
import type { SubscribeChannel } from '@/features/interactions'
import { SocialIcon } from '@/components/ui/social-icon'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { DialogHeader } from '@/components/ui/dialog'
import { useLocale } from '@/lib/i18n/client'
import type { Locale } from '@/lib/i18n/config'
import { t, type MessageKey } from '@/lib/i18n/dictionary'
import { notify } from '@/lib/notifications/store'
import { systemNotifications, type SystemNotifyState } from '@/lib/notifications/system'
import { cn } from '@/lib/utils/cn'

/** 只存字典键：文案在渲染时按当前 locale 取 */
const TYPE_LABEL: Record<SubscribeType, MessageKey> = {
  post_c: 'subscribe.post',
  note_c: 'subscribe.note',
}

type EmailStatus = 'idle' | 'submitting' | 'sent' | 'failed'

export interface SubscribeModalProps {
  /** 后端允许的订阅类型；为空时不渲染邮件表单 */
  types: SubscribeType[]
  /** 频道订阅：来自 social.items 里标记为频道的项 */
  channels: SubscribeChannel[]
  /** 控制弹窗显隐 */
  open: boolean
  /** 关闭回调 */
  onClose: () => void
  /** 关闭后把焦点还给触发元素 */
  returnFocusRef?: React.RefObject<HTMLElement | null>
}

/**
 * 公有订阅弹窗
 *
 * 合并四种订阅渠道：邮件表单、RSS、外部频道、浏览器通知。
 * 基于 Dialog 原语，全站任何入口都可以触发——阅读侧栏、首页 More 行、
 * 未来的 Footer 或导航栏都只需要管 `open` 状态。
 *
 * 形态对齐 Shiro：居中弹窗、无暗色遮罩、不锁滚动，表单排布照搬
 * Shiro SubscribeModal（统一 gap、text-sm、复选框 gap-10、按钮右下）。
 * 相对 Shiro 多一个浏览器通知渠道（从 home-more 迁入），独占一行。
 *
 * **两种外壳**：桌面是 Dialog（floating 浮层）；手机是 BottomSheet 贴底托盘。
 * 两者共用同一份内容（DialogHeader + `.folio-dialog__body`），所以排版一致，
 * 差别只在「壳」的身份——手机走托盘才拿得到全站统一的手感与层级。
 */
export function SubscribeModal({
  types,
  channels,
  open,
  onClose,
  returnFocusRef,
}: SubscribeModalProps) {
  const locale = useLocale()
  const titleId = useId()
  const formId = useId()
  const [status, setStatus] = useState<EmailStatus>('idle')
  const [message, setMessage] = useState<string | null>(null)

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (status === 'submitting' || status === 'sent') return

      const form = event.currentTarget
      const data = new FormData(form)
      const email = String(data.get('email') ?? '').trim()
      const selected = types.filter((type) => data.get(`type-${type}`) === 'on')

      if (selected.length === 0) {
        setStatus('failed')
        setMessage(t(locale, 'subscribe.errorChoose'))
        return
      }

      setStatus('submitting')
      setMessage(null)

      try {
        const response = await fetch('/api/interactions/subscribe', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, types: selected }),
        })
        if (!response.ok) throw new Error(String(response.status))

        setStatus('sent')
        setMessage(t(locale, 'subscribe.success'))
        notify({ level: 'success', title: t(locale, 'subscribe.successToast') })
        form.reset()
      } catch {
        setStatus('failed')
        setMessage(t(locale, 'subscribe.failed'))
        notify({ level: 'error', title: t(locale, 'subscribe.failedToast') })
      }
    },
    [types, locale, status],
  )

  /**
   * 两种外壳共用同一份内容：头部与内容区都是 Dialog 原语的结构件，
   * 所以换成托盘后排版一个像素都不动，动的只有「谁当壳」。
   *
   * 唯一的差异是关闭按钮：手机托盘由把手收起（`SheetHandle`），
   * 头部不再挂一个悬在右上角的「×」。
   */
  const header = (showClose: boolean) => (
    <DialogHeader
      titleId={titleId}
      title={t(locale, 'subscribe.heading')}
      closeLabel={t(locale, 'subscribe.close')}
      onClose={onClose}
      showClose={showClose}
    />
  )

  const body: ReactNode = (
    <>
      {/* 内容区：唯一的滚动区（`data-sheet-scroll` 告诉托盘手势层：
          这块里的向下拖是滚动，不发起关闭）。排布照 Shiro 的 SubscribeModal——
          统一 gap 的单列表单流，按钮落在末尾右下角 */}
      <div className="folio-dialog__body subscribe-modal__body" data-sheet-scroll="">
        <form
          onSubmit={types.length > 0 ? handleSubmit : undefined}
          className="subscribe-modal__form"
        >
          {/* ── 欢迎语 ── */}
          <p className="subscribe-modal__welcome">{t(locale, 'subscribe.welcome')}</p>

          {/* ── 邮箱 ── */}
          {types.length > 0 ? (
            <>
              <label htmlFor={`${formId}-email`} className="sr-only">
                {t(locale, 'subscribe.emailPlaceholder')}
              </label>
              <input
                id={`${formId}-email`}
                name="email"
                type="email"
                required
                autoComplete="off"
                placeholder={t(locale, 'subscribe.emailPlaceholder')}
                disabled={status === 'sent'}
                className="folio-input"
              />

              {/* ── 订阅内容复选框（Shiro: flex gap-10 / text-sm） ── */}
              <fieldset className="subscribe-modal__types">
                <legend className="sr-only">{t(locale, 'subscribe.contentLabel')}</legend>
                {types.map((type) => (
                  <label key={type} className="subscribe-modal__type-label">
                    <input
                      type="checkbox"
                      name={`type-${type}`}
                      defaultChecked
                      className="subscribe-modal__checkbox"
                    />
                    {t(locale, TYPE_LABEL[type])}
                  </label>
                ))}
              </fieldset>
            </>
          ) : null}

          {/* ── RSS 整句 ── */}
          <p className="subscribe-modal__hint">
            {t(locale, 'subscribe.rssHint')}{' '}
            <Link
              href="/feed"
              target="_blank"
              rel="noopener noreferrer"
              className="subscribe-modal__rss-link"
            >
              /feed
            </Link>{' '}
            {t(locale, 'subscribe.rssSuffix')}
          </p>

          {/* ── 浏览器通知（保留，独占一行） ── */}
          <NotifySection locale={locale} />

          {/* ── 频道 ── */}
          {channels.length > 0 ? <ChannelSection channels={channels} locale={locale} /> : null}

          {/* ── 提交按钮：右下角 ── */}
          {types.length > 0 ? (
            <>
              <div className="subscribe-modal__submit">
                <button
                  type="submit"
                  disabled={status === 'submitting' || status === 'sent'}
                  className="folio-btn folio-btn--primary"
                >
                  {status === 'submitting'
                    ? t(locale, 'subscribe.sending')
                    : status === 'sent'
                      ? t(locale, 'subscribe.sent')
                      : t(locale, 'subscribe.button')}
                </button>
              </div>

              {message ? (
                <p
                  role={status === 'failed' ? 'alert' : 'status'}
                  className={cn(
                    'subscribe-modal__message',
                    status === 'failed' && 'subscribe-modal__message--error',
                  )}
                >
                  {message}
                </p>
              ) : null}
            </>
          ) : null}
        </form>
      </div>
    </>
  )

  return (
    <ResponsiveDialog
      open={open}
      labelledBy={titleId}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      size="sm"
      variant="floating"
      className="subscribe-modal"
      sheetClassName="subscribe-modal"
      sheetHandleLabel={t(locale, 'subscribe.close')}
      sheetTopContent={header(false)}
    >
      {({ showClose }) => (
        <>
          {showClose ? header(true) : null}
          {body}
        </>
      )}
    </ResponsiveDialog>
  )
}

/* ── 浏览器通知 ─────────────────────────────────────────────────── */

function NotifySection({ locale }: { locale: Locale }) {
  const [state, setState] = useState<SystemNotifyState>(() => systemNotifications.getState())

  const handleToggle = async () => {
    if (state === 'on') {
      systemNotifications.disable()
      setState('off')
      notify({ level: 'info', title: t(locale, 'subscribe.notifyDisabled') })
      return
    }

    const next = await systemNotifications.enable()
    setState(next)

    if (next === 'on') {
      notify({ level: 'success', title: t(locale, 'subscribe.notifyEnabled') })
    } else if (next === 'blocked') {
      notify({
        level: 'warning',
        title: t(locale, 'subscribe.notifyDenied'),
        durationMs: 0,
      })
    } else if (next === 'unsupported') {
      notify({ level: 'info', title: t(locale, 'subscribe.notifyUnsupported') })
    }
  }

  const stateLabel =
    state === 'on'
      ? t(locale, 'subscribe.notifyOn')
      : state === 'blocked'
        ? t(locale, 'subscribe.notifyBlocked')
        : state === 'unsupported'
          ? t(locale, 'subscribe.notifyUnsupported')
          : t(locale, 'subscribe.notifyOff')

  const disabled = state === 'blocked' || state === 'unsupported'

  return (
    <div className="subscribe-modal__method">
      <span className="folio-dialog__label">{t(locale, 'subscribe.notifyTitleShort')}</span>
      <button
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        aria-pressed={state === 'on'}
        title={t(locale, 'subscribe.notifyHint')}
        className="folio-btn folio-btn--secondary folio-btn--sm shrink-0"
      >
        {stateLabel}
      </button>
    </div>
  )
}

/* ── 频道 ───────────────────────────────────────────────────────── */

function ChannelSection({ channels, locale }: { channels: SubscribeChannel[]; locale: Locale }) {
  return (
    <div className="subscribe-modal__method">
      <span className="folio-dialog__label">{t(locale, 'subscribe.channelsTitleShort')}</span>
      <ul className="subscribe-modal__channels">
        {channels.map((channel) => (
          <li key={channel.id}>
            <a
              href={channel.url}
              target="_blank"
              rel="me noopener noreferrer"
              style={channel.color ? { color: channel.color } : undefined}
              className="subscribe-modal__channel"
            >
              <SocialIcon icon={channel.icon} className="size-[1.05rem] shrink-0" />
              <span className="min-w-0 truncate">{channel.title}</span>
              <span aria-hidden="true" className="text-[var(--text-tertiary)]">
                ↗
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
