# Folio Markdown 样式规范（0.7）

> 本文是 0.7 的 Markdown 排版规范：覆盖 GFM 全量（表格、任务列表、删除线、脚注、代码高亮）与 Mix Space 扩展（Callout / Banner / Details / Spoiler / Ins / 提及 / 相册 / 公式 / Mermaid），并定案字体栈、字号层级与间距体系。
>
> **与 `DESIGN-SYSTEM.md` 的关系**：视觉规范的权威仍是 `DESIGN-SYSTEM.md`；本文是它在 Markdown 域的展开与 0.7 定案记录。Token 值以 `tokens.css` 为准；两者冲突时先改本文再同步 §10。
>
> **状态标记**：`[现状]` 已实现且与代码一致；`[定案]` 本规范已裁决、**实现随任务卡 c_3dmlte 落地**；`[例外]` 有意偏离尺度之处，登记在案。落地后 `DESIGN-SYSTEM.md` §10 与本文同批收敛，不允许长期双轨。
>
> 输入：`docs/audits/MARKDOWN-STYLE-ISSUES-2026-12-08.md`（问题清单，30 条）与 Shiro / Kami 源码调研（卡 c_ckkm8x，结论见 §13）。
> 实现落地归任务卡 c_3dmlte「实现 markdown 样式基础（0.7 起步版）」，验收口径见 §11。

---

## 1. 原则

1. **正文永远墨色，层级靠字号 / 字重 / 留白**，不靠装饰线与底色堆叠（§1 设计语言的 Markdown 域应用）。
2. **内容本体不依赖 JS**：Spoiler 无 JS 可读、代码块无 JS 不截断、折叠块用原生 `details`、Mermaid 未渲染时是可读源码。渐进增强只做增强。
3. **一个语义一份实现**：Callout 配色只在 `containers.css`，引用竖线只在 `prose.css`（见 §7.3），代码外观只在 `code-block.css`。选择器必须命中渲染器真实产出的类名（`markdown-css-contract.test.ts` 守护）。
4. **字号不逐层相乘**：嵌套语境（引用、提示块、compact 变体）内的字号**就地定值**，em 只允许出现在「相对 `.prose` 根只有一层」的规则上（§3.3）。
5. **间距落在阶上**：块级间距只取 §4 的四档阶 + 已登记例外，不再手拍魔数。
6. **对比度与可达性沿用 §11 门限**：文字 ≥ 4.5:1，装饰 ≥ 3:1，最小可读字号 12px；交互一律键盘可达、`prefers-reduced-motion` 降级。

---

## 2. 字体栈定案

文章详情通过 `.prose--article` 使用 `--font-reading`（自托管朱雀仿宋 Regular，缺字回退 Noto Serif SC）；段落、列表和引用继承阅读字体。首页作者摘要使用相同字体。日记与自定义页面不启用该作用域。标题、表格、图注及交互卡片保留既有字体，`strong` 用无衬线 600，避免为只有 Regular 的朱雀合成粗体。字体来源、预览版状态与分片策略见 `DESIGN-SYSTEM.md` §5.2。

两条等宽栈的分工收口（问题清单 B1 / B2，§14.13 待定项）：

| 栈                          | 定义                                                                                                              | 服务对象                                                                                                                  | 状态                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `--font-code`（代码内容族） | 自托管 JetBrains Mono 打头，CJK 回退 Noto Sans SC（栈序实测约束见 §14.13，不得改动）                              | **一切承载代码 / 键位内容的等宽**：围栏代码块四处（正文、行号、文件名、语言标识）、**行内 `code`、`kbd`、`.katex-error`** | 行内 code / kbd 为 `[定案]`：跟进 `--font-code`，与代码块同字形 |
| `--font-mono`（装饰等宽族） | **删去 `'JetBrains Mono'`**，回归纯系统栈（`ui-monospace` → `SFMono-Regular` → `SF Mono` → `Menlo` → `Consolas`） | 只做「数字对齐 / 技术感」的装饰：ol 序号 `::marker`、标题锚点 `#`、相册与预览计数器、错误页详情                           | `[定案]`：两栈名字不再同名，从栈名即可读出分工                  |

- 同段落里行内代码与围栏代码块**必须是同一套字形**——行内 code 走系统栈、代码块走 JetBrains Mono 的现状是缺陷，不是风格。
- `--font-mono` 里从未托管的 `JetBrains Mono` 名字曾经造成「装饰场景拉丁字符实际命中自托管字体、文档却声称系统栈」的静默漂移（`code-fonts.css` 以 `@font-face` 注册了该族名）。删名后装饰场景回到真系统栈，观感差异（等宽小字装饰）可接受。
- 中文注释 / 字符串在代码里的字形由 `--font-code` 栈内的 Noto Sans SC 接手，与正文同一套自托管字体；此约束不因本次定案改变。

## 3. 字号层级

### 3.1 正文与标题比例尺

