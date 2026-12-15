'use client'

import { useEffect, useRef } from 'react'
import type { Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { readingSizeKey, readingSizes } from '@/lib/reading/size'

const labels = { small: '−A', medium: 'A', large: 'A+' }

export function ReadingSize({ locale }: { locale: Locale }) {
  const group = useRef<HTMLFieldSetElement>(null)

  useEffect(() => {
    const field = group.current!
    const size = document.documentElement.dataset.readingSize
    const current = readingSizes.find((value) => value === size) ?? 'medium'
    field.querySelector<HTMLInputElement>(`input[value="${current}"]`)!.checked = true
  }, [])

  return (
    <fieldset
      ref={group}
      className="invisible ml-auto min-w-0 pl-2 has-checked:visible [@media(scripting:none)]:hidden"
    >
      <legend className="sr-only">{t(locale, 'article.size')}</legend>
      <div className="flex items-center gap-1">
        {readingSizes.map((size) => (
          <label key={size} className="cursor-pointer">
            <input
              className="peer sr-only"
              type="radio"
              name="reading-size"
              value={size}
              aria-label={t(locale, `article.size.${size}`)}
              onChange={() => {
                document.documentElement.dataset.readingSize = size
                try {
                  localStorage.setItem(readingSizeKey, size)
                } catch {
                  // 存储不可用时，当前页面及客户端路由仍保留选择。
                }
              }}
            />
            <span className="text-small grid size-9 place-items-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] peer-checked:bg-[var(--nav-spotlight)] peer-checked:font-semibold peer-checked:text-[var(--accent-strong)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent-strong)] hover:bg-[var(--nav-item-hover)]">
              {labels[size]}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
