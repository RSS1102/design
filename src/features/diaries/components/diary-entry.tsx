import Link from 'next/link'
import type { Diary } from '@/lib/api'
import { iconClass } from '@/components/ui/icons'
import { CoverImage } from '@/components/ui/cover-image'
import { firstImageSource } from '@/lib/content/inline-media'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { notePath } from '@/lib/routes'
import { formatTime } from '@/lib/utils/date'
import { excerpt } from '@/lib/utils/text'

/** 摘要字数：中文在 `--text-small` 下约 3.5 行，配合下面的 line-clamp 兜底 */
const EXCERPT_LENGTH = 140

/**
 * 代表图：固定 4:3 缩略框，贴在文字右侧（窄屏 72px、≥sm 144px）。
 *
 * 上一版把图放在摘要下方、按原比例铺到 320–340px 宽：一页 10 条日记有图时
 * 整页超过 4000px，图片把「索引」读成了「相册」。缩略框的尺寸完全由 CSS 决定，
 * 加载前后零位移；图片用 object-cover 填满——这里是预览，不是展示原图的地方，
 * 原图与原始比例留给详情页。缩略框尺寸是写死的设计值，不是对图片比例的猜测。
 */
const THUMB_BOX = 'w-[4.5rem] sm:w-[9rem]'

interface DiaryEntryProps {
  diary: Diary
  timeZone: string
}

/** 列表里的代表图：地址 + 可能已知的原始尺寸 */
interface Cover {
  src: string
  width?: number
  height?: number
}

/**
 * 选一张代表图。
 *
 * 顺序：正文第一张有效图 → 第一张图片型附件。两个来源都只看**源码**，
 * 不跑 Markdown 渲染——列表页不该为了一张图付出 Shiki / KaTeX 的开销。
 *
 * 去重不是额外一步，而是「先取正文图」这个顺序的副产品：正文里已经有的图
 * 不会再从附件里挑一次（core 的 `images` 本来就是从正文抽出来的全集）。
 * 命中附件时顺手取回它带的宽高，图片加载前就能占好位。
 */
function pickCover(diary: Diary): Cover | null {
  const bodySrc = firstImageSource(diary.content)
  if (bodySrc) {
    const attachment = diary.images.find((image) => image.src === bodySrc)
    return { src: bodySrc, width: attachment?.width, height: attachment?.height }
  }

  // 视频附件不进列表：没有封面图可用，塞一个 <video> 会把索引页变成播放器
  const first = diary.images.find((image) => image.kind !== 'video')
  return first ? { src: first.src, width: first.width, height: first.height } : null
}

/**
 * 日记列表条目（**摘要**，不是正文）
 *
 * 这一版之前，列表把每条日记的完整 Markdown 渲染进来：实测一页 10 条里有
 * 一条 711 张图，整页 48 屏、DOM 里 804 个 `<img>`。列表页的职责是「让人快速
 * 判断这条要不要读」，不是让人在索引页里读完正文。
 *
 * 因此这里只做三件事：**纯文本摘要** + **一张代表图** + **一个进入详情的入口**。
 * 完整正文、代码高亮、公式与全部附件仍然在 `/diaries/:id`——那里才是阅读的地方。
 *
 * 摘要用 `excerpt()`（与首页 `DiaryCard` 同一个工具），不在组件里另写一套截断
 * 逻辑：两处对同一份数据给出不同文本，才是真正难维护的状态。
 *
 * 排版：日期由上层分组落在编辑索引栅格的左轨；条目本身是「文字列 + 右侧缩略图」。
 * 文字列自上而下是「时刻 · 当日状态 → 标题 → 摘要」，缩略图与元信息行同顶。
 */
export async function DiaryEntry({ diary, timeZone }: DiaryEntryProps) {
  const locale = await getLocale()
  const chips = [diary.mood, diary.weather, diary.location, diary.topic?.name].filter(
    (chip): chip is string => Boolean(chip),
  )

  // 受密码保护时后端返回空正文；这里再显式挡一次，避免将来漏掉后从摘要泄出内容
  const readable = !diary.hasPassword
  const preview = readable ? excerpt(diary.content, EXCERPT_LENGTH) : ''
  const cover = readable ? pickCover(diary) : null

  return (
    <article className="diary-entry flex items-start gap-4 sm:gap-6">
      <div className="min-w-0 flex-1">
        {/*
          元信息行：时刻 → 心情/天气/地点/专栏 → 书签 → 阅读数。
          日期已由左轨（当天分组）给出，这里只留时刻，避免每条重复一遍完整日期。
          阅读数并入同一行，不再单独占一行 meta。
        */}
        <div className="meta flex flex-wrap items-baseline gap-y-1">
          <time dateTime={diary.publishedAt} className="font-medium text-[var(--text-heading)]">
            {formatTime(diary.publishedAt, timeZone)}
          </time>
          {chips.length > 0 ? <span className="meta-sep">{chips.join(' · ')}</span> : null}
          {diary.bookmark ? (
            <span className="meta-sep inline-flex items-center gap-1">
              <i className={iconClass('bookmark', 'size-[0.9em]')} aria-hidden="true" />
              {t(locale, 'diary.bookmark')}
            </span>
          ) : null}
          {diary.readCount !== null ? (
            <span className="meta-sep inline-flex items-center gap-1">
              <i className={iconClass('read', 'size-[0.9em]')} aria-hidden="true" />
              {tf(locale, 'meta.readCount', { count: diary.readCount.toLocaleString(locale) })}
            </span>
          ) : null}
        </div>

        <h3 className="text-rowtitle mt-2 max-w-[var(--measure-note)] font-sans text-[var(--text-heading)]">
          <Link href={notePath(diary.nid)} className="diary-entry__title-link link-quiet">
            {diary.title}
          </Link>
        </h3>

        {diary.hasPassword ? (
          <p className="text-small mt-2 text-[var(--text-secondary)]">
            {t(locale, 'diary.protected')}
            <Link
              href={notePath(diary.nid)}
              className="link-quiet underline decoration-[var(--accent-soft)] decoration-1 underline-offset-[0.25em]"
            >
              {t(locale, 'diary.unlock')}
            </Link>
          </p>
        ) : preview ? (
          /*
           * 纯文本，不是渲染后的 HTML：`line-clamp` 只负责「不同字号下都收在
           * 3 行」，真正的长度上限由 `EXCERPT_LENGTH` 决定。只靠 CSS 裁切
           * 会让完整正文仍然进 DOM——那正是要避免的。
           */
          <p
            data-diary-excerpt="true"
            className="text-small mt-2 line-clamp-3 max-w-[var(--measure-note)] text-[var(--text-secondary)]"
          >
            {preview}
          </p>
        ) : null}
      </div>

      {cover ? (
        <figure className={`mt-1 shrink-0 ${THUMB_BOX}`}>
          <CoverImage
            src={cover.src}
            alt={tf(locale, 'diary.coverAlt', { title: diary.title })}
            width={cover.width}
            height={cover.height}
            className="aspect-[4/3] w-full rounded-[var(--radius-sm)]"
            fallback={<span aria-hidden="true" className="size-full" />}
          />
        </figure>
      ) : null}
    </article>
  )
}