全部消费 `tokens.css` 既有角色，不新增字号 Token：

| 元素              | 字号                      | 行高                                     | 备注                                                                                                                                                                             |
| ----------------- | ------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 正文 `.prose`     | `--text-body`（16px）     | `--text-body--line-height`（1.7）        | 全断点统一，窄屏不压字号 `[现状]`（0.8 定案：17px/1.75 收到 16px/1.7，对齐 Shiro 紧凑感）                                                                        |
| `.prose h1`       | `--text-title`（24–28px） | 1.3                                      | 文章 h1 在页面层已由 `--text-headline` 承担，正文内 h1 少见                                                                                                                      |
| `.prose h2`       | `--text-h2`（24px）       | 1.3                                      | `[现状]`                                                                                                                                                                         |
| `.prose h3`       | `--text-h3`（18px）       | **`var(--text-h3--line-height)`（1.5）** | `[定案]`（C2）：h3 消费自己的伴生行高，修「Token 定义了 1.5 却被统一 1.3 覆盖」的失配；若视觉验收嫌松，改 Token 值并同步 §5 表，两处一批                                         |
| `.prose h4`       | **`1rem`（16px）**，600   | 1.5                                      | `[定案]`（C1）：h4 与正文同字号不可辨是真实缺陷；16px + 600 + `--text-heading` 与正文（16px / 400 / ink）以字号 + 字重双维区分（0.8 起与正文同字号，靠 600 字重区分）            |
| `.prose h5, h6`   | 同 h4 兜底                | —                                        | `[定案]`（C1 修正）：**渲染器把 h5/h6 钳到 h4**（`createRenderer` 的 `Math.min(4, …)`），正常内容不会产出 h5/h6；CSS 对它们兜底同 h4 样式，防作者手写 raw HTML 时落 globals 基线 |
| `.prose--compact` | `--text-small`（14px）    | 1.7                                      | AI 精读摘要；**删除 `<40rem` 的 `0.9375rem` 覆盖**——窄屏比桌面大是倒挂（B5）`[定案]`；行高随正文 1.75→1.7（0.8 定案）                                                            |

标题一律 `--font-sans` 600、`--text-heading`、`text-wrap: balance`；衬线只出现在 `.prose blockquote`（与全站规则一致）。

### 3.2 行内等宽元素的字号

`[定案]`（B1 / B3）：行内 `code`、`kbd` 一律 **`--text-code`（14px）固定值**，不再用 em 相对正文缩放。

- 现状 `0.875em` 在 17px 正文下 ≈ 14.9px，落进 13px 脚注区则 11.375px（跌破 12px 护栏，靠 `footnote-inner` 豁免存活）。固定 14px 后：正文内与代码块同字号（14px），脚注区内 ≥ 12px 达标，**该豁免条目随之删除**。（0.8 定案正文降到 16px 后此账不变：14px 固定值与正文基准无关。）
- `kbd` 保持描边（下边 2px）的控件拟态——kbd 是「按键」的拟物、code 是「内容」，分界写在注释里；二者字号、字族自此一致。
- 标题锚点 `#` 保持 `0.7em` 装饰字号（`opacity: 0`，仅 hover / focus 出现，属已登记的 decorative 白名单）；字族随 `--font-mono` 定案回到系统栈。

### 3.3 嵌套字号规则（禁复利）

`[定案]`（B4）：**em 只允许乘一层**。规则：

- 选择器**可能嵌套进另一条同样改字号的规则**时，不得再用 em——就地写定值（Token 或 rem）。
- 具体裁决：
  - `blockquote p { font-size: 1.02em }` **删除**；blockquote 本体的 `1.04em` **改为不缩放**（1em）——引用与正文同字号，层级靠衬线、颜色与左线表达。Shiro / Kami 的引用块同样不放大正文。
  - `.prose .katex { font-size: 1.04em }` 改为 `calc(var(--text-body) * 1.04)`——公式校正系数相对正文根固定，进引用 / 提示块不再二次相乘。
  - `.prose--compact :is(pre, table, blockquote) { font-size: 0.95em }` 允许保留：compact 根字号是固定 Token，此处是单层乘法，且 compact 域不与 blockquote 缩放叠加（上一条已归一）。
- 已知字面量字号例外登记（B6）：code-block 窄屏 `0.8125rem`（组件局部收缩，随 43.75rem 断点，见 §8）；`.ai-summary__text` 1rem/1.7（AI 卡组件域，不入正文比例尺）。

## 4. 间距体系（块间距阶）

`[定案]`（C3 / D6）：`.prose` 块级间距收敛为**四档阶**，全部相对正文行高（em），在 `.prose` 作用域以自定义属性声明（`--prose-gap-*`），规则只消费变量：

