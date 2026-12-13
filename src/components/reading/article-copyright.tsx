import type { Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'

/** CC BY-NC-SA 4.0 官方许可协议页面（与正文声明严格对应，不指向模糊的「许可」首页） */
export const LICENSE_URL = 'https://creativecommons.org/licenses/by-nc-sa/4.0/'

interface ArticleCopyrightProps {
  locale: Locale
  /**
   * 是否展示版权 / 许可区块。
   *
   * 来自 core 的 `copyright` 布尔值（仅文章有，日记没有这个字段）。
   * 关闭时不给作品附加许可条款：没有声明不等于「默认允许转载」。
   */
  showLicense?: boolean
}

/**
 * 文章版权声明
 *
 * 从 ArticleInfo 拆出来的独立区块（Shiro 的 `PostCopyright` 同构）：
 * 信息区块是**事实**（谁写的、原文在哪、什么时候改的），版权区块是**条款**
 * （转载与许可的边界），两者用一条分隔线分开——读者扫到线就知道内容性质变了。
 *
 * CC 链接文字用短名（与 Shiro 的链接文字同构），协议全称放进 tooltip：
 * 悬停 / 键盘聚焦时出现，移动端没有 hover，`title` 属性兜底长按提示。
 */
export function ArticleCopyright({ locale, showLicense = false }: ArticleCopyrightProps) {
  if (!showLicense) return null

  return (
    <section
      id="copyright"
      className="article-copyright"
      aria-label={t(locale, 'article.info.licenseFull')}
    >
      <div className="article-copyright__license">
        <p>{t(locale, 'article.info.commercial')}</p>
        <p>
          {t(locale, 'article.info.licensePrefix')}{' '}
          <span className="article-copyright__hint">
            <a
              href={LICENSE_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="article-info__link link-grow"
              aria-describedby="article-copyright-tooltip"
              title={t(locale, 'article.info.licenseFull')}
            >
              {t(locale, 'article.info.licenseName')}
            </a>
            <span
              id="article-copyright-tooltip"
              role="tooltip"
              className="article-copyright__tooltip"
            >
              {t(locale, 'article.info.licenseFull')}
            </span>
          </span>{' '}
          {t(locale, 'article.info.licenseSuffix')}
        </p>
      </div>
    </section>
  )
}