| 档                    | 值       | 用途                                                                                                                                                                           |
| --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--prose-gap-tight`   | `0.5em`  | 列表项之间、嵌套列表、任务列表行距 `[现状]`                                                                                                                                    |
| `--prose-gap`         | `1.35em` | 基准块距：`> * + *` 与段落 `[现状]`                                                                                                                                            |
| `--prose-gap-wide`    | `1.9em`  | 大块插入物上（下）方：裸 `pre`、`.code-block`、`.md-callout`、`.md-details`、`figure`、`.math-block`、`.mermaid-block`；以及 **h3 / h4 上方**（1.78em / 1.8em 两档近似值并入） |
| `--prose-gap-section` | `2.6em`  | h1 / h2 上方 `[现状]`                                                                                                                                                          |

已登记例外（不强行并入阶）：

- `hr`：`3em`——断章语义高于节标题，刻意的最大一档 `[现状]`。
- h2 后首个内容块收紧 `1.12em`——标题与其解释文字之间的「贴身」节奏 `[现状]`。
- 窄屏（`<40rem`）h2 上方 `2.1em`——唯一允许的窄屏间距覆盖 `[现状]`。
- `.footnotes` 上方 `3.5em`——文末附属区与正文的脱离距离 `[现状]`。
- `.md-banner` 上方 `2.1em` → **并入 `--prose-gap-wide`（1.9em）** `[定案]`。

## 5. 垂直节奏与锚点

- `scroll-margin-top` `[定案]`（C4）：由导航 Token 派生——`calc(var(--nav-topbar-height) + var(--space-6))`，不再写死 `6rem`。
- TOC 深度策略 `[定案]`（E3）：目录只收 h2 / h3；渲染器把标题钳到 h4、h4 起有锚点不进目录。三者（钳位、锚点、TOC 深度）是同一决定的三面，写进渲染器注释与本文，不得单独改动其一。

## 6. 行内元素规范

### 6.1 链接分型（D10）

链接不再笼统要求「下划线是唯一识别线索」，按四型定案：

| 型           | 识别线索（静置）                                                                      | hover                                                            | 代表                                                                                           |
| ------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 正文链接     | 文字 `--accent-strong` + 常显 1px 细线 `--edge-strong`（结构灰，装饰线不背 3:1 门槛） | hover 长出 2px 粗线 `--accent-strong` + URL 浮窗弹出（见 §13.1） | `.prose a` `[现状]`（文字对比度论证见 §14.3，不得回退 `--accent-soft`）                        |
| 功能性引用标 | `--accent-strong` 上标角标，**无下划线**（角标本身即线索）                            | 底色 `--accent-wash`                                             | `.footnote-ref`、`.insight-ref` `[现状]`                                                       |
| 提及徽章     | `--accent-wash` 底 + 平台前缀标签，**任何状态无下划线**                               | 底色换 `--surface-sunk` + 文字 `--accent-strong`                 | `.md-mention` `[现状]`；`mentions.css` 文件头「下划线 hover 出现」的注释与本表矛盾，随实现修正 |
| 图片链接     | 整图即点击区，无下划线                                                                | 预览光标 + 控件显现                                              | 相册 / 轮播 / 单图预览 `[现状]`                                                                |

第五种形态不在本表：**独占段落且文字就是 URL 的裸链接**升格成链接卡片，识别线索是整块边框而不是下划线，且**不弹 URL 浮窗**。见 §7.10 `[定案]`。

### 6.2 其余行内元素

| 元素           | 规范                                                                                                                                                            | 状态                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `strong`       | 600 + `--text-strong`                                                                                                                                           | `[现状]`                                                                                |
| `em`           | 斜体（中文语境仍可读，不替换为着重号）                                                                                                                          | `[现状]`                                                                                |
| `del` / `s`    | `--text-secondary`，无删除线以外的装饰                                                                                                                          | `[现状]`                                                                                |
| `mark`         | **底色改消费 `--mark-bg`**（消灭与 `.search-snippet mark` 的平行定义）；保留 padding 与 `--radius-xs`。搜索命中的 mark 与正文 mark 同 Token，差异只允许形状一层 | `[定案]`（D2）                                                                          |
| `ins`          | 语义「插入」：`--notice-banner-*` 底 + 虚线下划线，不加图标                                                                                                     | `[现状]`                                                                                |
| 行内 `code`    | `--font-code` + `--text-code` + `--code-surface` 底 + `--radius-sm` + `overflow-wrap: anywhere`                                                                 | `[定案]`（B1）                                                                          |
| `kbd`          | 同上字号字族 + 控件拟态描边                                                                                                                                     | `[定案]`（B3）                                                                          |
| `.katex-error` | 渲染失败回退为 `<code>`，自动获得行内码样式（现状即如此，非裸奔）；不新增专门样式，可读 TeX 源码即达标                                                          | `[现状]`（E2 修正：清单称「class 无样式」不准确，`<code>` 元素已被 `.prose code` 命中） |

## 7. 块级元素规范

### 7.1 列表与任务列表

- `ul` 圆点 4px `--accent-soft`、`ol` 序号 `--text-secondary` + `--font-mono`（装饰族）+ 0.85em `[现状]`（A7 已按代码为准）。
- 任务列表：checkbox **`0.875rem`（14px）** `[定案]`（D7，尺寸定值不再写死 px 字面量于语义上无出处之处——此处登记为「checkbox 物理尺寸」，与触控热区无关）；`accent-color: --accent`；完成项只降文字色不加删除线；`pointer-events: none`（读者不可改文章）`[现状]`。

### 7.2 引用

- 结构：左竖线 2px + `--text-secondary` + `--font-serif` + `font-style: normal` + lh 1.7 `[现状]`（A5 按代码为准；0.8 定案随正文行高 1.75→1.7，引用与正文同字号故同行高语义）。
- **竖线所有权** `[定案]`（D4）：竖线（颜色与粗细）归 `prose.css` 唯一所有——`blockquote` 从 `globals.css` 的 `rounded-rule-left` 体系退出，`prose.css` 用 `border-left` 直接实现，端点不做圆角（发丝圆端只用于水平分隔线）。`ai-gen` / 评论回复线的 rounded-rule 挂钩不受影响。此后「改 prose.css 里的引用颜色不生效」这一陷阱不复存在。

### 7.3 分隔线

`hr`：1px 虚线 `--edge-strong`、上下 3em `[现状]`。区块分隔优先留白，`---` 是作者的主动断章。

### 7.4 代码

- 围栏代码块：独立组件，结构 / 外观 / 三条硬约束（行号同行高、滚动只在 `__content`、复制取 `.line` 文本）见 `code-block.css` 头注释与 §10.1，本文不重复 `[现状]`。
- 行内 `code`：见 §6.2。
- 裸 `<pre>` 兜底 `[定案]`（D1）：兜底选择器在现有排除 `.code-block__content` 之外，**再排除 `.mermaid-block` 内的 `pre`**——Mermaid 未渲染态是「容器虚线框 + 可读源码」，源码不再套第二层边框圆角（框中框缺陷）。容器框与源码排版的分工：框归 `.mermaid-block`，源码排版（字号 / 行高 / padding）由 `.mermaid-block pre` 一条规则给出。
- 折叠与复制的渐进增强约束沿用 §10.1，不得把 `max-height` 写成无条件 `[现状]`。

### 7.5 表格

表格是数据 UI，有自己的字号阶（D8 定案，数值即现状）：

- `th`：`--text-caption`（13px）+ 600 + `--tracking-wide` + 大写 + `--text-secondary` + `--edge-strong` 底线。
- `td`：`--text-small`（14px）/ lh 1.5，行分隔 `--edge`，末行无底线。
- 内边距 `0.6em 0.9em`；对齐交给 GFM `align` 属性，**CSS 不得声明 `text-align`**（会压平作者的居中 / 右对齐——防误修条款，见问题清单 F 组）。
- 宽表：`.md-table` 外壳横向滚动，`max-content` 排开不压列，`overscroll-behavior-x: contain` `[现状]`。

### 7.6 图片与媒体

- `figure` 只有上下间距（并入 `--prose-gap-wide`，现状 2em → 1.9em `[定案]`），无边框；`figcaption` 居中 + `--text-caption` + `--text-secondary` `[现状]`。
- 相册 / 轮播 / 预览层归 `media.css`，反色浮层是 §14.3 登记的唯一调色板直用例外 `[现状]`。
- 图片尺寸用附件元数据真实值、按完整地址匹配；拿不到就一个属性都不加（AGENTS.md 图片铁律）。

### 7.7 公式与图

- `.math-block` `[定案]`（E1）：显式给 `margin-block: var(--prose-gap-wide)`，横向滚动沿用 `.katex-display` 的 `overflow-x: auto` 策略；渲染器保留该 div（无 JS 时公式仍有结构）。
- `.katex` 字号见 §3.3；Mermaid 渲染取色由 `mermaid-hydrator.tsx` 解析 Token 为 sRGB `[现状]`。

### 7.8 提示类块（Callout / Banner / Details / Spoiler）

- 语气 → 颜色映射只在 `containers.css`；`--notice-tone`（装饰，≥3:1）与 `--notice-ink`（文字，≥4.5:1）必须分开 `[现状]`。
- **正文字号统一 `--text-body`** `[定案]`（D3）：Callout 与 Banner 的差异只在形态（标题栏块 vs 圆点通栏），不在字号——同一提示家族两种正文字号是缺陷。Banner 通栏形态靠圆点 + 底纹 + 无标题区分，正文字号回到正文档。
- Details / Summary：原生语义、键盘可达、打印时展开（`details-print-enhancer`）`[现状]`。
- Spoiler：无 JS 完全可读，`data-spoiler-ready` 后才模糊可展开；禁止任何「默认不可见」的实现 `[现状]`。

### 7.9 脚注与提及

- 脚注：交互全 CSS（`:target` / `:hover` / `:focus-visible`）、双向跳转、多次引用显示「第 N 处」`[现状]`；行内码字号豁免随 §3.2 定案删除。
- 提及：`{GH@name}` / `{TW@name}` / `{TG@name}` 三前缀、前缀标签 ≥ 12px、链接语义 `[现状]`；注释矛盾见 §6.1。

### 7.10 链接卡片（mx 扩展）

**命名对齐上游**（不做特立独行的词）：数据层叫 `enrichment`（core 的模块、`EnrichmentResult`、`enrichments` 表），渲染层叫 `link-card` / `LinkCard`（Yohaku / Shiro / Kami / mx-cli 同一套）。上游源码里**没有任何连写 `linkcard` 的标识符**，唯一连写的是 npm 包名 `@haklex/rich-renderer-linkcard`；本文与代码一律用 `link-card` + `md-link-card`。

**一句话：卡片是正文里的一块软板，不是 UI 组件，也不是脚注的装饰。** 版式直接对齐 Kami / Shiro 的 `link-card`：**居中、上限 32rem、浅灰软底、8px 圆角、左边标题 + 摘要、右边一张 3.5rem 方图**。没有 kicker 行、没有星标 / 属性行、没有阴影——上游两家都没有，卡片上每多一行，正文就多一份和文章抢注意力的东西 `[定案]`。

尺寸对照（上游 → 这里）：Kami `390px / 84px 高 / 8px 圆角 / 15px 标题 / 13px 摘要单行`；Shiro `32rem / 6.5rem 高 / 12px 圆角 / 18px 标题 / 15px 摘要两行 / 56px 方图`。Folio 取中间并全部走 Token：`32rem` + `margin-inline: auto`、`--radius-md`（8px）、`--text-body` 标题（最多两行）、`--text-caption` 摘要（最多两行）、`3.5rem` 方图、底色 `--surface-sunk`（hover 抬回 `--surface-raised`）。不引入 `backdrop-filter`：纸面上不需要玻璃感。

**触发**：两条入口，判据都只有一条——**「这一处除了这条链接没有别的东西」** `[定案]`。

1. **独占段落**：段落里只有这一个链接节点（`[文字](url)` 和裸 URL 都算）。与上游同判据：Shiro 的 `MParagraph` 判 `children.length === 1`，core 的 `pickSingleLinkParagraph` 判「段落里正好一个 link token」，都不看链接文字。句中的链接一律保持正文样式。
2. **脚注引用处**：正文里写 `[^1]`、定义里那条**就是一条 URL** 时，卡片渲染在**引用所在的段落后**（对齐 Kami 的 `footnoteRef` 规则）。脚注列表里那条链接仍然是链接——列表是出处的清单，不该变卡片墙。

**数据**：入参是 `renderMarkdown(md, locale, { enrichments })`。类型名 `EnrichmentResult` 直接取自 mx core（只声明卡片消费的字段，`id` / `captureImage` / `links` / `raw` 不声明但可接受多传），不另造 `LinkCardData` 之类的新名字，**键是文档里那条 URL 的原文**。

取数链路：详情接口（post / note / page）在 v2 形态下把整张表挂在**响应根**上（v13+ 才搬进 `meta`），`adapters/enrichment.ts` 负责 snake / camel 双读并丢掉无标题条目，领域层落到 `ArticleDetail.enrichments`，页面原样交给 `renderMarkdown` `[现状]`。

**两种形态** `[定案]`：

| 形态   | 修饰类     | 判定                                                                                       | 版式                         |
| ------ | ---------- | ------------------------------------------------------------------------------------------ | ---------------------------- |
| 默认   | （无）     | 其余（github / arxiv / leetcode / **self** / web…）                                        | 文字左、3.5rem 方图右        |
| poster | `--poster` | `movie` / `tv` / `book` / `music` / `album` / `song`，以及 `media` / `book` / `music` 三类 | 2:3 竖图左（4.5rem）、文字右 |

站内链接（`category: 'self'`）走**默认档**：相关阅读是一组卡片，不是一组下划线；没给 `thumbnailImage` 就不出图位，所以站内卡片是纯文字的同一张卡 `[定案]`。

**字段纪律** `[定案]`：

- 标题最多两行（`--text-body` / 500），摘要最多两行（`--text-caption` / `--text-secondary`）。两者都 `line-clamp`，卡片高度必须可预期。
- 图只取一张：默认档用 `thumbnailImage`（方图），poster 档用 `previewImage ?? thumbnailImage`（竖图）。缺图就不出图位，不留灰块。
- **`attributes` 不渲染**：星标、fork、评分、语言这些交给正文或列表页去说，卡片上不放第三行信息（Kami / Shiro 同样不渲染）。
- `color`（provider 主色）不消费：0.7 的卡片是单色的，正文里唯一的彩色是强调色，卡片只在 hover 时让标题取 `--accent-strong`。

**占位与失败** `[定案]`：

- 本站**确实开了卡片**（`enrichments` 非空）、但这条 URL 没解析出来时，产出 `--missing` 占位卡：与真卡同宽同骨架，虚线边区分「还没有内容」，顶部标签显示主机名。
- 占位卡里写固定文案 `API 存在问题稍后打开也许就能够看到呢～`，**走卡内文字，不走 toast**——卡片的失败就该长在卡片的位置上，漂浮通知会盖住正文且不可回看。
- 灰条是**静态**的：这是失败态，不是加载中。永远转下去的骨架屏正是本项目在 Kami 上见过的那种坏形态，不做。
- 整张表是空的（本站没有这项能力 / 整篇刚导入）时**不报错**，保持普通链接——满篇红字比没有卡片更糟。空表与不传在渲染结果上逐字节相同（`tests/link-card.test.ts` 守护）。

**归属与边界**：

- 样式只在 `link-card.css`；打印避断归 `print.css`，强制色边界归 `forced-colors.css`（各自只有一个归属文件）`[现状]`。
- 链接卡片的 URL 浮窗（§6.1 / `link-pop.css`）**不再触发**——卡片自己就是 URL 的视觉表达，弹窗是同一句话说两遍 `[定案]`。
- 未做：iframe 类嵌入（tweet / bilibili / youtube / gist）、GitHub 文件嵌入（`blob` + `#Lx-Ly` 拉源码渲染）。它们不是卡片，是另一类块，留给后续批次。

## 8. 断点与响应式

- 全站断点 40 / 48 / 64 / 80rem（§6.6）；`.prose` 域内允许的响应式差异**只有**：窄屏 h2 间距（§4 例外）与 compact 变体（删除倒挂覆盖后无窄屏字号规则）。
- **`43.75rem`（700px）登记为 code-block 组件专用局部尺寸条件** `[定案]`（D5）：代码块的最小可用宽度由「行号槽 + 代码列」决定，收缩内边距与行号的阈值不随排版断点走，属 §6.6「组件内部局部尺寸条件」，写入 `code-block.css` 注释与本文，不并入断点系统。

## 9. 渲染契约（CSS 与渲染器的挂钩）

新增扩展五步检查沿用 §10.2。本文补充三条定案：

1. 渲染器产出的每个 `md-*` / 结构类名必须在 CSS 有真实命中方，反之 CSS 不得保留无生产者的类（`markdown-css-contract.test.ts`）。
2. `.prose .spoiler` / `.prose .callout` 这类旧选择器**不得复活**——它们会以更高特异度压过渐进增强状态机（历史回归，测试守护）。
3. 标题钳位 / 锚点 / TOC 深度三位一体（§5），改其一必须三处同批。

## 10. 决议对照表（问题清单 → 本规范）

| 清单条目                        | 决议                                                                                                    | 本文位置                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| A1–A9 文档漂移                  | §10 全部按代码修正；行号引用改符号引用；A9 随 B1 定案后 `--text-code` 消费者重新包含行内代码            | `DESIGN-SYSTEM.md` §10（随本文落地同批改） |
| B1 行内 code 字体               | 跟进 `--font-code` + `--text-code`                                                                      | §2 / §3.2                                  |
| B2 `--font-mono` 同名漂移       | 删 `JetBrains Mono`，装饰族回归系统栈                                                                   | §2                                         |
| B3 kbd 分界                     | 控件拟态（描边保留），字号字族与 code 一致                                                              | §3.2 / §6.2                                |
| B4 em 复利                      | 禁复利规则 + 三处具体裁决                                                                               | §3.3                                       |
| B5 compact 窄屏倒挂             | 删除 `<40rem` 覆盖                                                                                      | §3.1                                       |
| B6 杂散字号                     | 两处登记例外                                                                                            | §3.3                                       |
| C1 h4–h6 塌缩                   | h4 = 1rem/600；h5/h6 CSS 兜底同 h4；渲染器钳位保留（清单「fixture 产出 h5/h6」系误判，渲染器已钳到 h4） | §3.1                                       |
| C2 h3 行高失配                  | h3 消费 `var(--text-h3--line-height)`                                                                   | §3.1                                       |
| C3 节奏魔数                     | 四档阶 + 例外登记                                                                                       | §4                                         |
| C4 scroll-margin 写死           | 导航 Token 派生                                                                                         | §5                                         |
| C5 锚点字号                     | 保持 0.7em 装饰字号（白名单），字族随 B2                                                                | §3.2                                       |
| D1 Mermaid 双框                 | 裸 pre 兜底排除 `.mermaid-block`                                                                        | §7.4                                       |
| D2 两种 mark                    | prose mark 消费 `--mark-bg`                                                                             | §6.2                                       |
| D3 提示块字号                   | 统一 `--text-body`                                                                                      | §7.8                                       |
| D4 引用竖线归属                 | 回归 `prose.css`，退出 rounded-rule-left                                                                | §7.2                                       |
| D5 43.75rem 断点                | 登记为 code-block 专用局部条件                                                                          | §8                                         |
| D6 提示块间距                   | 并入 `--prose-gap-wide`                                                                                 | §4                                         |
| D7 checkbox 14px                | 定值 `0.875rem` 并登记语义                                                                              | §7.1                                       |
| D8 表格字号阶                   | 数值即规范，显式成文；`text-align` 禁令明示                                                             | §7.5                                       |
| D9 `--inline-code-ink` 名不副实 | **改名 `--scrim-ink`**（真实用途是 donate / 精读窗口遮罩底），三个消费者同批迁移                        | §12                                        |
| D10 链接族不统一                | 四型分表                                                                                                | §6.1                                       |
| E1 `.math-block` 无样式         | 显式一条规则                                                                                            | §7.7                                       |
| E2 `.katex-error`               | 维持现状（`<code>` 已命中行内码样式；清单「无样式」系误判）                                             | §6.2                                       |
| E3 TOC 深度                     | 钳位 / 锚点 / TOC 三位一体成文                                                                          | §5 / §9                                    |
| F 组五条                        | 全部保留为「防误修」条款，散见各节                                                                      | §3.1 / §7.5 / §7.4 / §7.8                  |
| 调研 §13.1 各条                 | 已并入定案 / 试点 / 实现清单                                                                            | §13.1                                      |

## 11. 实现清单（c_3dmlte 的验收口径）

落地按「先文档后代码」分三批，每批同批更新 `DESIGN-SYSTEM.md` §10：

1. **文档批**：`DESIGN-SYSTEM.md` §10 修正 A1–A9（含符号引用）；§5.2 / §14.13 随 B2 定案更新。
2. **CSS 批**：§3（字号定案）、§4（间距阶 + `--prose-gap-*`）、§6 / §7（D1–D4、E1）、§8（断点登记）；同批跑 `pnpm test`（`markdown-css-contract` / `design-tokens` / `small-fonts` / `typography-contract` 必须绿，新增约束同步契约测试）。
3. **渲染器批**：§5（锚点 / TOC 注释）；`--scrim-ink` 改名迁移（D9）。

视觉验收用 `/visual-tests/markdown` 样张 + `scripts/visual/*.mjs`（Dev Server，不 `next build`）；样张需补 h4 独立级、引用内行内码、blockquote 嵌套、`math-block` 四处覆盖（对应 C1 / B1 / B4 / E1）。未实测的性能与观感结论一律写 `NOT TESTED`。

调研采纳项并入对应批次：§4 首尾块贴边 + §7.1 `li > p`（CSS 批）、§6.1 链接 hover 生长动效与 §7.5 zebra（CSS 批）、§7.2 日记通栏引用（CSS 批，标注 `[试点]`；首字下沉试点已撤，见 §13.1）、折叠高亮行自动滚动（渲染器批，`code-block-enhancer`）。

**链接卡片（§7.10）单独一批**（与上面三批解耦，可独立落地/回退）：`link-card.css` + `lib/content/link-card.ts` + `renderMarkdown` 的 `enrichments` 入参 + 样张五例（repo / issue / self / movie / paper）与「无数据」反例。验收口径：`tests/link-card.test.ts` 全绿、`markdown-css-contract` 不新增孤儿类、`/visual-tests/markdown` 亮暗各截一次图存档。

## 12. Token 变更登记

本文定案涉及的 Token 变更（全部随实现批落地，`tokens.css` 与 §12 流程同批）：

- 新增：`--prose-gap-tight` / `--prose-gap` / `--prose-gap-wide` / `--prose-gap-section`（`.prose` 作用域自定义属性；em 相对正文行高，不是 `--space-*` 网格成员，不参与 UI 节奏）。
- 改名：`--inline-code-ink` → `--scrim-ink`（消费者：`reading.css` 三处遮罩底）。
- 修改：`--font-mono` 删 `'JetBrains Mono'`。
- 删除豁免：`small-fonts` 白名单中 `.prose code` 的 `footnote-inner` 条目（固定字号后不再违反 12px 护栏）。

## 13. Shiro / Kami 调研结论与裁决（卡 c_ckkm8x）

> 源码级调研（Shiro `apps/web/src/components/ui/markdown/`、Kami `src/components/ui/Markdown/` 与 `src/assets/styles/`）的完整清单由调研卡持有；本节只登记**影响本文定案或进入实现清单**的裁决。总体基调：Folio 现有 prose.css 已覆盖 80% 且更克制，两者真正值得取的是少数交互增强与排版细节，不是基础排版。

### 13.1 已并入定案

| 调研结论                                                                                                                   | 裁决                                                                                                                                                                                                                                                                                                | 落点               |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `.prose > *:first-child { margin-top: 0 }` / last-child `margin-bottom: 0`（Shiro 有，Folio 只在 blockquote 内部做了）     | 采纳：首尾块贴边，防页头 / 文末多余空档                                                                                                                                                                                                                                                             | §4（随间距阶实现） |
| `li > p { display: inline }`（Kami）：列表项内单段落不产生额外块距                                                         | 采纳：仅限 `li` 的**唯一子元素**是单段时；多段列表仍保持块距                                                                                                                                                                                                                                        | §7.1               |
| Shiro 链接 hover 动效语言：下划线 / 背景线从左侧生长（`background-size 0→100%`，纯 CSS）                                   | 采纳动效、不采纳其静置方案——Folio 的下划线是唯一识别线索（§14.3 的 ≥3:1 约束），Shiro 的中性 20% 淡线不达标。实现为：静置保持现 `--accent` 下划线，hover 的加粗改用**背景线从左向右生长**替代 thickness 跳变（`prefers-reduced-motion` 下降级为直接变粗）                                           | §6.1               |
| Shiro 表格 zebra：tbody 偶数行极淡底纹                                                                                     | 采纳为可选层：`color-mix` 从 `--edge` 派生极淡纹，与现有 `border-bottom` 行线叠加；不上表头吸顶                                                                                                                                                                                                     | §7.5 `[定案]`      |
| 图片 zoom overlay 用页面底色而非纯黑（Shiro medium-zoom 配色思路）                                                         | 采纳：`.md-preview` 遮罩已有 `--media-preview-bg`（ink 派生），本次不改遮罩色——但登记一条「遮罩色若再调，先试 `--surface` 系而非黑」的方向性注记                                                                                                                                                    | §7.6               |
| 日记变体的「负边距通栏引用 + 首字下沉」（Shiro `.markdown--note` / Kami，serif 配合）                                      | 采纳为 `.prose--diary` 试点：blockquote 通栏（负边距撑出页边 + accent 8% 底、去竖线），首段 `::first-letter` 下沉（2.4em，serif）；**普通 `.prose` 不动**。试点观感经视觉验收后才升为正式规范。**首字下沉经观感否决已撤**（用户不要首字大字，首段回归普通 2em 缩进，`36ab060`），通栏引用保留待复核 | §7.2 `[试点]`      |
| Shiro 代码块折叠时若有 `.highlighted` 行，自动滚动到该行居中                                                               | 采纳进实现清单（`code-block-enhancer` 增强项，纯 JS 交互不改 CSS）                                                                                                                                                                                                                                  | §11                |
| Shiro 正文链接 hover 弹 URL 浮窗（`MarkdownLink` + `FloatPopover`：floating-ui 定位、motion/react 动画、内容为 href 原文） | 采纳交互、不采纳依赖：定位用 fixed + 视口钳制（下方优先、放不下翻上方）替代 flip/shift，动画用 CSS keyframes（进场 y:10px→0 + 淡入、back-out 微回弹近似 spring 300/20；退场 0.2s 淡出）。触屏不弹。锚点 / 脚注 / 提及 / 图片链接与站内相对链接不弹。实现为 `link-url-enhancer` + `link-pop.css`     | §6.1               |

### 13.2 评估后不采纳（防复刻式误修）

| 调研点                                                             | 不采纳理由                                                                                                          |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Shiro 无文件名时代码块只留右下角语言标识、去掉标题栏               | Folio 的 bare 形态保留窄控制带是为复制按钮提供稳定落点（触屏可达），且「header 消失」会让复制行为失去锚点；现状更对 |
| Shiro 复制按钮 hover 才出现                                        | 触屏无 hover 会点不到；Folio 常驻方案是有意为之                                                                     |
| Kami `pre::before/::after` 装饰横线、del 的 blur 彩蛋              | 纯装饰 / 语义混乱                                                                                                   |
| Shiro 外链 favicon 前缀 + tooltip                                  | 运行时额外请求（favicon），与零第三方请求方向冲突；tooltip 引入 JS，收益低                                          |
| Kami 语言配色染标题栏底色                                          | Folio 语言标识走中性次级色，按语言染色引入无必要的大面积 accent                                                     |
| Shiro mark 的 scroll-driven 逐字点亮                               | 可作为远期增强注记（`@supports (animation-timeline: view())` 有优雅降级写法），不进 0.7                             |
| Shiro/Kami 的客户端渲染架构（markdown-to-jsx、daisyUI、CDN Prism） | 与 RSC 直出零运行时依赖方向相反，整体不适用                                                                         |

### 13.3 印证现状（不改，防止误修）

- 两者的标题都无装饰线、无边框——印证 Folio h2 删线只留留白的方向。
- Callout/Banner 的「底色 / 边框 / 图标三档同色系」与 Folio 的 tone→`color-mix` 单变量派生同思路，Folio 的抽象版本（明暗共用一份规则）更优。
- 标题锚点 hover 才显示、spoiler 的渐进增强、KaTeX 官方 CSS 零自定义——三处现状与调研一致。
- 代码块结构同构：Shiro 的 `.line { display:block; ::after ' ' }` 撑空行手法与 Folio 相同；Folio 的行号槽 / `tabular-nums` 比它完整。
