# Folio Design System · Modern Reading × Warm Paper × Lavender Blue

> **Modern Reading first · Less is more.** Warm Paper 与 Lavender Blue 是克制的视觉气质，编辑排版与玻璃材质都只为阅读和操作服务。
> 这份文档是「改之前先读、改之后要同步」的唯一设计口径。任何视觉决定若与本文冲突，以本文为准；本文没写的，先补文档再写代码。

> **2026-12-01 Foundations 重建（v0.6）**：把「有 Token、没系统」这件事一次性收敛。① 配色从中性暖纸 + 薰衣草蓝改为**中性白 / 锌灰墨 + 靛蓝强调**，暗色独立取值；移除纸张颗粒与环境光，装饰只保留玻璃与友链明信片。② 字号重排为 display 36–56 / pageheading 32–40 / headline 28–34 / title 24–28 / rowtitle 20 / h2 24 / h3 18 / body 17 / lead 18 / small 14 / caption·meta 13 / code 14；**全站标题改无衬线 600**，衬线只留给首屏身份名、`.prose blockquote` 与明信片。③ 新增封闭尺度：间距 `--space-1…12`（4px 基数）、圆角 sm/md/full、阴影 flat/raised/overlay、层级 `--z-*`、动效 fast/base/slow、行高四档、字距三档、字重 400/500/600。④ 组件派生色（mark / inline-code / code-block / media / notice-banner）全部收进 tokens.css，组件 CSS 的 `color-mix()` 从 65 处降到 27 处，剩余为 notice tone、便利贴、文章封面、明信片与强制色五类参数化例外。⑤ 断点统一为 range 语法（`width >= / <`），CSS 里的 `640px`、`47.9375rem`、`39.999rem` 全部归到 40/48/80rem。⑥ 测试从逐值锁死改为「规则 + 基线」：新增 `design-scale.test.ts` 守间距网格、z-index、动效、断点与颜色派生。同步 §3–§6。

> **2026-12-11 排版收敛（0.8）**：正文 17px/1.75 → **16px/1.7**（lead 伴生 1.75→1.7，relaxed 档随之收为 1.7），display 上限 56 → **48px**（clamp 重算为 `1.95rem + 1.5vw`，起点 36px 与中段生效区间 320–1120px 不变，斜率放缓）；对齐 Shiro 的紧凑阅读感。随动：上标角标（`.footnote-ref` / `.insight-ref`）0.72em → **0.75em**（16px 正文下 = 12px，守住 §14.7 护栏）、`.md-mention::before` 0.71em → **0.75em**、引用与 compact 及各说明文字的写死 1.75 行高同批收到 1.7。

---

## 1. 设计语言

| 角色     | 原则           | 承担什么                             | 视觉表达                               |
| -------- | -------------- | ------------------------------------ | -------------------------------------- |
| 阅读核心 | Modern Reading | 清晰层级、舒适行宽、自然留白、低干扰 | 让内容先于界面被看见                   |
| 气质底色 | Warm Paper     | 页面底色与阅读表面的温度             | 中性微暖纸色，不模拟旧纸或做强烈纹理   |
| 编辑编排 | Editorial      | 标题层级、节奏、少量衬线与发丝线     | 用排版建立秩序，不靠装饰堆叠           |
| 交互识别 | Lavender Blue  | 链接、焦点、选中态与必要的操作反馈   | 小面积使用，正文保持墨色               |
| 工具材质 | Frosted Glass  | 导航、工具浮标与确有需要的浮层       | 局部半透明纸色玻璃；不进入阅读内容区域 |

设计以**少即是多，现代阅读优先**为核心：先保证内容层级、可读性与浏览节奏，再决定是否需要视觉装饰。能用留白表达分组时，不再叠加边框或卡片；重复出现的卡片、分隔线和强调色必须提供实际辨识或操作价值，否则删除。暖纸只是克制的页面气质，不是复古主题；衬线、细线与纸纹都作为辅助，不得与正文争夺注意力。

具体约束：

1. 版面服务阅读：标题、正文与元信息有明确层级；列表优先以一致间距组织内容，不为每一项增加容器外框。
2. 材质退后：正文不铺明显颗粒，不使用旧化、泛黄或仿扫描纸效果；阅读表面保持安静。
3. 主题色（Lavender Blue）承担交互识别，**不做大面积填充**；正文永远是墨色。
4. 冰面只给「需要压住滚动内容」的局部，**不做全屏玻璃、不给正文卡片**。友链明信片卡是这条规则的验证案例：它曾经用 `.glass-control` 做邮票纸面，改成「明信片 + 独立邮票」后**已完全退出冰面**，纸面改由暖纸底色 + 纸纤维 + 发丝边构成。内容卡片不得再以任何理由引入玻璃。
5. 装饰必须有理由：无统计卡片、无渐变按钮、无位移悬浮、无霓虹。

---

## 2. Token 分层

```
src/design-system/tokens/tokens.css      ← 唯一色值/字号/间距/圆角/阴影/动效/材质/字体栈来源
src/design-system/styles/fonts.css       ← 只声明 @font-face（自托管中文 Web Font），不含语义变量
src/design-system/styles/material.css    ← 材质实现（颗粒、环境光、纸面、冰面）
src/design-system/styles/{motion,prose,code-block,media,footnotes,mentions,containers}.css
src/design-system/styles/{print,forced-colors}.css  ← 印刷与系统高对比度，各自只包一个媒体查询
src/app/globals.css                      ← base 层：元素默认样式 + 少量结构化类
src/features/*/[component].css           ← 组件专属样式（当前：friends/friend-postcard.css），
                                           由 globals.css 顶部 @import 汇总引入
```

组件专属样式不进 `design-system/styles/`：那一层是站点级材质与排版，可整体关闭；单个页面/组件的规则留在自己的 feature 目录，一个组件一个文件，`globals.css` 只做入口汇总。

四层结构（与 `tokens.css` 顶部注释逐条对应，改层级先改两处）：

1. **`@theme`** — 调色板 / 字体 / 字号 / 版心 / 间距 / 圆角 / 阴影 / 动效。Tailwind v4 会同时生成工具类（`bg-paper`、`text-ink-muted`、`text-display` …）。
2. **`:root` 语义别名** — `--surface*`、`--text-*`、`--edge*`、`--accent*`、`--state-*`、`--focus-ring*`、`--reading-surface`、`--code-surface`。这是**全站共用**的一层：任何组件都可以消费。
3. **组件专属** — `--nav-*`（导航族：`site-nav` / `toolbar-dock` / `site-nav-menu`）与 `--note-*`（Markdown 容器族：`containers.css`）。这一层只允许**对应组件族内部**消费，页面与其它组件不得借用：`--nav-backdrop` 出现在正文卡片上，就说明有人拿错了层。
4. **材质** — `--material-*`（颗粒、环境光、冰面参数），只由 `material.css` 消费；整层可关闭（见 §7）。

组件消费规则（按层，不按"新旧"）：

- 业务组件（页面、功能组件）**只用第 2 层**或 `@theme` 生成的工具类。
- 第 3 层只在自己的组件族里消费：`--nav-*` 的消费者是 `globals.css` 的 `.site-nav` / `.toolbar-dock` 样式块与 `material.css` 的 `.glass-nav`；`--note-*` 的消费者是 `containers.css`。
- **任何层都不直接引用 `--color-*` 调色板**。唯一例外是 `media.css` 与 `reading.css` 的反色浮层（`--color-ink` / `--color-paper`），由 `tests/design-color-system.test.ts` 的例外清单逐条登记，新增例外必须先说服这张表。

铁律（守护范围与盲区逐项列在 §14.9，不要笼统理解为"全都有测试"）：

- 组件层不出现 HEX / `rgb()` / `hsl()` 字面量。TS/TSX 与 CSS **都**检查（CSS 侧豁免 `tokens.css` 自身，它才是色值的合法来源）。
- 组件层不出现 `dark:` 变体，暗色只覆盖 token。TS/TSX 与 CSS 都检查。
- 任何 `var(--x)` 必须有定义（排除第三方前缀 `--tw-/--shiki/--katex/--mermaid/--hljs`）。
- 本文与 `tokens.css` 必须同步：文档引用的 Token 必须存在、声明为精确值的必须相等、§13 的路径必须真实（`tests/design-doc-sync.test.ts`）。

---

## 3. 色彩

亮色是**中性白 + 锌灰墨 + Clear Periwinkle（2026-12 起）**，暗色是**近黑 + 柔白 + 提亮 Periwinkle**。两套独立取值，
不是亮色反相：暗色底更接近黑、强调色更亮、阴影纯黑。旧版暖纸颗粒与薰衣草蓝已移除——
颗粒让页面偏复古，与「现代的优质阅读」方向冲突；旧靛蓝强调（#4f46e5）也已在 2026-12 被 Clear Periwinkle 替换。

### 3.1 亮色（默认，`:root`）

| 角色       | Token                   | 值        | 用途                                                                       |
| ---------- | ----------------------- | --------- | -------------------------------------------------------------------------- |
| 页面底     | `--color-paper`         | `#fbfaf7` | `body`、`--surface`                                                        |
| 抬升面     | `--color-paper-raised`  | `#fafafa` | 卡片、浮层、`--nav-backdrop` 基色                                          |
| 最高面     | `--color-paper-lift`    | `#ffffff` | 阅读纸面、浮层内缘                                                         |
| 下沉面     | `--color-paper-sunk`    | `#f4f4f5` | 代码块、空状态、`--code-surface`                                           |
| 信封纸     | `--color-friend-paper`  | `#f4f1ea` | 友链明信片专用暖纸（`--pc-paper-bg`），比页面底更暖一档                    |
| 冰         | `--color-frost`         | `#e4e4e7` | 只服务 `--edge-frost`（阅读纸面外框、浮层描边）                            |
| 正文       | `--color-ink`           | `#27272a` | 段落。纸面 14.89                                                           |
| 强正文     | `--color-ink-soft`      | `#18181b` | 强调段、`strong`。纸面 17.72                                               |
| 次级       | `--color-ink-muted`     | `#52525b` | 一切需要读的次级文字，含 13px meta；全表面 ≥ 4.5:1（最差 wash 6.96）       |
| 装饰       | `--color-ink-faint`     | `#8b8b94` | 图标、分隔点、图表线、未激活控件（非文本 ≥ 3:1，最差 wash 3.04）           |
| 标题       | `--color-heading`       | `#09090b` | h1–h6、卡片标题                                                            |
| 边界       | `--color-line`          | `#e4e4e7` | 1px 实线分隔                                                               |
| 强边界     | `--color-line-strong`   | `#d4d4d8` | 需要更清楚的分隔、输入描边                                                 |
| 主题色     | `--color-accent`        | `#657eb8` | 交互边界 / 填充（非文本 ≥ 3:1，纸面 3.85，frost 3.16 为物理天花板）       |
| 主题浅     | `--color-accent-soft`   | `#9fb2dd` | 装饰：列表圆点、引用左线、mark 与导航 hover / 光斑的混合基色              |
| 主题深     | `--color-accent-strong` | `#4c6497` | **唯一可用于文字的强调色**；全表面 ≥ 4.5:1（最差 frost 4.63）             |
| 主题洗     | `--color-accent-wash`   | `#f0f3fa` | 选中底、标签底、`::selection`                                              |
| 主题线     | `--color-accent-line`   | `#d5def0` | kicker 前短横线、引线                                                      |
| 主题按     | `--color-accent-active` | `#3f547f` | `.folio-btn--accent` 的 hover 加深态                                      |
| 危险       | `--color-danger`        | `#b91c1c` | 经 `--state-danger` 消费；纸面 6.47                                        |
| 警告       | `--color-warning`       | `#854d0e` | 经 `--state-warning` 消费；纸面 6.85                                       |
| 成功       | `--color-success`       | `#166534` | 经 `--state-success` 消费；纸面 7.13                                       |
| 信息       | `--color-info`          | `#1d4ed8` | 经 `--state-info` 消费；纸面 6.70                                          |
| 便签鼠尾草 | `--color-note-sage`     | `#d1fae5` | Tags 索引签纸色                                                            |
| 便签灰蓝   | `--color-note-blue`     | `#dbeafe` | 同上                                                                       |
| 便签陶土   | `--color-note-clay`     | `#ffe4e6` | 同上                                                                       |
| 便签麦芽   | `--color-note-ochre`    | `#fef3c7` | 同上                                                                       |
| 便签米色   | `--color-note-cream`    | `#ffedd5` | 同上                                                                       |

### 3.2 暗色（`[data-theme='dark']`，近黑，不是反色）

| 角色       | 值                       | 说明                                                       |
| ---------- | ------------------------ | ---------------------------------------------------------- |
| 页面底     | `#0b0b0d`                | 近黑，避免 OLED 眩光                                       |
| 抬升面     | `#18181b`                | 卡片、浮层、阅读纸面基色                                   |
| 最高面     | `#27272a`                | 浮层内缘、代码块                                           |
| 下沉面     | `#050507`                | 代码块。比页面更暗，与亮色同向                             |
| 信封纸     | `#241d16`                | 友链明信片暖纸（暗色），比抬升面更暖一档                   |
| 冰         | `#3f3f46`                | `--edge-frost` 的色相来源                                  |
| 正文       | `#d4d4d8`                | 柔白，非 `#fff`；纸面 13.30                                |
| 强正文     | `#e4e4e7`                | 纸面 15.50                                                 |
| 次级       | `#a1a1aa`                | 最差 wash 6.17                                             |
| 装饰       | `#8b8b94`                | 最差 frost 3.09（≥ 3:1），语义规则两套主题一致             |
| 标题       | `#fafafa`                | 纸面 18.84                                                 |
| 边界       | `#27272a`                | 1px 分隔                                                   |
| 强边界     | `#3f3f46`                | 输入描边、浮层边                                           |
| 主题色     | `#8ba3e0`                | 纸面 7.88；边界 / 填充                                     |
| 主题浅     | `#6a7fb0`                | 光斑、引用左线与列表圆点的混合基色（暗色下仍 ≥ 4.4:1）    |
| 主题深     | `#a8b9e8`                | 文字色；纸面 10.08                                         |
| 主题洗     | `#1f2338`                | 选中底；纸面 1.27（与纸面的差异靠色相，不靠明度）         |
| 主题线     | `#4a5f9f`                | kicker 横线                                                |
| 主题按     | `#7d95d8`                | 按下态预留                                                 |
| 危险       | `#f87171`                | 纸面 7.11                                                  |
| 警告       | `#fbbf24`                | 纸面 11.78                                                 |
| 成功       | `#4ade80`                | 纸面 11.29                                                 |
| 信息       | `#38bdf8`                | 纸面 9.18                                                  |
| 便签鼠尾草 | `#0f2e22`                | 暗色便利贴                                                 |
| 便签灰蓝   | `#172554`                | 同上                                                       |
| 便签陶土   | `#3f1d1d`                | 同上                                                       |
| 便签麦芽   | `#3b2f0b`                | 同上                                                       |
| 便签米色   | `#3a2416`                | 同上                                                       |

> 本表是 `[data-theme='dark']` 的节选。`tests/design-doc-sync.test.ts` 只校验「文档列出的暗色值与源码一致」。

### 3.3 颜色职责总览

| 分类   | Token                                            | 设计职责                     | 禁止                            |
| ------ | ------------------------------------------------ | ---------------------------- | ------------------------------- |
| 表面   | `--surface` / `-raised` / `-lift` / `-sunk`      | 页面、卡片、浮层、代码底     | 组件自己调 `color-mix()` 造底色 |
| 文字   | `--text-primary` / `-strong` / `-secondary`      | 正文 / 强调 / 次级           | 用 `-tertiary` 承载可读文字     |
| 装饰   | `--text-tertiary`                                | 图标、分隔点、图表线         | 正文与 meta                     |
| 线     | `--edge` / `-strong` / `-frost`                  | 实线、强分隔、纸面外框       | 用虚线做区块分隔                |
| 强调   | `--accent` / `-soft` / `-strong` / `-wash`       | 边界 / 装饰 / 文字 / 选中底  | `--accent` 当文字色             |
| 状态   | `--state-danger` / `-warning` / `-success` / `-info` | Callout / Banner / 表单  | 装饰性使用                      |

### 3.4 阅读纸面

亮色阅读面直接取 `--color-paper-lift`（纯白）；暗色保留 `oklab 94/6(paper-raised, paper)` 配方，
因为暗色 page→lift 的台阶本来就宽，取 lift 会让纸面亮成一块板。

### 3.5 标签与装饰色

`--note-*` 五档只服务 Tags 索引签与一言便利贴，不进入正文、按钮或导航。
友链明信片是全站唯一的重装饰例外（纸纹、邮票、邮戳），它的颜色在 `friend-postcard.css`
内由语义 Token 派生，不新增调色板色相。

---

## 4. 语义变量（组件唯一可用层）

| 变量                                                                                 | 代理到                                                  | 场景                                      | 消费者状态                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------- | ----------------------------------------- | --------------------------------------- |
| `--surface`                                                                          | `--color-paper`                                         | 页面底                                    | 有                                      |
| `--surface-raised`                                                                   | `--color-paper-raised`                                  | 卡片 / 浮层、`.glass-panel`               | 有                                      |
| `--surface-lift`                                                                     | `--color-paper-lift`                                    | 阅读层最高层                              | 有                                      |
| `--surface-sunk`                                                                     | `--color-paper-sunk`                                    | 代码块、空状态                            | 有                                      |
| `--surface-friend`                                                                   | `--color-friend-paper`                                  | 友链明信片信封纸（亮暗同源）              | 有                                      |
| `--text-primary` / `--text-strong`                                                   | ink / ink-soft                                          | 正文 / 强调                               | 有                                      |
| `--text-secondary`                                                                   | ink-muted                                               | 一切要读的次级文字（含 13px meta）        | 有                                      |
| `--text-tertiary`                                                                    | ink-faint                                               | 装饰专用：图标 / 分隔点 / 图表线          | 有（白名单见 `design-color-system`）    |
| `--text-heading`                                                                     | heading                                                 | 所有标题                                  | 有                                      |
| `--edge` / `--edge-strong`                                                           | line / line-strong                                      | 实线 / 强分隔                             | 有                                      |
| `--edge-frost`                                                                       | `color-mix(in srgb, frost 72% + ink 8%)`                | 纸面外框、浮层描边                        | 有                                      |
| `--edge-hairline`                                                                    | `color-mix(in srgb, line 30% + transparent)`            | L3 弱线：辅助区卡片壳、标签药丸描边       | 有                                      |
| `--accent` / `--accent-soft` / `--accent-strong` / `--accent-wash` / `--accent-line` / `--accent-active` | 见 §3.1                                       | 交互与强调                                | 有                                      |
| `--state-danger`                                                                     | `--color-danger`                                        | 危险状态                                  | 有                                      |
| `--state-warning`                                                                    | `--color-warning`                                       | 警告状态                                  | 有                                      |
| `--state-success`                                                                    | `--color-success`                                       | 成功状态                                  | 有                                      |
| `--state-info`                                                                       | `--color-info`                                          | 信息状态                                  | 有                                      |
| `--reading-surface`                                                                  | 亮色 `paper-lift` / 暗色 `oklab 94/6`                   | 阅读纸面                                  | 有                                      |
| `--code-surface`                                                                     | `paper-sunk`                                            | 行内代码、代码块                          | 有                                      |
| `--focus-ring-width`                                                                 | `2px`                                                   | 焦点环粗细                                | 有                                      |
| `--focus-ring-offset`                                                                | `2px`                                                   | 焦点环外偏移                              | 有                                      |
| `--focus-ring-color`                                                                 | `--accent`                                              | 焦点环颜色                                | 仅 tokens 内部                          |
| `--focus-ring`                                                                       | `var(--focus-ring-width) solid var(--focus-ring-color)` | 全站唯一焦点样式                          | 有                                      |
| `--shadow-color`                                                                     | 亮 `24 24 27` / 暗 `0 0 0`                              | 阴影基色（RGB 三元组）                    | 仅 tokens 内部                          |
| `--shadow-raise` / `--shadow-pop`                                                    | `var(--shadow-raised)` / `var(--shadow-overlay)`        | 纸面抬起 / 浮层                           | 有                                      |

「仅 tokens 内部」= 该变量只被 `tokens.css` 里另一条 Token 消费，不是死 Token。

### 4.0.1 玻璃材质体系（2026-12-12 分档重构）

层次靠**档差**读出来，不靠某个绝对值。薄玻璃（常驻悬浮）与厚玻璃（临时浮层）每一项都跳开：blur 差 8px、底色差 6%、内高光差一倍以上、投影差一个量级。旧版导航 14px / 弹窗 12px 只差 2px，肉眼读不出谁压着谁——那是这次重构要修的病。

| 层 | 消费者 | blur（亮/暗） | 底色（亮/暗） | saturate（亮/暗） | 内高光（亮/暗） | 投影 |
| -- | ------ | ------------- | ------------- | ----------------- | --------------- | ---- |
| L1 遮罩 | `.folio-dialog__backdrop`、`.donate-layer__backdrop` | `--scrim-veil-blur` 4px | `--scrim-ink` 墨色 40% / 暗 50% | — | — | 无 |
| L2 薄玻璃 | `.glass-nav`（顶栏、工具胶囊） | 16px / 18px | `paper-raised` 90% / 91% | 1.25 / 1.25 | 白 30% / 9% | `--glass-thin-shadow` 双层轻影 |
| L3 厚玻璃 | `.folio-dialog__panel` | 24px / 24px | `paper-raised` 96% / 96% | 1.15 / 1.15 | 白 50% / 13% | `--glass-thick-shadow` 环境大影 + 接触小影 |

规则：

1. **遮罩只压暗，不造玻璃**。旧版墨色 68% + blur 12px 会叠出「导航糊一次、遮罩糊一次、弹窗再糊一次」的三层浑浊；收薄到 40% + 4px。
2. **暗色不照搬亮色**：薄玻璃底色抬到 91% 防止和 `#18181b` 页面融成黑色洞穴；饱和度收敛（代码高亮/链接色会透过玻璃染出霓虹斑）；白描边与内高光压在 ≤13%，超过就是塑料感。
3. **参数分设不绑定**：`--nav-*` 引用 `--glass-thin-*`，`--dialog-*` 引用 `--glass-thick-*`，调一层不会意外改变另一层。
4. 菜单面板（`.glass-panel`）仍然刻意实色，不参与分档；零散组件私参（相册翻页 6px、媒体 8px）服务于图片交互，不并入本体系。

### 4.1 导航组件语义变量（`--nav-*`）

| 变量                    | 亮色               | 暗色               | 场景                     |
| ----------------------- | ------------------ | ------------------ | ------------------------ |
| `--nav-backdrop`        | `glass-thin-backdrop`（90%） | `paper-raised` 91% | 卡片与菜单底             |
| `--nav-edge`            | `line-strong` 60%  | `line-strong` 72%  | 发丝边                   |
| `--nav-shadow`          | `var(--glass-thin-shadow)` | 同亮色         | 悬浮投影                 |
| `--nav-blur`            | `var(--glass-thin-blur)`（16px） | 18px        | 毛玻璃半径               |
| `--nav-saturate`        | `var(--glass-thin-saturate)`（1.25） | 1.25  | 毛玻璃饱和度             |
| `--nav-ink`             | `ink-muted`        | `ink-muted`        | 非选中项文字与图标       |
| `--nav-ink-strong`      | `color-heading`    | `color-ink-soft`   | 悬停 / 选中文字          |
| `--nav-item-hover`      | `accent-soft` 12%  | `accent` 14%       | hover 底                 |
| `--nav-item-active`     | `accent-wash`      | `accent-wash`      | 选中项底                 |
| `--nav-item-active-ink` | `color-heading`    | `color-ink-soft`   | 选中项文字               |
| `--nav-spotlight`       | `accent-soft` 20%  | `accent` 24%       | 指针光斑                 |
| `--nav-divider`         | `line` 70%         | `line` 82%         | 快捷栏与菜单内分隔线     |
| `--nav-focus`           | `accent-strong`    | 继承亮色           | 菜单项焦点环             |

**布局尺寸**（几何值，不是颜色）：

| 变量                  | 值                  | 场景                     |
| --------------------- | ------------------- | ------------------------ |
| `--nav-bar-height`    | 3.5rem              | 移动端底部胶囊高度       |
| `--nav-topbar-height` | 4.25rem             | Editorial Bar 高度       |
| `--nav-dock-height`   | 3rem                | Floating Dock 高度       |
| `--nav-dock-width`    | 35rem               | Dock 宽度上限            |
| `--nav-dock-radius`   | `var(--radius-md)`  | Dock 圆角（8px）；移动端底部胶囊在 `<48rem` 断点单独覆盖为 `--radius-pill`，`--radius-sm/md` 基础档不动 |
| `--nav-dock-offset`   | `var(--space-3)`    | Dock 与视口顶边的距离    |
| `--nav-gap`           | `var(--space-2)`    | 卡片与面板之间的缝       |
| `--nav-inset`         | `var(--space-3)`    | 移动端与物理边缘的距离   |
| `--nav-panel-max`     | 50dvh               | 手机菜单抽屉高度上限（按内容自适应） |

---

## 5. 排版

标题一律无衬线 600；衬线只保留给首屏身份名、`.prose blockquote` 与友链明信片。
行高只取四档：tight 1.1 / snug 1.3 / normal 1.5 / relaxed 1.7。
字距只有三档：`--tracking-tight` −0.02em / `--tracking-normal` 0 / `--tracking-wide` 0.06em。
区块标签（`.section-label`）用 `--text-small` + 500 + `--tracking-wide` + 次级色，不与内容标题争字号。

| 角色        | Token                | 值                                                                     | 用途                                   |
| ----------- | -------------------- | ---------------------------------------------------------------------- | -------------------------------------- |
| Display     | `--text-display`     | `clamp(2rem, 1.75rem + 1.25vw, 2.625rem)`，lh **1.1**，ls **−0.02em**   | 首屏身份名（32–42px）                  |
| PageHeading | `--text-pageheading` | `clamp(1.75rem, 1.6rem + 0.75vw, 2.125rem)`，lh **1.3**，ls **−0.02em** | 内页页头（28–34px）                    |
| Headline    | `--text-headline`    | `clamp(1.5rem, 1.375rem + 0.6vw, 1.75rem)`，lh **1.3**，ls **−0.02em**  | 文章详情 h1（24–28px）                 |
| Title       | `--text-title`       | `clamp(1.25rem, 1.15rem + 0.5vw, 1.5rem)`，lh **1.3**，ls **−0.02em**   | 日记详情 h1、卡片标题（20–24px）       |
| RowTitle    | `--text-rowtitle`    | 1.125rem（固定 18px）/ lh **1.3** / 无字距                            | 文章行、日记条目标题                   |
| H2          | `--text-h2`          | 1.375rem / lh **1.3** / ls **−0.02em**                                 | 节标题、索引左轨标签                   |
| H3          | `--text-h3`          | 1rem / lh **1.5** / 无字距                                             | 卡片标题、正文三级标题                 |
| Body        | `--text-body`        | 0.9375rem / lh **1.7** / 无字距                                        | `.prose` 阅读正文（15px）              |
| Lead        | `--text-lead`        | 1rem / lh **1.7** / 无字距                                             | 导语、摘要（16px）                     |
| Small       | `--text-small`       | 0.8125rem / lh **1.5** / 无字距                                        | 说明文、按钮、筛选（13px）             |
| Caption     | `--text-caption`     | 0.75rem / lh **1.5** / 无字距                                          | 图注、注释、表头（12px）               |
| Meta        | `--text-meta`        | 0.75rem / lh **1.5** / 无字距                                          | 日期、阅读数、kicker（12px）           |
| Code        | `--text-code`        | 0.8125rem / lh **1.5** / 无字距                                        | 行内与代码块（13px）                   |

### 5.1 字号角色 → 实际消费者

| Token                                             | 消费者                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------ |
| `--text-display`                                  | 首页 Hero 身份名（`components/home/hero.tsx`）                            |
| `--text-pageheading`                              | `PageHeader` / `IndexPageHeader` 的 h1                                   |
| `--text-headline`                                 | 文章详情 h1、Markdown 样张 h1                                            |
| `--text-title`                                    | 日记详情 h1、错误页、密码门、分类名                                      |
| `--text-rowtitle`                                 | `ArticleRow` 完整变体、`DiaryEntry` 标题、弹窗标题                       |
| `--text-h2`                                       | 正文 h2、首页 / 索引页左轨标签、日记日期戳                               |
| `--text-h3`                                       | 正文 h3、日记卡标题、搜索结果标题、友链分区标题                          |
| `--text-body`                                     | `.prose` 正文、AI 摘要、空状态说明                                       |
| `--text-lead`                                     | 页头导语、文章导语、搜索输入                                             |
| `--text-small`                                    | 摘要、按钮、表单、筛选胶囊                                               |
| `--text-caption`                                  | 图注、表头、页脚第二行                                                   |
| `--text-meta`                                     | 日期、阅读数、kicker、页脚信息                                           |
| `--text-code`                                     | 行内代码、kbd、代码块（正文 / 行号 / 文件名 / 语言标识）                 |

### 5.2 字体栈与排版规则

字体栈（与 `tokens.css` 的 `@theme` 逐字对应；**首选**是设计意图，其余是系统回退）：

| Token                  | 首选            | CJK 回退                                                                  | 拉丁回退                                                           | 关键字       |
| ---------------------- | --------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------ |
| `--font-serif`（身份名） | `Noto Serif SC` | `Source Han Serif SC` → `Songti SC`（macOS）→ `SimSun`（Windows）         | `Georgia` → `Times New Roman`                                      | `serif`      |
| `--font-sans`（界面、标题、非文章正文）  | `Noto Sans SC`  | `PingFang SC`（macOS）→ `Hiragino Sans GB` → `Microsoft YaHei`（Windows） | `ui-sans-serif`、`-apple-system`、`Segoe UI`                       | `sans-serif` |
| `--font-reading`（文章正文、首页作者摘要） | `Zhuque Fangsong` | `Noto Serif SC` → `Source Han Serif SC` → `Songti SC` → `SimSun` | `Georgia` → `Times New Roman` | `serif` |
| `--font-code`（代码内容族） | `JetBrains Mono` | `Noto Sans SC`（代码里的中文注释/字符串，与正文同一套自托管字体）        | `ui-monospace`、`SFMono-Regular`、`SF Mono`、`Menlo`、`Consolas`   | `monospace`  |
| `--font-mono`（装饰等宽族）  | `ui-monospace`  | —                                                                         | `SFMono-Regular`、`SF Mono`、`Menlo`、`Consolas`                   | `monospace`  |

**字体来源与策略**（自托管）：

- UI/标题、日记与自定义页正文用 **Noto Sans SC**（可变 100–900），首屏身份名与非文章引用用 **Noto Serif SC**（可变 200–900）。二者均为 **SIL Open Font License 1.1**。
- **文章正文与首页作者摘要**使用 `--font-reading`（朱雀仿宋 Regular），文章通过 `.prose--article` 显式启用，引用随正文使用阅读字体。标题、表格、图注、卡片与交互标题、代码、公式保留各自专用字体；正文 `strong` 使用无衬线 600，避免合成仿宋粗体。首页 `ArticleRow minimal` 在标题与日期下显示一行真实 `summary`，空摘要不占位，不用截断正文冒充摘要。
- 朱雀采用官方 **v0.212 预览测试版**，仅静态 Regular；许可随 `src/assets/fonts/LICENSE-OFL-ZhuqueFangsong.txt` 分发。上游仍处于测试阶段，缺字与加载失败回退到 Noto Serif SC。`reading-fonts.css` 只声明字体，不替换全站 `--font-serif`。
- 朱雀 WOFF2 由 `scripts/subset-zhuque-font.py` 离线生成：先校验官方 ZIP 的 SHA-256，以 Noto Sans 分片作为分组配方，与朱雀真实 cmap 取交集并补齐余下字符；互不重叠的 `unicode-range` 只声明实际收录码位。来源、文件字节数与哈希见 `zhuque-fangsong/manifest.json`。不预加载全部字体，无运行期或构建期第三方字体请求。
- Noto 字体文件来自 Google Fonts 官方 CSS 接口分发的 WOFF2 切片，抓取后随仓库托管；**运行期不产生第三方字体请求**。
- Noto 使用官方 **101 片 `unicode-range` 子集**，`unicode-range` 原样保留、不手工改写。
- `--font-mono` 不参与中文本地化，等宽仍是系统栈。**`--font-mono` 里没有 `'JetBrains Mono'`**：该名字曾出现在栈里，但它是自托管注册的族名，导致「装饰场景的拉丁字符实际命中自托管字体、文档却声称系统栈」的静默漂移——已删名，两栈自此同名不同族、从栈名即可读出分工（0.7 定案，见 `docs/MARKDOWN-STYLE.md` §2）。
- **一切承载代码 / 键位内容的等宽走 `--font-code`**：自托管 **JetBrains Mono**（可变 100–800，仅 latin + latin-ext 两个官方切片，约 55 KB），CJK 回退到 `Noto Sans SC`——等宽栈里没有中文字形，代码里的中文若只靠 `monospace` 会掉到系统字体，与周围等宽英文不是同一套字形。服务对象：围栏代码块四处（正文 / 行号 / 文件名 / 语言标识）与**行内 `code`、`kbd`、`.katex-error`**。`@font-face` 声明在**手工维护**的 `code-fonts.css`（不参与 `fonts.css` 的生成流程，原因见该文件头注释）。
- `--font-code` 与 `--font-mono` 的分工与覆盖范围见 §14.13。
- 职责分离：**`fonts.css` / `code-fonts.css` / `reading-fonts.css` 只声明 `@font-face`**，**`tokens.css` 只定义语义字体栈**。

规则：

- **标题与界面无衬线**；文章正文及首页作者摘要使用朱雀仿宋，日记与自定义页正文保持无衬线。首屏身份名与友链明信片继续使用原衬线栈。
- 标题字重统一 **600**（`globals.css` 的 h1–h6 与 `.prose` 标题），层级靠字号与颜色，不靠加粗。
- 中文标题不额外加字距；大标题的负字距全部来自 `--text-*--letter-spacing`。
- **标题字号与行高必须成对消费**：`text-pageheading` / `text-headline` 同时给出 font-size、line-height、letter-spacing，禁止 `text-[calc(...)] leading-[...]` 自算组合。
- `.meta` = `--text-meta` + `--text-secondary` + `letter-spacing: var(--tracking-wide)` + `tabular-nums`；分隔点用 `.meta-sep`（`·`，颜色 `--text-tertiary`）。
- 导航层级靠字重，不靠新字号：`.nav-link` 用 `--text-small` + 500；`.nav-row` 同字号、常规字重。

---

## 6. 版心 / 间距 / 圆角 / 阴影 / 层级 / 动效

### 6.1 间距尺度（4px 基数 12 档）

| 档位        | Token       | 值       | px  | 用途                     |
| ----------- | ----------- | -------- | --- | ------------------------ |
| 1           | `--space-1` | 0.25rem  | 4   | 图标与文字的缝           |
| 2           | `--space-2` | 0.5rem   | 8   | 紧凑内边距               |
| 3           | `--space-3` | 0.75rem  | 12  | 标签、胶囊内边距         |
| 4           | `--space-4` | 1rem     | 16  | 卡片内边距               |
| 5           | `--space-5` | 1.25rem  | 20  | 列表行间距               |
| 6           | `--space-6` | 1.5rem   | 24  | 区块内部 / 摘要与标题    |
| 7           | `--space-7` | 2rem     | 32  | 大块间距                 |
| 8           | `--space-8` | 2.5rem   | 40  | 区块内大间距             |
| 9           | `--space-9` | 3rem     | 48  | 日记跨天间距             |
| 10          | `--space-10` | 4rem    | 64  | 页头上下                 |
| 11          | `--space-11` | 5rem    | 80  | 区块之间（section）      |
| 12          | `--space-12` | 7.5rem  | 120 | 首屏留白                 |

语义别名：`--spacing-gutter`（页面左右，20–32px 连续）、`--spacing-section`（`--space-11`）、
`--spacing-stack`（`--space-6`）。**所有间距必须落在 4px 网格上**；小于 4px 的光学微调
（发丝缝、图标对齐）允许 `0` / `0.125rem`，但不参与节奏。

### 6.2 版心与语义间距

| 名称      | Token                     | 值                                | 用途                     |
| --------- | ------------------------- | --------------------------------- | ------------------------ |
| 页面版心  | `--container-wide`        | 72rem                             | 首页、列表页、导航       |
| 窄栏      | `--container-narrow`      | 30rem                             | 搜索空态等               |
| 页边距    | `--spacing-gutter`        | `clamp(1.25rem, 0.189rem + 4.528vw, 2rem)` | 页面左右           |
| 区块间距  | `--spacing-section`       | `var(--space-11)`                 | 区块之间                 |
| 区块内部  | `--spacing-stack`         | `var(--space-6)`                  | 标题与内容之间           |
| 窄屏区块间距 | `--spacing-section-sm` | `var(--space-9)`（48px）          | <48rem 时的区块之间（首页消费；列表页年份分隔不降档） |
| 正文      | `--measure-post`          | `clamp(44rem, 31.2rem + 18.8vw, 57rem)` | 文章正文，流式 704–912px（≈33–43 汉字/行）。学 Shiro 不设 800px 早封顶，上限对齐 Kami 宽屏 65em≈910px |
| 日记      | `--measure-note`          | 40rem                             | 日记正文（≈37 汉字/行），稳定不随宽屏扩展 |
| 导语      | `--measure-copy`          | 48rem                             | 导语 / 摘要 / 说明       |
| 目录轨    | `--rail-toc`              | 13rem                             | 文章/日记目录轨          |
| 标签轨    | `--rail-home`             | 11rem                             | 索引页标签轨             |
| 日记导航轨 | `--rail-note-nav`        | 11rem                             | 日记详情左侧的历史日记 / 专栏导航轨（≥xl） |
| 轨距      | `--gap-rail`              | 2.25rem                           | 内容与标签轨之间         |
| 纸面左右  | `--pad-paper-inline`      | `clamp(0px, 8vw - 3rem, 3.5rem)`  | 阅读纸面左右内边距       |
| 纸面顶部  | `--pad-paper-block-start` | `clamp(0.5rem, 3vw, 3.5rem)`      | 阅读纸面顶部内边距       |
| 纸面底部  | `--pad-paper-block-end`   | `clamp(1rem, 3.5vw, 4rem)`        | 阅读纸面底部内边距       |

### 6.3 圆角 / 边框 / 阴影

| 类别        | Token               | 值                                                                                                   | 用途                   |
| ----------- | ------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------- |
| 小圆角      | `--radius-sm`       | 4px                                                                                                  | 输入、缩略图、代码块   |
| 中圆角      | `--radius-md`       | 8px                                                                                                  | 卡片、弹窗、Dock       |
| 大圆角      | `--radius-lg`       | 12px                                                                                                 | 链接卡片（对齐 Shiro 卡面） |
| 托盘圆角    | `--radius-sheet`    | 1.5rem                                                                                               | 手机底部菜单托盘：只圆上缘，下缘贴视口底边为 0 |
| 全圆角      | `--radius-full`     | 999px                                                                                                | 胶囊、头像             |
| 兼容别名    | `--radius-xs`       | `var(--radius-sm)`                                                                                   | 旧消费者               |
| 兼容别名    | `--radius-pill`     | `var(--radius-full)`                                                                                 | 旧消费者               |
| 发丝边      | `--border-hairline` | 1px                                                                                                  | 纸面外框               |
| 分隔线      | `--border-rule`     | 1px                                                                                                  | 区块分隔；端点使用 `--radius-full` |
| 平面        | `--shadow-flat`     | `none`                                                                                               | 无阴影                 |
| 抬起        | `--shadow-raised`   | `0 1px 2px rgb(var(--shadow-color) / 0.06), 0 8px 24px -12px rgb(var(--shadow-color) / 0.12)`        | 纸面抬起               |
| 浮层        | `--shadow-overlay`  | `0 4px 12px rgb(var(--shadow-color) / 0.08), 0 24px 48px -16px rgb(var(--shadow-color) / 0.24)`       | 弹窗、下拉             |
| 兼容别名    | `--shadow-raise`    | `var(--shadow-raised)`                                                                               | 旧消费者               |
| 兼容别名    | `--shadow-pop`      | `var(--shadow-overlay)`                                                                              | 旧消费者               |

### 6.4 层级

| 名称     | Token         | 值  | 用途                 |
| -------- | ------------- | --- | -------------------- |
| 基础     | `--z-base`    | 0   | 普通内容             |
| 吸顶     | `--z-sticky`  | 10  | 吸顶元素、卡片内层级 |
| 悬浮     | `--z-dock`    | 30  | 悬浮导航、工具胶囊   |
| 通知     | `--z-toast`   | 40  | Toast                |
| 浮层     | `--z-overlay` | 50  | 下拉、搜索面板       |
| 媒体     | `--z-media`   | 80  | 图片预览             |
| 模态     | `--z-modal`   | 90  | 对话框               |

组件只能消费这些 Token，不得写 `z-index: 数字`。

### 6.5 动效

| 名称     | Token                | 值                                   | 用途             |
| -------- | -------------------- | ------------------------------------ | ---------------- |
| 快       | `--duration-fast`    | 150ms                                | hover、焦点      |
| 中       | `--duration-base`    | 240ms                                | 面板、主题切换   |
| 慢       | `--duration-slow`    | 420ms                                | 页面入场         |
| 缓出     | `--ease-out-soft`    | `cubic-bezier(0.22, 0.61, 0.36, 1)`  | 进入             |
| 缓入缓出 | `--ease-in-out-soft` | `cubic-bezier(0.4, 0, 0.2, 1)`       | 状态切换         |
| 逐字延迟 | `--stagger-char`     | 50ms                                 | 首屏标题         |

CSS 中不得出现除 `0ms` / `0.01ms`（reduced-motion 兜底）以外的时长字面量。

### 6.6 断点

Tailwind 默认四档，全部 rem，CSS 里统一使用 range 语法：

| 名称 | 范围             | 用途                     |
| ---- | ---------------- | ------------------------ |
| sm   | `width >= 40rem` | 单列 → 双列、阅读纸面    |
| md   | `width >= 48rem` | 导航双态、页脚横排       |
| lg   | `width >= 64rem` | 索引左轨、三列日记       |
| xl   | `width >= 80rem` | 宽屏版心                 |

组件内部的局部尺寸条件（如导航 22rem、代码块 43.75rem）不属于断点系统，必须写在组件 CSS 里并注明原因。

---

## 7. 材质层（可整体关闭）

| 类               | 实现                                                                                                                                                                                    | 用量                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `.paper-grain`   | 单层 `feTurbulence` SVG 噪点，`position: fixed`，`opacity var(--material-grain-opacity)`                                                                                                | 全站 1 层，不随内容滚动                                                                                                |
| `.paper-ambient` | 两组径向渐变（顶部受光 + 右下阴影），对比度极低                                                                                                                                         | 全站 1 层                                                                                                              |
| `.reading-sheet` | `<640` 无底色；`≥640` 铺 `--reading-surface` + `--edge-frost` 细边 + `--shadow-raise`；`≥1024` 内边距 3.5rem                                                                            | 文章/日记详情各 1 个                                                                                                   |
| `.glass-nav`     | 纸面底 `--nav-backdrop` + `backdrop-filter: saturate(var(--nav-saturate)) blur(var(--nav-blur))`（亮 14px / 暗 12px）+ `--nav-edge` 发丝边 + `--nav-shadow`。**底色调是暖纸，不是冰色**。移动端底部胶囊（`<48rem`）通过 `--nav-dock-*` 参数换成更轻的一档：页面底 82%、blur 16px / saturate 140%、墨色 6% 发丝边（暗色自动为柔白）、两层柔和扩散阴影，外框 `--radius-pill` 全圆（高 60px、左右内边距 16px）、内部四段式网格：头像 44px / 文章 76px / 日记 76px / 分隔线 1px + 关闭 44px，全部 44px 热区同高同心 | Floating Dock、右下工具胶囊、移动端底部胶囊（三处都挂在宿主的 `.nav-glass` 层）；Editorial Bar 状态下该层 `opacity: 0` |
| `.glass-panel`   | 实色 `--surface-raised` + 边框 + `--shadow-pop`（**刻意不做玻璃**，避免菜单下正文与菜单文字叠加）                                                                                       | 搜索面板                                                                                                               |

`.glass-nav` 用 `--nav-backdrop`（暖纸），是全站唯一的玻璃材质。`.glass-bar` 曾是一块「大面积冰色薄片」的预留类，全站从没有 DOM 生产者，`scripts/visual/contrast.mjs` 里 `.glass-bar a` 的采样目标也一直匹配不到元素；已删除该类及其专用 alpha 参数。它**没有**被并入导航。将来若真需要整行玻璃，必须连同真实生产者一起新增。

`.glass-control` 曾是工具组圆按钮的独立冰面（冰色 tint + 更实的遮罩 + 更小的模糊）。右下工具组改为 `.toolbar-dock` 一整块 `.glass-nav` 后，按钮退化为胶囊内的透明格子，该类失去全部 DOM 生产者，已按 `.glass-bar` 同例删除：类规则、`@supports` / `prefers-reduced-transparency` 分支、五个专用材质参数（tint 三元组、两档 alpha、blur、saturate，亮暗两套）全部移除，`design-color-system.test.ts` 与 `markdown-css-contract.test.ts` 断言其不得复活。**工具按钮的材质由宿主胶囊的 `.glass-nav` 统一承担**，不要给按钮重新引入独立玻璃。

Frost 的去向：`--color-frost` 不再以 RGB 三元组形式服务玻璃 tint（该用途随 `.glass-control` 删除），仍经 `--edge-frost` 混色服务 `.reading-sheet` 外框与 `.glass-panel` 边框；`design-color-system.test.ts` 守护这条语义链不被误删。

两条必须记住的实现约束：

1. **玻璃不能挂在 `.nav-card` 上**。带 `backdrop-filter` 的元素会成为 `position: fixed` 后代的包含块，移动端菜单面板会被缩进卡片内部（实测宽度从 350px 缩到 161px）。因此 `.glass-nav` 落在卡片内独立的 `.nav-glass` 绝对定位层，卡片本身不带滤镜；`tests/nav-menu.test.tsx` 有回归护栏。
2. **菜单面板刻意做实色，不跟着卡片做玻璃**。卡片只有 50–68px 高，透一点无妨；面板下压着整段正文，实测即使把不透明度提到 97% 仍能看到文章标题的淡影。这与 `.glass-panel` 的判断一致：浮层优先可读性。面板沿用 `--surface-raised` + `--nav-edge` + `--nav-shadow`，与卡片同色系但实心。

**日文字形：全站统一走 SC，不引入 JP 字体**（**A**，实测确认，属设计决定）

- 实测（CDP `CSS.getPlatformFontsForNode`，看的是**实际渲染**而非声明栈）：平假名、片假名、日文汉字、日文标点、半角片假名全部命中 `Noto Sans SC`，`isCustom: true`，**零回退**。
- `unicode-range` 覆盖已逐码位验证：`U+3042`(あ) `U+30A2`(ア) `U+65E5`(日) `U+300C`(「) `U+3002`(。) `U+3001`(、) `U+FF01`(！) `U+FF71`(ｱ) 在 Sans / Serif 两侧均为 `covered: true`（202 条 `@font-face` 规则逐条比对）。
- 前进宽度：所有 CJK 字符（含假名与全角标点）在 17px（0.8 前的正文基准）下均为 **1em = 17.00px**，等宽成立；16px 正文下同理 1em = 16.00px，等宽结论不随基准变化。标点位置实测无坏行首（行首未出现 `。」』？！）`）。
- 可变字重轴确实生效：40px 下同一字符串 `Noto Sans SC` 100→900 宽度 551.4→601.92 单调递增，**证明 600 是真字重、不是合成粗体**。
- **已知差异（设计选择，不是缺陷）**：日文汉字用的是 **SC 字形的日文覆盖**，不是 Noto Sans JP。`直` / `骨` / `次` / `関` 等字在 SC 与 JP 标准下笔形不同。全站统一 SC 是有意决定（一套字体服务中/日，避免再引入 ~5MB 的 JP 字体）；若将来要 JP 笔形，须作为独立设计决策，不能顺手替换。

### 7.1 导航双态（Editorial Bar / Floating Dock）

一次导航改造，**一套 DOM、三种状态**，由 `<header class="site-nav" data-mode>` 切换。三态的视觉差异全部落在同一个 `.nav-card` 上，靠 `max-width` / `height` / `border-radius` / `transform` / `opacity` 过渡；没有第二棵导航树，因此导航数据、菜单开关、`aria-controls` 指向的 ID 与 Tab 顺序都只有一份。

| 维度 | `top`（Editorial Bar）        | `floating`（Floating Dock）        | `hidden`                                                              |
| ---- | ----------------------------- | ---------------------------------- | --------------------------------------------------------------------- |
| 宽度 | `min(视口, --container-wide)` | `--nav-dock-width`（560px）        | 同 `top`（只是滑出）                                                  |
| 高度 | `--nav-topbar-height`（68px） | `--nav-dock-height`（50px）        | —                                                                     |
| 圆角 | 无（通栏）                    | `--nav-dock-radius`（16px）        | —                                                                     |
| 背景 | 透明                          | `.nav-glass`（`opacity: 1`）       | —                                                                     |
| 边框 | 无                            | `--nav-edge` 发丝边                | —                                                                     |
| 光斑 | `display: none`               | 保留                               | —                                                                     |
| 位置 | 贴顶，与版心 / gutter 对齐    | 贴顶居中，下沉 `--nav-dock-offset` | `translateY(-100% - --nav-gap)` + `opacity: 0` + `visibility: hidden` |

要点：

- **顶部态刻意什么都不画**。轻盈感来自「没有玻璃、没有边框、没有光斑」，而不是再叠一层更淡的样式；`--nav-pad` 在 `top` 是 `--spacing-gutter`，在 `floating` 收成 `0.5rem`，菜单面板的右边缘也跟着这个变量走。
- **对齐靠容器，不靠第二套版心**：`.site-nav` 在桌面只负责铺满视口（`padding-inline: 0`），卡片自己取 `--container-wide` + `--spacing-gutter`，与 `Container` 组件逐像素一致（实测 1024/1104/1280/1440/1920 五档左缘全部对齐）。
- **`hidden` 必须真的离开可聚焦树**：只写 `opacity: 0` 会让键盘 Tab 走进看不见的链接。`visibility: hidden` 的过渡延迟与滑出动画等长（`transition-delay` 第 6 位对应 `transition-property` 第 6 项），退场才不会被截断。
- **占位块只有一种高度**（`--nav-topbar-height`）：两态切换不改变文档流，正文不跳。
- **移动端完全不参与**：三态规则全部写在 `@media (min-width: 48rem)` 里，`max-width: 47.9375rem` 块里不出现任何 `data-mode`，`tests/nav-dual-state.test.tsx` 守护这条边界。手机导航贴底、始终可见，与导航头像和桌面悬浮 Dock 统一使用 `--nav-dock-radius`。
- **主导航标记**：链接不铺悬停底色或投影，悬停与当前页通过底部居中的圆角短线表示。头像保留与导航链接等高的点击区域，头像本体居中且不添加装饰线。
- `prefers-reduced-motion: reduce` 时 `.nav-card` 与 `.nav-glass` 的过渡归零，状态切换瞬时完成，不播放位移与淡入。

退化路径：`@supports not (backdrop-filter)` → 实色纸面（`.glass-nav`）；`prefers-reduced-transparency: reduce` → 实色且关闭模糊。
菜单按钮的激活态走 `--nav-item-active` + `--nav-item-active-ink`；主导航链接则以 `--accent-strong` 和底部短线标记当前页。
友链明信片的邮戳不属于材质层：它是 SVG 墨迹（`currentColor` + 语义 Token 混色），不加模糊、不加投影，避免变成第二枚玻璃按钮。**邮戳只有一个图案，卡片之间的差异只有旋转角**（`Postmark` 的 `seedRotation()`：`seed` 的 UTF-16 code unit 求和后映射到 −7°~+7°，`seed` 取 `link.id`）。早期版本用 FNV-1a 从 `id + url` 派生五组变体（墨色 / 透明度 / 线宽 / 虚线），`520ec32` 按「简化 + 性能」收敛成单一图案；这是**当前的设计决定**，不是遗漏——不要再按「变体」去描述或实现它。邮戳允许压过邮票左缘与下缘、也允许盖在模糊底上，圆底还会越过卡底 12px 由根节点 `overflow: hidden` 裁掉（`--pc-mark-ox` / `--pc-mark-dy` 把它定位到 164–240 / 80–156），但不覆盖 72px 主头像（圆心距 78.8px ≥ 36 + 38）—— 这里**没有**齿孔 alpha mask 参与（齿孔 mask 只作用于邮票的 `__stamp-paper`）。双层头像的底层是同一张头像的 `blur()` 副本（组件内 `filter` + 透明度），同样不算材质 Token；邮票纸边的 `drop-shadow` 是组件级细节，不得提升为材质参数。
明信片的纸面与纸纹同样不进材质层：卡片自建 `--pc-grain`（两层频率相乘）、底色与墨色都在 `friend-postcard.css` 里用语义 Token 混色，**不消费 `--material-grain-*`**。全站材质关掉后这张卡仍是一张完整的暖纸明信片；反过来，改 `--material-grain-opacity` 也不会影响它 —— 两者的颗粒是刻意分开的（全站那张 240px / SVG 内 0.05 不透明度，贴到 312px 小卡上会被压平到看不出纸）。
**关闭全部材质**：删掉 `globals.css` 顶部对 `material.css` 的 `@import`，站点仍是完整的纸色排版。

---

## 7.2 印刷与系统高对比度（两个"离屏"渲染路径）

屏幕样式有截图可看，这两条没有：打印要看纸、高对比度要改系统设置。它们最容易在
重构中被静默删掉，因此各自有契约测试（`tests/print-css.test.ts`、`tests/forced-colors.test.ts`），
并且**都不允许污染常规渲染** —— 前者整份包在 `@media print`，后者包在
`@media (forced-colors: active)` / `@media (prefers-contrast: more)`。

**打印（`print.css`）**

| 处理                  | 对象                                                                                                                                                                                         | 理由                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `display: none`       | `.site-nav`、`.site-nav-spacer`、`.toolbar-dock`、`.reading-aside`、`.search-panel`、`.nav-panel`、`.nav-flyout`、`.comments`、`footer`、`.paper-grain`、`.paper-ambient` | 固定定位的导航会盖住每页顶部；占位块必须跟着隐藏，否则每页空一条导航的高度 |
| 去底去边去影          | `.reading-sheet`                                                                                                                                                                             | 屏幕上的白纸 + 发丝边在纸上是灰框                                          |
| `max-width: none`     | `.prose`、`main`                                                                                                                                                                             | 屏幕版心的行宽约束在 A4 上是浪费                                           |
| `break-inside: avoid` | `figure` / `blockquote` / `.md-callout` / `.md-banner`                                                                                                                                       | 图与图注不该被拆到两页                                                     |
| `break-inside: auto`  | `pre` / `table`                                                                                                                                                                              | 长代码与宽表**允许**跨页，强行不拆会切掉内容                               |
| 不展开 URL            | `a`                                                                                                                                                                                          | 中文排版里「正文 + 括号里的长 URL」比省略更难读                            |

隐藏必须用 `display: none`：`visibility: hidden` / `opacity: 0` / `height: 0` 都仍然占位，
打印出来是一片空白页。

**系统高对比度（`forced-colors.css`）**

强制色模式下浏览器会把颜色换掉、透明度抹平，所以这套规则**不加新颜色**，
只把被抹掉的信息改用系统色（`Canvas` / `CanvasText` / `LinkText` / `Highlight`）
与**结构**表达：

- 玻璃与浮层 → `background: Canvas` + `CanvasText` 实线边（否则卡片边界消失）
- 光斑、纸纹噪点、受光渐变、明信片的模糊底头像 → 直接不显示（会变成突兀色块）
- 当前页 / 当前目录项 → 加粗 + 下划线（屏幕上是浅底 + 细线，强制色下都会没）
- 代码块 / 便利贴 / Callout / 表格 → 补 1px 实线边（底色被统一后失去层次）
- 焦点环 → `outline-color: Highlight`（`--accent` 会被替换）

`prefers-contrast: more` 是另一回事：它表示"我希望对比更强"，不是"别管我的颜色"，
因此保留自己的配色，只把 `--edge` 提到 `--edge-strong`、选中细线从 1px 加到 2px。
`--text-tertiary` **不抬**——它是装饰专用色，抬到 secondary 会让图标与分隔点跟正文抢注意力。

两个新增的语义类：`.reading-aside` / `.search-panel` 是给这两个容器
补的稳定名字（此前它们只有工具类），打印与强制色都需要一个不随排版改动的引用点。

---

## 8. 主题机制

1. `<html data-theme="light|dark">` 是唯一开关；`<html>` 首帧前由 `layout.tsx` 内联脚本写入（读 `localStorage.folio-theme`，缺省跟 `prefers-color-scheme`），因此不会闪烁。
2. 主题写入只有一处：`useThemePreference()`，全站只有一个消费点——页脚的三段单选（`FooterSettings`）。**`system` 的实现是删除 `folio-theme` 键**，不存一个 `'system'` 字面量 —— 所以「跟随系统」永远等价于「没有偏好」。
3. 所有颜色来自 CSS 变量，切主题不需要重新请求、不需要 `dark:` 类。
4. Mermaid 图表监听 `data-theme` 变化重新渲染，并在取色时把 `color-mix()/oklab()` 解析成 sRGB（见 `mermaid-hydrator.tsx`）。

---

## 9. 组件与状态

| 组件                                         | 文件                                        | 状态                                                                                                                                                                                                                                                                                        |
| -------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SiteHeader`                                 | `layout/site-header.tsx`                    | 服务端壳：从 `core/navigation` 取快捷栏 / 菜单主导航 / 更多，按 Feature 开关收敛后下发；自身不渲染交互                                                                                                                                                                                      |
| `SiteHeaderClient`                           | `layout/site-header-client.tsx`             | 一棵 DOM 三种状态（`data-mode`：`top` Editorial Bar / `floating` Dock / `hidden`）：桌面双态、移动底部悬浮；只含头像 / 博客 / 日记 / 菜单四个入口；右下工具组挂载点；下拉悬停与菜单打开时冻结滚动形态                                                                                       |
| `SiteNavMenu`                                | `layout/site-nav-menu.tsx`                  | 桌面与移动共用同一份内容的菜单面板：站点身份（头像 + 站名，回首页）→ 目录（`<details>` 可折叠，`tocSlot` 为内容位）→ 页面 / 文章 / 日记 / 探索 / 友链 / 更多（原生 `<details>` 分组，顺序与桌面顶栏一致）；**不再挂设置**                                                                                                                                                               |
| `FooterSettings`                             | `layout/footer-settings.tsx`                | 全站唯一的设置区：左语言选择器（图标 + 名称 + 向上弹出的菜单）/ 右三态主题（Sun → Monitor → Moon）。语言走 `useLocaleSwitcher`，主题走 `useThemePreference`，不另存状态。挂在页脚**右侧**那一栏（`.site-footer__settings`），桌面端整体靠右、手机端落到信息区下方                           |
| `ToolbarGroup` / `ToolbarButton`             | `layout/toolbar-button.tsx`                 | 40px 方格（`--radius-pill`），**自身无材质**：玻璃与光斑由 `.toolbar-dock` 的 `.glass-nav` + `.nav-spotlight` 提供；悬停/激活复用 `--nav-item-hover` / `--nav-item-active`，tooltip 仅 hover / focus-visible                                                                                |
| `SiteFooter`                                 | `layout/site-footer.tsx`                    | 上部 Shiro 分类导航（`footer.linkSections`：分类名 › 链接）；下部——年份 + 衬线名字 + 签名 / Powered by Mix Space & Design + ICP，语言与主题自成一组；窄屏两列且内容逐行居中（ICP 与实时绑成同排）、桌面左右两区。`｜` 统一用 `.footer-sep`                                                                                                                             |
| `Container`                                  | `ui/container.tsx`                          | `prose / wide / narrow / note-nav` 四档；`note-nav` 用日记三列版心加两侧页边距，避免左右导航轨溢出版心                                                                                                                                                                                                 |
| `PageHeader`                                 | `ui/page-header.tsx`                        | kicker（短横线 + 12px）+ Display 标题 + 摘要 + meta                                                                                                                                                                                                                                         |
| `ArticleRow`                                 | `features/articles/...`                     | 标题 `text-rowtitle`（22px 固定档），hover 变 `--accent-strong`；`/posts` 与分类结果页共用无边框间距列表，完整变体展示日期、分类/标签/阅读数、官方摘要及可选的一行正文概览（`withExcerpt`）；minimal 变体只留标题 + 日期，作首页单列索引行（≥sm 日期贴右缘同基线）                       |
| `ExploreTabs` / `ArchiveFilter` / `ArchiveSection` | `features/explore/...`                 | 主导航为「归档 / 标签 / 分类」同一行，搜索图标位于横线右上；归档筛选由四张独立彩色便签组成（不包成一块卡片），挂在线下，顶边圆角压在线内；各自 hover / focus 时向下抽出，文字始终完整可见；年份索引为可横向滑动的胶囊；列表元信息按 `MM-DD · 类型` 展示，年份区块之间用虚线分隔                                                                                                                                      |
| `ReadingProgressRing` | `ui/reading-progress.tsx` | 环形阅读进度（14px，对齐 Shiro ReadIndicator）。挂载在桌面侧栏目录标题行右侧，**只读、不可点击**——进度是展示，回顶是动作，两者解耦。`useReadingProgress` 订阅 rAF 合帧读取真实滚动位置、不做插值。百分比在环外右侧，`tabular-nums` 防换位抖动，填充 `--accent` / 底 `--edge`、`stroke-linecap: round`。**注意 `.page-enter`（template.tsx）的动画 transform 驻留会劫持 fixed 后代的包含块——内容流里的浮层必须 portal 到 body（`DonateLayer` 同此）** |
| `BackToTop` | `ui/back-to-top.tsx` | 回到顶部按钮：纯「图标 + 文字」单行（`i-mingcute-arrow-up-circle-line`），**不嵌进度**——进度环由 `ReadingProgressRing` 独立承载（Shiro 同款：进度展示与回顶入口是两个元素）。`prefers-reduced-motion` 下退化为瞬时跳转 |
| `ReadingAside` | `components/reading/reading-tools.tsx` | 阅读辅助栏（桌面 ≥xl；<xl 目录只在底部导航托盘、操作在文末横排）。**两套定位互不干扰**：① 侧栏 `xl:sticky xl:top-28` 放目录标题行（右侧挂 `ReadingProgressRing` 只读进度环）+ 目录 + 回顶，**不设 min-height**——无目录短文里 sticky 容器一旦高于 aside 父级就彻底失效（「全部不跟随」的回归点）；日记页 aside 还须 `xl:h-full` 撑满 wrapper 才能跟随。② 操作/赞赏图标组 `createPortal` 到 body + `fixed`，容器与文章 grid **同宽同居中**，图标用 `left: calc(100% − rail-toc)` 精确落到目录列左缘 =「阅读辅助安全线」（红线）：竖排左缘贴红线向右展开、触底（`useAtPageBottom` 剩余 ≤96px）淡入淡出切为同样左缘贴红线的横排（都在目录区内，不侵入正文、不飘到视口最右）；横排用 `useFooterSafeBottom` 订阅 `.site-footer__inner` 的祖先 footer 顶边，停在页脚之上 12px（否则 `bottom-6` 会压进 footer 区）。**四图标间距统一**：桌面竖/横排外层 gap-1 与 ActionRail 内部一致；移动端 4 个入口用 `display:contents` 摊平 ActionRail / SubscribePanel / DonateAction 的外层盒子，每个按钮 `w-1/4`，4 个等宽 87px（390 视口）零间距平铺。shell 宽度文章页 `--shell-post`、日记页 `--shell-note-nav`。回顶另起一行。点赞状态在模块级共享 store，多份实例同相。**回顶分工**：辅助栏回顶负责桌面阅读页；右下 `toolbar-dock` 在阅读详情页桌面端隐藏（`data-has-reading-aside`）；移动端 dock 回顶暂保留待研究 |
| `AISummaryCard`                              | `features/ai-summary/...`                   | 纸面卡片（`--surface-lift` + `shadow-raise`，边框/圆角与列表卡同族）：左上 AI 图标 + 标题，右侧「AI 精读」按钮与箭头；折叠只改可见性                                                                                                                                                                         |
| `Dialog` / `InsightsDialog`                  | `ui/dialog.tsx`、`features/ai-insights/...` | portal + 遮罩模糊 + 滚动锁 + 焦点陷阱与归还；精读窗口桌面居中、移动近全屏，头部固定、内容区自滚                                                                                                                                                                                             |
| `DonateAction`                               | `features/donate/...`                      | 阅读辅助栏赞赏入口：桌面鼠标悬停时整页遮罩并居中展示二维码，Esc / 点击遮罩 / 离开视口可关闭；触屏点击打开底部托盘。配置 `donate.pagesUrl` 后，桌面点击入口跳转 Pages、悬停仍展示二维码；移动托盘附带指向 Pages 的说明链接                                                                                                                                 |
| `Gallery` / `ImagePreview`                   | `markdown/gallery.tsx`、`markdown/image-preview.tsx` | 正文相册与轮播使用 MingCute 前后箭头，鼠标悬停时显现、触屏常显；全屏预览的关闭与翻页按钮共用 44px 对齐控件和 MingCute 图标                                                                                                    |
| `Comments`                                   | `features/comments/...`                     | 编辑式版面：标题 → 无外框匿名表单 → 列表（缩进 + 细线，不套卡片）→ 回复 → 加载更多；正文非空后才显示发送与悄悄话选项，悄悄话说明通过问号提示查看；根评论与回复共用表单组件                                                                                                                                 |
| `Toc` / `TocList`                            | `ui/toc.tsx` / `ui/toc-list.tsx`            | ≥1280 sticky 右栏（`Toc`）；<1280 只有底部导航托盘一个入口，由 `site-header-client` 直接渲染 `TocList`；`aria-current="location"` 跟随滚动；活跃项 `w-[2px] rounded-full bg-accent` 竖线指示。已删除 `inline` 变体（正文内折叠目录不再存在）                                                                                                                                                             |
| `DiaryYearRule`                             | `features/diaries/...`                      | 时间线的年份分节线：横贯版心（**不占左轨**，左轨留给「天」），自上而下是 `ANNO` 小标（`.meta`）→ 大号年份（`text-display`）→ 右侧贴右缘的篇数小字（`.meta` 次要色）→ 下方发丝线。首个年份线不额外加顶部留白，其后每年用 `--spacing-section` 拉开 |
| `DiaryDayGroup`                              | `features/diaries/...`                      | 编辑索引栅格的一节：左轨 `IndexRailLabel`（`MM.DD` 无衬线 `text-h2` + 「星期」meta，≥lg 吸顶），内容列放当天条目。**年份不在这里**——已由 `DiaryYearRule` 给出，天分组再写一遍会让同一年重复十几次 |
| `DiaryEntry`                                 | 同上                                        | **列表条目 = 摘要，不是正文**：文字列（时刻 · 状态 · 阅读数 → 标题 → 纯文本摘要 `excerpt()` 140 字 `line-clamp-3`）+ 右侧**最多一张**代表图缩略框（`firstImageSource()`，正文优先、再退附件；固定 4:3，窄屏 72px / ≥sm 144px，`object-cover`）。标题链接扩展为整条入口。不跑 Markdown 渲染、不输出全部附件；完整正文与 Shiki/KaTeX 只在 `/notes/:nid` |
| `NoteLeftSidebar`                            | `features/diaries/...`                      | ≥xl 位于日记正文左侧的历史日记与专栏快速跳转；历史日记显示当前项并标记 `aria-current="page"`，专栏区块以细线与历史列表分隔；窄屏与打印隐藏 |
| `Pagination`                                 | `ui/pagination.tsx`                         | 方形页码，当前页实底 `--text-heading`                                                                                                                                                                                                                                                       |
| `EmptyState` / `ErrorState`                  | `ui/*`                                      | 虚线框 + 衬线标题 + 一句说明 + 一个出口                                                                                                                                                                                                                                                     |

九态检查（任何交互元素都要过一遍）：default / hover / active / focus-visible / selected / disabled / loading / empty / error。焦点统一 `outline: var(--focus-ring); outline-offset: 2px`。

### 9.1 内容路由约定（与上游同形）

内容详情地址一律**跟随上游 core 的 `UrlBuilderService` 与 Shiro / Kami**，不在主题里另造一套形状。地址同形之后，feed 不需要维护任何「上游路径 → 本站路径」的改写或映射表，也不会出现「改写漏掉 → 订阅者点开 404」。

| 内容 | 本站路由 | 备注 |
| ---- | -------- | ---- |
| 文章详情 | `/posts/:category/:slug` | 分类缺失的文章没有可访问地址（`articlePath()` 返回 `null`） |
| 文章列表 | `/posts` | 列表与详情同前缀：`/posts` 列表 + `/posts/:category/:slug` 详情，旧 `/articles` 兼容层已整体移除（旧地址 404） |
| 日记详情 | `/notes/:nid` | **自增 nid，不是雪花 id** |
| 日记时间线 | `/notes/list` | 承载分页与 `?topic=` 专栏筛选 |
| 日记入口 | `/notes` | 只定位最新一篇（307，目标随时间变化，不能用 308） |

**日记详情用 `/notes/:nid`，不是 `/diaries/:雪花id`。** 这是已经犯过一次的错误：早期主题把详情放在 `/diaries/<雪花id>`，而 core 的 `UrlBuilderService` 与 Shiro / Kami 产出的都是 `/notes/<nid>`，两者不同形，feed 因此要维护一张 `nid → 雪花 id` 的映射表，并多一条「映射查不到 → 链接保持 404」的失败路径。改成 `/notes/:nid` 之后那张表连同补查机制一起删掉了。**不要为了「语义更贴切」把日记详情改回 `/diaries` 或换成雪花 id**——雪花 id 仍留在数据层给点赞 / 评论用（`ActivityType` 认它），只是不出现在 URL 里。

**旧地址一律保留 308 兼容层，不删。** `/diaries` / `/diaries/:id` 是历史上被分享、被收藏、躺在搜索引擎索引里的地址，直接删掉会让它们 404。兼容层同样带 `requireFeature` 守卫，并登记进对应 feature 的 `manifest.ts`（漏登记会让「关模块」漏掉这条路由，也会让 `tests/feature-manifest.test.ts` 的覆盖率检查失败）。

- 日记兼容层必须先取数：要从雪花 id 换算出 nid 才能算出目标；受密码保护的日记在拿到正文前就被上游拦下（403 / code 14000），此时拿不到 nid，因此就地渲染密码门。
- 例外：`/articles` 列表与详情的兼容层曾并存，站点上线时间不长、外链存量可忽略，已按站点主人的决定整体移除（旧地址 404），`/posts` 成为唯一地址。

---

## 10. Markdown 视觉

> 本节与 `prose.css` / `containers.css` 现行实现同步（2026-12-08，随 0.7 Markdown 样式规范落地）；Markdown 域的完整规范与定案记录见 `docs/MARKDOWN-STYLE.md`，Token 值以 `tokens.css` 为准。

- 正文 `.prose`：默认 `--font-sans`，文章 `.prose--article` 改用 `--font-reading` + `--text-body`（16px）/ lh 1.7（`--text-body--line-height`）+ `letter-spacing: var(--tracking-normal)`（= 0）；全断点统一，窄屏不压字号。（0.8 定案：17px/1.75 收到 16px/1.7，对齐 Shiro 紧凑感。）
- 标题：`.prose :is(h1–h6)` 一律 `--font-sans` + 600 + `--text-heading` + `text-wrap: balance`，文章正文的阅读字体不改变标题族。`h1` = `--text-title`、`h2` = `--text-h2`（上方 `--prose-gap-section`；上方装饰虚线已删，分节交给留白与字号）、`h3` = `--text-h3` + 自身伴生行高 `--text-h3--line-height`（1.5）、`h4` = `1rem` / 600（0.8 起与正文 16px/400 同字号，靠 600 字重区分）；渲染器把 h5/h6 钳到 h4，CSS 对 h5/h6 兜底同 h4。标题锚点定位 `scroll-margin-top` 由导航 Token 派生：`calc(var(--nav-topbar-height) + var(--space-6))`。
- 块级间距走 `.prose` 作用域的四档阶 `--prose-gap-tight`（0.5em）/ `--prose-gap`（1.35em）/ `--prose-gap-wide`（1.9em）/ `--prose-gap-section`（2.6em），首尾块贴边。已登记例外：`hr` 3em、h2 后首个内容块 1.12em、窄屏（`<40rem`）h2 上方 2.1em、`.footnotes` 上方 3.5em。
- 链接：**颜色继承正文**，靠下划线识别 —— 静置 `text-decoration-color: --accent`、1px、offset 0.22em；hover 升 `--accent-strong`，加粗改为**背景线从左向右生长**（`background-size 0→100%`，纯 CSS），替代 thickness 跳变；`prefers-reduced-motion` 下降级为直接变粗。对比度论证与实测值见 §14.3。
- 引用：左竖线 2px `--accent-soft` 归 `prose.css` 直接以 `border-left` 实现（已退出 `globals.css` 的 `rounded-rule-left` 体系，端点不做圆角）+ `--text-secondary` + `--font-serif`（文章作用域改用 `--font-reading`）+ `font-style: normal`（中文斜体难读）+ lh 1.7；正文字号不放大（1em），层级靠衬线、颜色与左线表达。
- 列表：`ul` 用 4px 圆点 `::before`，色为 `--accent-soft`；`ol > li::marker` 用 `--text-secondary` + `--font-mono`（装饰族）+ 0.85em；`li` 的唯一子元素是单个段落时该 `p` 行内化（`display: inline`），不产生额外块距。
- 行内代码与 kbd：统一 `--font-code`（自托管 JetBrains Mono，与围栏代码块同字形）+ `--text-code`（14px 固定值，不用 em 相对缩放）+ `--code-surface` 底 + `overflow-wrap: anywhere`；kbd 额外保留控件拟态描边（下边 2px）——kbd 是「按键」的拟物、code 是「内容」。
- 围栏代码块：**是一个独立组件，不再由 `prose.css` 画外壳**。服务端一次产出 `.code-block`（标题栏 + 行号槽 + 滚动区 + 原样 Shiki `<pre>`），外观全在 `code-block.css`；`prose.css` 只保留「作者手写裸 `<pre>`」的兜底，且显式排除卡片内部与 `.mermaid-block`，避免同一属性两处定义。行高、字号、内边距、`white-space` 的取舍与三条硬约束写在 `code-block.css` 顶部注释里。**代码正文 / 行号槽 / 文件名 / 语言标识 / 行内 code / kbd 统一用 `--font-code`**（自托管 JetBrains Mono），覆盖范围见 §14.13。
- 裸 `<pre>` 兜底：用 `--edge` 描边、`--radius-md`、`--code-surface` 底、`--text-code` / `--text-code--line-height`、`tab-size: 2`，着色交给 Shiki；兜底选择器同时排除 `.code-block__content` 与 `.mermaid-block` 内的 `pre`（Mermaid 未渲染态是「容器虚线框 + 可读源码」，不再框中框）。
- 表格：`th` 用 `--text-caption` + 600 + `--tracking-wide` + `text-transform: uppercase` + `--text-secondary`，底线 `--edge-strong`；`td` 用 `--text-small` / lh 1.5，行分隔 `--edge`，末行无底线；tbody 偶数行极淡底纹（`--table-stripe-bg`，由 `tokens.css` 从 `--edge` 派生）。单元格**不声明 `text-align`**，对齐交给 GFM align 属性；宽表由 `.md-table` 外壳横向滚动。
- 图片：`.prose figure` **只有上下间距（`--prose-gap-wide`），没有边框**；`figcaption` 居中 + `--text-caption` + `--text-secondary`。Gallery/Carousel 沿用 `media.css`，只换 Token。
- KaTeX：`.prose .katex` = `calc(var(--text-body) * 1.04)`（校正系数相对正文根固定，进引用 / 提示块不再二次相乘）；`.math-block` 显式 `margin-block: var(--prose-gap-wide)`；`.katex-display` 用 `overflow-x: auto` 允许独立公式横向滚动。
- Mermaid：未渲染态是 `--edge-strong` **虚线**占位框 + `--surface-raised` 底；渲染成功后改为实线 `--edge`。框归 `.mermaid-block`，框内源码的排版（字号 / 行高 / padding）由 `.mermaid-block pre` 一条规则给出。图表取色由 `mermaid-hydrator.tsx` 把 Token 解析成 sRGB（`theme: 'base'`）。
- 提示块：Callout 与 Banner 的正文字号统一 `--text-body`——同一提示家族两种正文字号是缺陷；两者的差异只在形态（标题栏块 vs 圆点通栏），语气 → 颜色映射只在 `containers.css`。
- 脚注、@提及：`footnotes.css` / `mentions.css`。这两层里有直接消费第 1 层调色板的写法，与 §2 的"组件只消费第 2 层"并不完全一致，见 §14.3。
- **已失效的选择器（已删除）**：`.prose .spoiler` 与 `.prose .callout` 这两段规则不匹配任何真实产出（渲染器给出 `.md-spoiler` / `.md-callout` / `.md-banner`，见 `inline-marks.ts:72`、`containers.css:12-38`），已从 `prose.css` 移除，`tests/markdown-css-contract.test.ts` 会阻止它们回来。不要再以"兼容旧选择器"为理由恢复。

### 10.1 Markdown 样式职责（谁负责什么）

Markdown 扩展一律使用**真实渲染器输出的 `.md-*` 类名**；CSS 必须与之对齐，不允许为不存在的 DOM 类名保留无意义规则。

| 样式文件                         | 负责范围                                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `prose.css`                      | `.prose` 正文排版：段落、标题、列表、引用、表格、行内代码、裸 `<pre>` 兜底、图片与图注、KaTeX、Mermaid 占位 |
| `code-block.css`                 | 围栏代码块组件：标题栏（文件名 / 语言标识 / 复制按钮）、行号槽、滚动区、折叠遮罩、行高亮与 diff 增删配色    |
| `containers.css`                 | Callout / Banner / Details / Spoiler 等块级容器：外壳、图标区、类型配色、折叠与剧透状态                     |
| `media.css`                      | Gallery / Carousel、图片预览层（`.md-preview`）等媒体交互                                                   |
| `footnotes.css` / `mentions.css` | 脚注、@提及                                                                                                 |
| `reading.css`                    | AI 摘要卡、AI 精读窗口（含窗口内的 Markdown 排版）、评论区；只消费语义 Token，不新增全局材质                |

- **Callout 类型配色只有一个实现**：`.md-callout--*` 的左边线与标题色在 `containers.css`；`prose.css` **不得**再出现同名规则，否则两个文件会争夺同一属性、调色时只改一处就静默失效。
- **Callout 的装饰色与文字色必须分开**：`--notice-tone` 只做左边线、圆点与 8% 底纹（装饰下限 3:1），标题文字用 `--notice-ink`（下限 4.5:1）。中性提示没有功能色，`--notice-ink` 取 `--text-primary`，**不得**复用 `--edge-strong` 这类描边色——早期二者共用同一变量，实测标题只有 1.5:1。
- **Spoiler 是渐进增强**：无 JS 时内容必须正常可读（默认可见，不靠 CSS 兜底隐藏）；JS 初始化后容器带 `data-spoiler-ready="true"`，展开后该项带 `data-revealed="true"`。**不得**用旧的 `.prose .spoiler` 一类选择器把内容永久隐藏——那会让无 JS 读者看不到正文。
- **代码块也是渐进增强**：折叠由客户端按「内容是否超过视口一半」施加，短块不出现控件，`expand` 与用户手动展开后不再折叠；`.code-block__body` 默认不限高，**不得**把 `max-height` 写成无条件的，否则无 JS 时长代码块会被永久截断且没有展开入口。
- **代码卡的骨架只在服务端产出一次**（`highlight.ts` → `renderCard`）。客户端只补复制按钮与折叠，**不得重新解析已生成的 Shiki HTML**、不得把行号塞进 `<pre>` 里——行号是 `<pre>` 的兄弟节点，复制时才天然取不到。

### 10.2 新增 Markdown 扩展的检查清单

每次新增扩展（新语法或新渲染器输出）必须同步确认：

1. Renderer 是否**真实输出**对应类名（读渲染器代码，不靠猜）。
2. CSS 是否存在**能命中**该 DOM 的选择器。
3. CSS 是否存在**没有生产者**的死类（有则删，或补渲染器）。
4. 亮色与暗色是否都只通过语义 Token 取色（无 HEX、无 `dark:` 变体）。
5. 是否需要扩充 `tests/markdown-css-contract.test.ts` 的样例与契约检查（渲染器输出 ↔ CSS 选择器 ↔ 死类扫描三者要同时覆盖）。

---

## 11. 可访问性

对比度门限分两层：`tests/design-tokens.test.ts` 断言下表的 HEX 组合，`tests/design-color-system.test.ts` 断言完整矩阵（亮/暗 × 标准表面 / 派生表面 / 五种便利贴 / Callout / Banner / 导航玻璃 / 玻璃控件）。后者的 `color-mix(in oklab, …)` 按 CSS Color 5 的 OKLab 插值计算，半透明层按 sRGB alpha 合成并只对代表性的背后底色取极值，**不是** sRGB 逐通道近似。两者都用 WCAG 2.x 相对亮度公式。

| 前景                    | 背景                   | 门限                     | 亮色                | 暗色                |
| ----------------------- | ---------------------- | ------------------------ | ------------------- | ------------------- |
| `--color-ink`           | `--color-paper`        | 亮 ≥ 4.5:1，暗 ≥ **7:1** | ✅ 已断言           | ✅ 已断言           |
| `--color-heading`       | `--color-paper`        | ≥ 7:1                    | ✅ 已断言           | ✅ 已断言           |
| `--color-ink-muted`     | `--color-paper-raised` | ≥ 4.5:1                  | ✅ 已断言           | ✅ 已断言           |
| `--color-accent-strong` | `--color-paper-raised` | ≥ 4.5:1                  | ✅ 已断言           | —（暗色未断言此项） |
| `--color-accent`        | `--color-paper-raised` | ≥ 4.5:1                  | —（亮色未断言此项） | ✅ 已断言           |

- 亮色正文是 **4.5:1（AA）**，暗色正文是 **7:1**：暗色下的正文要求比亮色更严，这是夜间纸墨的有意选择，不是笔误。
- 两色的 `--color-heading` 都要求 **≥ 7:1**。
- **旧版 HEX 表格未被任何断言覆盖**的范围：`--color-ink-soft`、`--color-accent-soft`、`--color-accent-line`、`--color-line` / `--color-line-strong`。它们都是装饰/非文本色，按非文本 3:1 口径在完整矩阵里核验。
- 过去 `color-mix()` 混合后的实际底色（`--reading-surface`、`--code-surface`、Callout/Banner 底纹、半透明导航）无法被 `palette()` 解析，本轮已由完整矩阵覆盖。四个功能色（`--color-danger/warning/success/info`）也已纳入：Callout 标题在其自身 8% 底纹上亮色最差 4.83、暗色最差 5.83；Banner 上的 `--text-secondary` 亮色最差 4.80、暗色最差 6.14。
- **仍未被任何断言覆盖，因此不得声称通过**：背后是图片/渐变时的半透明玻璃、亚像素抗锯齿与字体渲染、系统高对比模式、第三方运行时（Mermaid / Shiki / KaTeX）注入的样式，以及 TSX 条件表达式拼出的类名（由「tertiary 装饰白名单」与「accent 不作文字色」两条 Token 级禁令兜底）。

其余口径：

- **文字色分层**：`.meta`（12px）与一切要读的次级文字一律 `--text-secondary`；`--text-tertiary` 是装饰色，静态使用点逐项登记在 `tests/design-color-system.test.ts` 的白名单；`--accent` 禁止作 `color:`，强调文字一律 `--accent-strong`（`footnotes.css` / `prose.css` / `mentions.css` / `media.css` 四处 hover 已改）。
- **特殊表面文字规则**：Code Block / Callout / Banner / Note / Glass / Frost / Navigation 上不能默认套用 `--text-secondary`。规则是 —— ① 五档便利贴纸只用 `--text-heading` / `--text-primary`（secondary 在亮色最深的陶土纸上只有 3.68:1）；② Callout 标题用对应 `--state-*`，Banner 正文可用 `--text-secondary`（亮色最差 4.80）；③ 代码块底 = `paper-sunk`，secondary 4.75 达标；④ 导航玻璃上的分组标题/空态/说明已并入 `--nav-ink`（原 `nav-ink-muted` 只有 3.2–3.4:1）；⑤ `paper-deep` / `frost` 不承载次级文字。完整数值见 `tests/design-color-system.test.ts` 的矩阵输出口径与 §3.3 总览表。
- 焦点环全站一致，不 `outline: none`。
- 动效受 `prefers-reduced-motion` 与 `motion-safe:` 控制。
- 玻璃受 `prefers-reduced-transparency` 控制，退化后仍可读。
- 语义结构：每页一个 `h1`；列表页用 `article` + `h2/h3`；TOC 用 `nav[aria-label]`。
- **图标化控件不得丢语义**：页脚三态主题只显示图标，名字改由 `<input aria-label>` 提供、`title` 给悬停提示、`<svg aria-hidden>` 不参与朗读；选中态除 `[data-active]` 的圆形浮起底外，还有面上的差别（lift + 内描边 + 轻投影），不只靠颜色。三格各 36px、等宽。

---

## 12. 扩展一个新的 Token（流程）

1. 判断属于哪一层：调色板（`@theme`）/ 语义别名（`:root`）/ 材质参数（`:root` 的 `--material-*`）。**不要**直接给组件加 HEX。
2. 亮色写在 `@theme` 与 `:root`，暗色只覆盖对应变量（保持同名）。
3. `pnpm test` —— 引用完整性、硬编码、对比度、文档同步四组检查会立刻告诉你漏了哪（守护范围与盲区见 §14.9）。
4. 在本文第 3/4/5/6 节补一行；本文与 `tokens.css` 必须同批更新。只改一边就会被 `tests/design-doc-sync.test.ts` 拦下。
5. **新增/修改颜色必须同时满足**：① 在 §3.3 总览表里能说出唯一职责，且与已有 Token 不重叠；② 亮暗两套各有值（`design-doc-sync.test.ts` 检查同名）；③ 若用于文字，在完整矩阵覆盖的每个表面上 ≥4.5:1；若只做非文本，≥3:1；④ 组件经语义层消费，不直接取 `--color-*`；⑤ 新增的 `color-mix()` 配方必须在测试里有对应公式与一致断言；⑥ 不得复活已随 `.glass-control` 删除的玻璃 tint 等材质参数（反向断言守护）。改完跑 `pnpm test`，`design-color-system.test.ts` 会逐面报出比值，不会静默通过。

---

## 13. 文件清单

以下路径均已核对存在（`tests/design-doc-sync.test.ts` 会重复检查本节，路径失效即失败）：

```
docs/DESIGN-SYSTEM.md                                 ← 本文

src/design-system/tokens/tokens.css                   ← 唯一 Token 来源（含语义字体栈）
src/design-system/styles/fonts.css                    ← 自托管字体 @font-face（生成物，勿手改）
src/assets/fonts/                                     ← WOFF2 分片 + OFL 许可 + manifest
scripts/fetch-noto-fonts.mjs                          ← 字体抓取/生成脚本
src/design-system/styles/material.css                 ← 材质实现
src/design-system/styles/motion.css                   ← 可复用动效 primitive 与减弱动效策略
src/design-system/styles/prose.css                    ← 正文排版
src/design-system/styles/code-block.css               ← 围栏代码块组件（标题栏 / 行号 / 复制 / 折叠 / diff）
src/design-system/styles/media.css                    ← 图片 / Gallery / 预览层
src/design-system/styles/containers.css               ← 提示块 / 横幅 / 折叠 / 剧透
src/design-system/styles/footnotes.css                ← 脚注
src/design-system/styles/mentions.css                 ← @提及
src/design-system/styles/reading.css                  ← AI 摘要卡 / 精读窗口 / 评论区
src/app/globals.css                                   ← base 层 + @import 编排

tests/design-tokens.test.ts                           ← Token 结构 / 引用 / 硬编码 / 死 Token
 tests/helpers/design-tokens.ts                        ← 共享解析 + OKLab 混色 + 装饰白名单常量
 tests/design-color-system.test.ts                     ← 亮暗对比度矩阵 / Token 架构 / 文字颜色纪律
tests/design-doc-sync.test.ts                         ← 文档与 Token 的同步契约
tests/markdown-css-contract.test.ts                   ← 渲染器类名 ↔ CSS 选择器 ↔ 死类
tests/self-hosted-fonts.test.ts                       ← 字体资源 / 许可 / 字体栈契约
```

**本节不包含截图。** 视觉验收以运行站点为准（见 §14.10）；历史审计截图位于 `docs/audits/`，不属于设计系统交付物。

---

## 14. 设计约束与实现状态

每条规则都标注它现在处于哪个状态，**不允许把 C 读成 A**：

- **A** = 已有实现，**且**由自动化测试守护。
- **B** = 已有实现，但**没有**自动化守护（靠人工评审维持）。
- **C** = 新增的设计建议，**尚未实施**，不构成当前事实。

### 14.1 CJK 字重与合成粗体风险

现状是 **B**。全站只有两档显式字重：**CSS `font-weight: 600` 共 15 处**、**`font-weight: 500` 共 4 处**（`grep -rn 'font-weight: *600' src/ --include=*.css`，2026-11-16 实测）。**没有 300 / 400 / 700 的显式声明**：`400` 是 `body` 的浏览器默认值，不写即继承；`300`/`700` 全站零使用。TSX 侧另有 `font-medium`（500）**6 处**、`font-semibold`（600）**1 处**，其余文字靠 CSS 或默认继承。

> 本节历史数字（"CSS 600 共 8 处、500 一处"）已作废：那是 Nav 与页脚重构之前的快照，当时 `.nav-avatar__fallback`、`.nav-identity__avatar`、`.nav-identity__name`、`.ai-summary__label`、`.comment__author`、`.comment-composer__whisper-label` 尚未存在或未计入。**统计口径是「源码里出现 `font-weight:` 的规则块数」，不是文档行数**，改代码后必须重跑计数。

按风险分类（下表即这 15 处 CSS 600 + 4 处 CSS 500）：

| 位置                                                | 字重 | 字体族                          | 场景                 | 合成粗体风险                                                                                                                                                        |
| --------------------------------------------------- | ---- | ------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `globals.css`（`body` 内的 `h1–h6`）                | 600  | `--font-sans`（继承自 body）    | 全站标题基线         | 低：`Noto Sans SC` 是 100–900 可变字体，600 是真字重；仅当 Web Font 未加载、回退到 `Microsoft YaHei`（只有 Regular/Bold）时才可能被合成                             |
| `prose.css`（`.prose :is(h1,h2,h3,h4)`）            | 600  | `--font-serif`                  | **中文正文标题**     | 低：`Noto Serif SC` 是 200–900 可变字体，600 是真字重（自托管，见 §5）；只有当字体文件加载失败、回退到 `Songti SC` / `SimSun` 时才回到"只有 Regular/Bold"的两档情形 |
| `prose.css`（`strong`）                             | 600  | `--font-sans`                   | 强调段               | 中低：sans 家族普遍有半粗                                                                                                                                           |
| `prose.css`（`th`）                                 | 600  | `--font-sans`（caption + 大写） | 表头                 | 低：拉丁为主、字号小                                                                                                                                                |
| `containers.css`（`.md-callout__title`）            | 600  | `--font-sans`                   | 提示块标题           | 中：内容是中文                                                                                                                                                      |
| `containers.css`（`.md-details__summary`）          | 600  | `--font-sans`                   | 折叠块摘要           | 中：内容是中文                                                                                                                                                      |
| `mentions.css`（`::before` 徽标 `GH`/`TW`/`TG`）    | 600  | `--font-sans`                   | 平台徽标文字         | 低：拉丁字形                                                                                                                                                        |
| `footnotes.css`（`.prose .footnotes__title`）       | 600  | `--font-sans`                   | 小字 + 0.12em 字距   | 低                                                                                                                                                                  |
| `reading.css`（`.ai-summary__label`）               | 600  | `--font-sans`                   | AI 摘要标签          | 中：内容是中文，但字号 12px                                                                                                                                         |
| `reading.css`（`.comment__author`）                 | 600  | `--font-serif`（继承自父块）    | 评论作者名           | 中低：中文姓名，字号 12px                                                                                                                                           |
| `reading.css`（`.comment-composer__whisper-label`） | 600  | `--font-sans`                   | 悄悄话表单标签       | 中：内容是中文                                                                                                                                                      |
| `reading.css`（`.ai-gen__mark`）                    | 600  | `--font-sans`                   | `AI` 徽章            | 低：拉丁字母，本轮已从 10px 提到 `--text-meta`                                                                                                                      |
| `globals.css`（`.nav-avatar__fallback`）            | 600  | `--font-sans`                   | 头像首字母兜底       | 低：单个字母                                                                                                                                                        |
| `globals.css`（`.nav-identity__avatar`）            | 600  | `--font-sans`                   | 导航身份块头像首字母 | 低：单个字母                                                                                                                                                        |
| `globals.css`（`.nav-identity__name`）              | 600  | `--font-sans`                   | 导航身份块名称       | 中：中文，但字号 15px 且有 `text-overflow: ellipsis`                                                                                                                |
| `globals.css`（`.nav-link`）                        | 500  | `--font-sans`                   | 顶栏一级导航         | 低                                                                                                                                                                  |
| `friend-postcard.css`（`.friend-postcard__title`）  | 500  | `--font-serif`                  | 友链卡片名称         | 中低：可能含中文                                                                                                                                                    |
| `friend-postcard.css`（`.friend-expired__name`）    | 500  | `--font-serif`                  | 已过期友链站名       | 中低：可能含中文                                                                                                                                                    |
| `friend-postcard.css`（`.friend-postmark text`）    | 500  | `--font-sans`（10px，SVG）      | 邮戳弧形字（装饰）   | 低：纯装饰图案                                                                                                                                                      |
| `reading.css`（`.article-info__heading`）           | 500  | `--font-sans`                   | 文末信息区标题       | 低                                                                                                                                                                  |

结论与建议（**不改任何 CSS 字重**）：

- 语义方向保持不变：**400 正文 / 500 导航与次要强调 / 600 标题与表头**。15 处 600 里没有一处是正文段落，4 处 500 全部是导航项、卡片名称或信息区标题 —— 与这条方向一致。
- 自托管之后，"中文衬线只有 Regular/Bold 两档"这个前提**在 Web Font 命中时不成立**：`Noto Serif SC` 提供 200–900 连续字重，600 不再依赖系统字体解析。因此这一条从"高风险待验收"降级为"**降级路径上的残余风险**"——只有字体文件加载失败时才复现。
- 不能把 600 一律降成 500：即便在降级路径上，500 与 600 也都会落到同一个真字重或同一个合成品上，**降低数值不等于降低合成风险**，反而可能让拉丁与中文看起来不一致。
- 仍需人工验收的点（不是自动化能回答的）：100–400 字重区间在真实正文尺寸下的观感，以及 Web Font 加载失败时 `Songti SC` / `SimSun` 的合成粗体是否可接受（见 §14.10）。**这是设计决策，不是文档修正**。
- 自动化守护（**A**，已实现）：`tests/typography-contract.test.ts` 断言「同一条规则里同时出现 `--font-serif` 与 `font-weight: 600`」只能落在标题族选择器（含 `h1–h6` 或 title/heading 语义）。靠**继承**拿到衬线的选择器（如 `.comment__author`）不在覆盖范围内——静态扫描无法还原继承链，这是已知盲区，不假装全覆盖。同批守的还有：禁止显式 `font-weight: 400`（那是继承默认值，写出来只会在换字体时多一个同步点）。

### 14.2 字号角色与衬线一致性

- 字号角色映射见 §5.1：**13 个 Token**各自有明确语义，**同一 px 不代表同一语义**（`--text-h3` 与 `--text-lead` 都是 1.125rem，前者是层级、后者是语气）；旧有的叠字水印装饰层已整体移除，不再有大于正文标题的装饰字号。**A**（`tests/design-doc-sync.test.ts` 校验映射表里的 Token 真实存在）。
- **标题字号与行高的配对（A）**：四个标题档位（display / pageheading / headline / title）现在都用「一个工具类同时给出 font-size + line-height + letter-spacing」的方式消费，组件层不再出现标题上的 `leading-[...]` 任意值覆盖，也不再出现 `text-[calc(var(--text-display)*0.78)]` 这类自算字号。原实现的四处覆盖（首页 h1 `leading-[1.2]`、文章 h1 `0.78/0.82 + 1.25/1.2`、PageHeader `1.24`、日记 h1 `1.28`）已分别并入 Token。
- 新增 `--text-pageheading` 与 `--text-headline` 的判断依据见 §5：原实现用 `display × 0.78/0.82/0.92` 三个系数表达「内页页头」与「文章标题」两个语义，但系数不是语义、`calc` 出来的行高也无处可查，且 640px 断点换系数时产生 11.7px 台阶。新增后的值与原终值逐一实测对齐，因此首屏观感不变。
- 特殊排版用法现状（**A**，已重新盘点）：文章行标题已改用 `--text-rowtitle`；归档 32px 年月与标签页动态字号在后续重构中已不存在。**仍保留的 6 处字面量字号**全部登记在 `tests/typography-contract.test.ts` 的 `ALLOWED_LITERAL_SIZES`（带理由）：40px 日记日号、28px 归档年份、17px 页头描述、17px 空态说明、18px 搜索输入、15px 搜索占位。新增第 7 处会让测试失败，删除实现则对应白名单条目失效——两个方向都拦。
- 导语衬线**已统一**（**A**）：文章页与首页 Hero 都用 `--font-serif`，行高统一取 `--text-lead--line-height`。`tests/typography-contract.test.ts` 双向守护——导语段落缺 `font-serif`、或自己写 `leading-[...]` 覆盖，都会失败（两个大号标签用法在例外清单里，带理由）。

### 14.3 中性色阶与分层例外

纸（5 级）：`paper` 页面底 → `paper-raised` 卡片 → `paper-lift` 最高光 → `paper-sunk` 沉底 → `paper-deep` 最深（现仅暗色材质用，见 §3.1）。
墨（3 级文字 + 1 级装饰）：`ink` → `ink-soft` → `ink-muted` 是文字层级，`ink-faint` **不是第四级灰**，而是装饰专用色（图标 / 分隔 / 图表线 / 未激活控件），禁止承载任何要读的文字。视觉层级靠字号、字重、字距，不靠压低对比度。
线（2 级）：`line` 实线 / `line-strong` 虚线与引用左线。
**A**：`--surface*` / `--text*` / `--edge*` 与调色板的一一对应关系由 `tests/design-doc-sync.test.ts` 校验（文档 §4 的"代理到"必须与源码同批改动）。

**正文链接的下划线必须用 `--accent`，不能用 `--accent-soft`**（**A**，2026-11-17 修正；2026-12-09 Clear Periwinkle 换色后重算）

正文链接是 `color: inherit` —— 与周围文字**完全同色**（实测 `linkVsBody = 1`），下划线是唯一的识别线索。它因此不属于「装饰」，必须满足 WCAG 1.4.11 的 3:1 非文本对比：

| 下划线色                   | 亮/阅读面 | 亮/页面底 | 暗/阅读面 | 暗/页面底 | 判定              |
| -------------------------- | --------- | --------- | --------- | --------- | ----------------- |
| `--accent-soft`（旧）      | 2.12      | 2.04      | 4.49      | 4.94      | ❌ 亮色两处 < 3:1 |
| **`--accent`（现）**       | **4.02**  | **3.85**  | **7.17**  | **7.88**  | ✅                |
| `--accent-strong`（hover） | 5.87      | 5.62      | 9.17      | 10.08     | ✅                |

> **口径与取数方式**（2026-12-09 重算）：四个面都按 `tokens.css` 的配方计算——亮色阅读面 = `--color-paper-lift`（`#ffffff`），暗色阅读面 = `color-mix(in oklab, raised 94%, paper)` = `rgb(23,23,26)`，页面底取 `--color-paper`。暗色阅读面是 `color-mix` 合成色，必须先经 OKLab 插值解析成 sRGB 再算对比度（`tests/design-color-system.test.ts` 的 `mixOklab` 有浏览器 8bit 结果的 oracle 自检）。
>
> **本节曾有两个错误数字必须作废**（旧靛蓝时期）：`--accent` 暗色曾写 10.64、hover 曾写 8.29。它们是把 `oklab()` 的前三个数字当成 RGB 0–255 直接代入亮度公式得出的（`0.22` 被当成接近零的通道值），量级完全失真。教训：**涉及 `color-mix` / `oklab` 的表面，必须先在浏览器里解析成 sRGB 再算**。
>
> 换色后 `--accent-soft` 在暗色反而过线（4.49 / 4.94），但**结论不变**：下划线色必须两套主题一致地用 `--accent`，不能按主题切色——亮色 soft 仍只有 2.04 / 2.12，且「静置与 hover 必须不同色」由 `--accent` → `--accent-strong` 保证。

hover 从 `--accent` 抬到 `--accent-strong` 并加粗到 2px，保持可感知的层次；`focus-visible` 走全局 `--focus-ring`（`--accent`，outline 为 `solid 2px rgb(101,126,184)` 亮 / `rgb(139,163,224)` 暗，即 `#657eb8` / `#8ba3e0` 的不透明换算）。全站未定义 `:visited` 样式，访问过的链接外观不变 —— 这是既定取舍（文章链接多为一次性跳转，标记已读收益低），不是缺陷。

`tests/design-color-system.test.ts` 有 4 条断言锁住这一点：静置与 hover 都必须声明下划线色、静置色在所有承载表面 ≥3:1、hover 与静置必须不同色、`color: inherit` 与 `text-decoration: underline` 必须同时存在（否则链接完全不可辨）。

分层例外（**A**，本轮收敛）：§2 说组件只消费第 2 层，现在只剩**一处受控例外** —— 图片预览的**反色浮层**（`media.css` 的遮罩/前景、`reading.css` 的一处遮罩）必须直接取 `--color-ink` / `--color-paper`，因为它的语义就是「遮罩用墨、前景用纸」，套正向语义别名反而会在暗色下失效。例外以文件+Token 为单位登记在 `tests/design-color-system.test.ts`，新增一处就会失败，登记项失效也会失败。

原先的散乱引用已全部归入语义层：`prose.css` 的列表圆点与引用左线走 `--accent-soft`，`--accent-line` 由 `.ai-gen` 左线与 code-block 展开钮 hover 边框消费；功能色改走 `--state-*`（Callout / Banner / Ins / diff / Toaster / 表单错误）；`--accent-wash` 类底色改走 `--accent-wash`。历史判断保留在本段，不再作为待办。

### 14.4 Accent 使用纪律

- 规则：主题色承担交互识别，**不做大面积填充**；正文永远是墨色（§1、§3.1）。
- 状态：**A**。本轮把 Accent 拆成两条可测职责：`--accent` 是**装饰与交互边界**（细线、焦点环、进度条描边、指示点、下划线颜色、按钮填充，非文本 ≥3:1，2026-12-09 Clear Periwinkle 后亮色最差 3.16 / frost，暗色最差 4.18 / frost），`--accent-strong` 是**唯一可用于文字的强调色**（全表面 ≥4.5:1，亮色最差 4.63 / frost，暗色最差 5.36 / frost）。`--accent-active` 是调色板级的按下态预留，当前无别名、无消费者。`tests/design-color-system.test.ts` 直接禁止 `color: var(--accent)` 与 `text-[var(--accent)]`，四处曾把 accent 当文字用的 hover/角标已改为 `--accent-strong`。
- `--accent-strong` 与 `--color-info` 在 v2 里已拉开（ΔE 23.99，v1 只有 7.54）但语义不同：前者是交互，后者是状态，**不合并**；`--accent-soft` 与 `--accent-line` 是填充与描边两种用途，**不合并**；`--edge-frost` 与 `--accent-line` 一个是中性冰面框、一个是强调细线，**不合并**。理由见 §3.3。
- **明确不作为测试**：用源码统计去证明"Accent 视觉面积 ≤5%"是不可靠的 —— 源码里出现的次数与渲染面积没有对应关系（一个 `bg-accent-wash` 可以铺满整屏，也可以只有 2px）。因此本条**只作为视觉纪律**，由 §14.10 的人工验收负责，不新增会误报的自动测试。

### 14.5 Blur 与材质层级

现状是 **A/已定案**：`material.css` 头注释与实现一致 —— 材质层的 `backdrop-filter` 只出现在 `.glass-*`，另有两处**组件专属**模糊单独记录。

| 材质                                                    | 位置                     | 模糊                                                | 参数归属                            |
| ------------------------------------------------------- | ------------------------ | --------------------------------------------------- | ----------------------------------- |
| `.glass-nav`（导航卡片 / 工具胶囊内的 `.nav-glass` 层） | `material.css`           | `--nav-blur`：亮 14px / 暗 12px                     | 导航语义 Token（§4.1）              |
| 已删除的整行玻璃薄片类（原 `.glass-bar`）               | —                        | 无 DOM 生产者，已删除（见 §7）                      | 死 CSS，不再计入材质                |
| 已删除的工具组圆按钮冰面（原 `.glass-control`）         | —                        | 无 DOM 生产者，已连同五个专用材质参数删除（见 §7）  | 死 CSS，不再计入材质                |
| `.glass-panel`（搜索面板）                              | `material.css`           | **无模糊**（刻意实色，避免菜单与正文叠字）          | 语义 Token + `--material-glass-rim` |
| `.nav-panel`（菜单面板，实色）                          | `globals.css` 导航样式块 | **无模糊**（实色 `--surface-raised`，避免正文透字） | 语义 Token（§4）                    |
| Gallery 翻页按钮                                        | `media.css:196`          | `blur(6px)` + `color-mix(--surface-raised 88%)`     | **组件专属参数**（有意不 Token 化） |
| 图片预览遮罩 `.md-preview`                              | `media.css:233`          | `blur(8px)` + `color-mix(--color-ink 84%)`          | **组件专属参数**（有意不 Token 化） |

边界判定（已定案，不再作为待办）：模糊只用于"必须压住滚动内容或图片"的薄层，正文卡片永不使用。

- 材质层现存的玻璃参数只有 `--material-glass-rim`（`.glass-panel` 顶缘高光）；`.glass-nav` 的模糊与饱和走 `--nav-*` 导航语义 Token。
- `.md-gallery__nav` 的 `blur(6px)` 与 `.md-preview` 的 `blur(8px)` 是**组件专属参数**：它们服务于图片交互，透明度、用途、主题无关性都与顶栏玻璃不同。**不得**为了"统一"把它们改成导航玻璃的模糊参数（顶栏半径与小面积按钮的 6/8px 用途不同，合并属于实质视觉变更）。

关闭路径（**A**，可人工验证）：删掉 `globals.css:3` 对 `material.css` 的 `@import`，站点仍是完整的纸色排版 —— 这是材质层与排版层解耦的真实边界。

### 14.6 动效语义与 reduced-motion

- 语义：动效**只解释状态变化**，不做装饰性位移。`motion.css` 提供可复用的淡入、上移、面板入场与错峰类；页面过渡使用 240ms，首页区块使用 420ms 淡入并以 140/280ms 错峰。各值均来自 duration / ease Token，不做额外戏剧化效果。**A**：实现与路径已核对；Reduced Motion 浏览器行为未单独实测。
- 降级：**A** 有实现、**B** 无测试。`globals.css:30-41` 在 `prefers-reduced-motion: reduce` 下把 `scroll-behavior` 改 auto 并统一缩短 animation / transition；`motion.css` 对页面、面板与首页入场动画显式关闭；另有局部 reduced-motion 覆盖（`prose.css`、`media.css`、`containers.css` 等）。
- 注意：全局 `!important` 兜底已经覆盖了绝大多数情况，`motion-safe:` 属于"额外保守"的写法，不是缺失。不要为了统一风格而新增无意义检测。

### 14.7 最小字号护栏

- 事实：**A**（本轮由 B 升为 A，补齐了自动化守护）。最小字号角色是 `--text-meta` = 0.75rem（12px）。
- **旧表述已作废**：本节曾写「全站唯一低于 12px 的 `font-size` 是 `.friend-postmark text` 10px」。那是**只扫绝对数值**得出的结论，漏掉了 em 链与伪元素。2026-11-17 的实测把真实清单扩到 **7 条**（5 条现存 + 2 条已处理，见下两表），其中 `.prose .md-mention::before` 与 `.home-more__count` 是旧口径完全看不到的。

**判定口径（三层，缺一层就会漏）**：

| 来源              | 例子                        | 能否只靠文本匹配               |
| ----------------- | --------------------------- | ------------------------------ |
| 字面量 px / rem   | `font-size: 10px`、`0.7rem` | 能                             |
| 语义 Token        | `var(--text-caption)`       | 能（需查 Token 值）            |
| **相对父级 em**   | `0.9em`                     | **不能** —— 取决于祖先最终字号 |
| **继承 / 伪元素** | `::before` 生成内容         | **不能** —— 不在 DOM 里        |

`.prose code { 0.875em }` 是这条口径最好的例子：正文段落里算 14.875px（合格），落进 13px 的脚注区就是 11.375px（不合格）。**同一段 CSS 文本，两个结论**，所以 em 必须结合祖先求值。

**当前全部低于 12px 的规则（`tests/small-fonts.test.ts` 断言此表与源码一致）**：

| 选择器                           | 求值                                | 分类           | 依据                                                                  |
| -------------------------------- | ----------------------------------- | -------------- | --------------------------------------------------------------------- |
| `.friend-postmark text`          | 10px 字面量                         | decorative     | SVG 用户单位，随邮戳等比缩放，属图案（且 `svg` 本身带 `aria-hidden`） |
| `.prose .heading-anchor`         | 0.7em × 16px(h4) = **11.2px**       | decorative     | `opacity: 0`，仅 hover/聚焦出现（0.8 正文降到 16px 后由 11.9px 变 11.2px，豁免依据不变） |
| `.home-more__count`              | 0.95em × 12px = **11.4px**          | decorative     | JSX 标了 `aria-hidden="true"`，读屏不读它                             |
| `.prose .footnote-backref__hint` | 0.9em × 13px(脚注) = **11.7px**     | footnote-inner | 脚注区已是 13px 次级说明，内部再小一档                                |
| `.prose code`                    | 0.875em × 13px(脚注) = **11.375px** | footnote-inner | 仅当行内代码落进脚注区                                                |

已解决的问题两条（保留记录，不再是豁免）：

| 选择器                       | 原值                   | 处理                             | 原因                                                                       |
| ---------------------------- | ---------------------- | -------------------------------- | -------------------------------------------------------------------------- |
| `.prose .md-mention::before` | 0.7em × 17px = 11.9px  | **改为 0.71em = 12.07px**（0.8 正文 16px 后再提到 0.75em = 12px） | 见下条说明                                                                 |
| `.home-more__notify-state`   | 0.95em × 12px = 11.4px | **删除规则与豁免**（2026-11-17） | TSX 里零消费者（订阅面板迁成模态弹窗后遗留的死 CSS），给它发豁免是虚假覆盖 |

- **平台徽标为什么不是豁免而是改字号**：`.prose .md-mention::before`（GH/TW/TG）曾经是 11.9px。它挂在 `::before` 上，而**生成内容加不了 ARIA 属性**——「装饰类可证」的三个条件（`svg` / `opacity:0` / `aria-hidden`）一个都不成立。既然它承载「这是哪个平台」的信息，正确处理是把字号提到 12px 以上（0.7 定案提到 0.71em = 12.07px；0.8 正文降到 16px 后同步提到 **0.75em = 12px**），而不是塞进白名单。
- **`.home-more__count` 为什么归 decorative 而不是 footnote-inner**：它的真实父级是 `.home-more__entry`（12px），不是 `.footnotes`。原来的 `footnote-inner` 归类套错了理由——真正成立的是 JSX 上的 `aria-hidden="true"`。`aria-hidden` 是 DOM 属性，CSS 里看不到，因此证明必须跨文件到 TSX 取（`tsxAriaHiddenClasses()`）。
- **KaTeX 的 `.vlist-s` 不在名单里**：它来自 `node_modules` 的第三方样式表（零宽占位，1px），不归本项目维护，列进来等于把别人的问题伪装成本项目已审核的例外。

**守卫实现**（**A**）：

- 判定内核：`tests/helpers/small-fonts.ts`（482 → 约 600 行）；断言：`tests/small-fonts.test.ts`（**34 用例**）。
- 白名单 `SUB_12PX_ALLOWANCES` 分三类：`structural` / `decorative` / `footnote-inner`，每条必须带理由。
- 六条纪律，任一不满足即失败：
  1. 白名单选择器必须真实存在（失效即报错）；
  2. 装饰类必须给出**可机检**的证明（`svg` / `opacity:0` / `aria-hidden`），且该条件在规则里成立；
  3. 装饰证明返回**成立集合**而非单值——`.friend-postmark` 的 `<svg>` 同时满足 `svg`（结构）与 `aria-hidden`（语义），声明哪条都应认可，顺序不该决定对错；
  4. 脚注类必须登记 em 求值祖先、解析值**确实** < 12px，且祖先选择器必须含 `.footnotes`（"脚注内再小一档"这个理由对它才成立）；
  5. 白名单条目的类名必须在 `.ts` / `.tsx` 里有真实生产者——**死豁免**（CSS 还在、DOM 没了）同样失败；
  6. **TSX 侧零容忍** —— `text-[11px]` / `text-[0.7rem]` 一律失败，因为任意值没有"场景"可辩。
- **`aria-hidden` 必须跨文件证明**：它是 DOM 属性，CSS 里永远看不到。`tsxAriaHiddenClasses()` 扫 TSX 的 JSX 开标签，把带 `aria-hidden` 的类名收集起来供装饰证明使用。只看 CSS 会把 `.home-more__count` 误判成「承载信息的小字」。
- **`svg` 证明要求结构证据**：`text` / `textPath` 必须作为**元素名**出现，**且该 CSS 文件里确实存在 `svg` 元素选择器**。否则 `.prose text` 这种写法会被误判成「SVG 文字」而白送豁免（实测 `prose.css` 里没有任何 `svg` 选择器，`friend-postcard.css` 有 `.friend-postcard__mark svg`）。
- **em 祖先必须显式登记**（`EM_ANCESTORS`）而不是猜：`.footnotes` 是 `.prose .footnote-backref__hint` 的 DOM 祖先，但它既不出现在后者的选择器里，也不在同一条规则链上。未登记祖先的 em 规则判为**不可验证**（不是放行）。
- **渲染器产出的类名也算有生产者**：`heading-anchor` 与 `footnote-backref__hint` 不是 JSX，而是 `src/lib/content/markdown.ts` / `footnotes.ts` 用模板字符串拼的 HTML。死豁免检测因此扫 `.ts` 与 `.tsx`，只扫 `.tsx` 会把它们误报成孤儿。
- **反向验证记录**：注入一条指向死 CSS（`.home-more__panel-hint`）的豁免后，三个守卫同时失败（无生产者 / 祖先缺失 / 祖先非脚注容器）；注入一条不存在的选择器后，失效检查失败。确认守卫不是空转，验证后已还原。

**已知盲区（如实记录，不假装全覆盖）**：TSX 里由条件表达式拼出的类名、跨行拼接的 class 字符串，静态扫描无法可靠还原最终 DOM；这部分由对比度矩阵与 Token 级禁令兜底。另外 `inherit` 不视为独立小字号来源（它的实际大小由父级决定，父级自己会被检查）。

### 14.8 死 Token 的识别与处理原则

**定义（可自动判定的那一类）**：语义别名层的 Token 不生成 Tailwind 工具类，唯一消费方式是 `var()`。若它在 `tokens.css` 之外没有任何 `var()` 引用，即为死 Token。

当前白名单为**空**（**A**：`tests/helpers/design-tokens.ts` 的 `KNOWN_DEAD_ALIASES`）：「颜色系统收敛」轮按完整证据链删除了原登记的 surface-glass 死别名 —— 它在 CSS、Tailwind 工具类、TSX、运行时动态引用、暗色覆盖、测试白名单、文档七处都无消费者，底层 `--color-frost` 仍经 `--edge-frost` 活着。历史判断保留在本段，不重复当作新发现报告。

**2026-11-15 `.glass-control` 死链清理**：工具组改用 `.toolbar-dock` 的 `.glass-nav` 后，`.glass-control` 失去全部 DOM 生产者（2026-11-15 工具组改组时曾决定「保留定义」，本轮审计后改为删除，与 `.glass-bar` 同例）。同批删除五个只被该类消费的材质参数：material-glass-tint（亮暗两套三元组）、material-glass-alpha-control、material-glass-alpha-control-hover、material-glass-blur、material-glass-saturate，并移除 tint/frost 逐通道同源断言（失去比对对象）。`--color-frost`、`--edge-frost`、`--material-glass-rim`、`.glass-nav`、`.glass-panel` 全部保留且有消费者。五个参数已登记进 `design-color-system.test.ts` 的「已删除 Token 不允许复活」名单，`markdown-css-contract.test.ts` 同时断言 `.glass-control` 选择器不得重新出现。

| Token                | 状态                                           | 处理                                                       |
| -------------------- | ---------------------------------------------- | ---------------------------------------------------------- |
| `--ease-in-out-soft` | 动效 Token：无 `var()`、无 `ease-*` 工具类使用 | 仍登记在单独的动效名单，`tests/design-tokens.test.ts` 守护 |

**必须区分、不得误判为死 Token**：

1. **主题内部引用**：`--focus-ring-color`、`--shadow-color` 只被 `tokens.css` 内其它 Token 消费 —— 删除会破坏定义链。
2. **调色板 → 别名链**：`--color-paper-raised`、`--color-ink-*`、`--color-heading`、`--color-line-strong` 等只在 `tokens.css` 内被第 2 层引用，是**分层正常现象**。
3. **工具类间接消费**：`@theme` 里的 Token 会生成 Tailwind 工具类（`font-serif`、`text-display`、`text-lead`、`border-line` 等已在用）。**静态源码扫描无法可靠判定这一层的死 Token**（详见 §14.9），因此不在自动检查范围内断言它们死了。
4. **Token 的消费者被删了，但 Token 本身还在用**：`--color-paper-deep` 的 prose 消费者（`.prose .spoiler`）已随失效选择器一并删除，但暗色值仍被 `--material-ambient` 消费（§3.1）。**亮色暂无消费者不等于可以删除**——它是有意保留的预留位，删除属于设计决策。

**处理原则**：默认只记录、不删除 —— 删除 Token 属于设计决策（可能是有意保留的预留位），且必须同批改 §3/§4/§6 与暗色覆盖。**本轮唯一例外**是上面那条：七处证据全部为零，且已于同批删除定义、白名单与文档行。`tests/design-color-system.test.ts` 另有「已删除 Token 不允许复活」的反向断言。

本轮同时删除的两个导航别名（原 nav-icon / nav-ink-muted）不属于死 Token：它们有消费者，只是与 `--nav-ink` 无独立视觉职责，属于**合并**而非删除，见 §4.1。

死 CSS 的识别（**A**，已实现）：`tests/markdown-css-contract.test.ts` 把渲染器输出 ↔ CSS 选择器 ↔ 死类扫描串起来检查 —— 正文扩展块必须以渲染器真实产出的 `md-*` 类名命中，`.prose .spoiler` / `.prose .callout` 这类旧选择器一旦回来即失败。范围是正文扩展块，不是全站 CSS AST。

### 14.9 自动化守护范围与盲区

| 规则                                                                 | 测试                                                            | 状态                                                                                    |
| -------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Token 族结构、暗色覆盖同名                                           | `design-tokens.test.ts`                                         | A                                                                                       |
| `var()` 引用完整性（全 CSS + TSX）                                   | `design-tokens.test.ts`                                         | A                                                                                       |
| TS/TSX 层禁止 HEX 字面量                                             | `design-tokens.test.ts`                                         | A                                                                                       |
| **CSS 层禁止 HEX / `rgb()` / `hsl()` 字面量**（`tokens.css` 豁免）   | `design-tokens.test.ts`（本次扩展）                             | A                                                                                       |
| **CSS 层禁止 `dark:` 变体**（本次扩展）                              | `design-tokens.test.ts`                                         | A                                                                                       |
| **语义别名死 Token 白名单**（本次新增）                              | `design-tokens.test.ts`                                         | A                                                                                       |
| **字号角色使用情况**（本次新增）                                     | `design-tokens.test.ts`                                         | A                                                                                       |
| 对比度门限（§11 表中 5 组 HEX）                                      | `design-tokens.test.ts`                                         | A                                                                                       |
| 亮暗对比度矩阵（标准/派生表面、便利贴、Callout/Banner、导航/玻璃）   | `design-color-system.test.ts`（本轮新增）                       | A                                                                                       |
| 组件不直接消费调色板 / 状态语义层完整 / 已删除 Token 不复活          | `design-color-system.test.ts`（本轮新增）                       | A                                                                                       |
| tertiary 装饰白名单 / accent 不作文字色 / 小字号×弱色                | `design-color-system.test.ts`（本轮新增）                       | A（覆盖范围与盲区写在测试文件头）                                                       |
| `.glass-control` 类与五个专用材质参数不得复活；frost 语义链保留      | `design-color-system.test.ts` / `markdown-css-contract.test.ts` | A                                                                                       |
| 文档 Token 存在性 / 精确值 / 字体栈 / §13 路径                       | `design-doc-sync.test.ts`                                       | A                                                                                       |
| Markdown 渲染器输出 ↔ CSS 选择器（`.md-*`）                          | `markdown-css-contract.test.ts`                                | A                                                                                       |
| 失效选择器回归（`.prose .spoiler` / `.prose .callout`）              | `markdown-css-contract.test.ts`                                 | A                                                                                       |
| Callout 类型配色只有 `containers.css` 一处实现                       | `markdown-css-contract.test.ts`                                 | A                                                                                       |
| 导航双态：单 DOM / 三态转换 / 迟滞阈值 / 48rem 断点归属 / 交互冻结   | `nav-dual-state.test.tsx`                                       | A                                                                                       |
| 自托管字体：202 分片 / manifest / OFL / 无外部地址                   | `self-hosted-fonts.test.ts`                                    | A                                                                                       |
| 字体栈单一来源（`tokens.css` 定义、`fonts.css` 只声明 `@font-face`） | `self-hosted-fonts.test.ts`                                     | A                                                                                       |
| `@theme` 调色板层是否被工具类消费                                    | —                                                               | **盲区**：需要 Tailwind 的类名提取，用正则冒充会误报，故不做                            |
| 半透明玻璃背后是图片/渐变时的实际底色                                | —                                                               | **盲区**：矩阵只对五种代表性纯色背后底色取极值，见 `design-color-system.test.ts` 文件头 |
| TSX 条件表达式拼出的最终 class 字符串                                | —                                                               | **盲区**：由 tertiary/accent 两条 Token 级禁令 + 对比度矩阵兜底                         |
| `color-mix()` 合成色的实际对比度                                     | `design-color-system.test.ts`                                   | **A（本轮补齐）**：OKLab 插值 + sRGB alpha 合成；仅对代表性背后底色取极值               |
| 全站 CSS 的 AST 级选择器有效性                                       | —                                                               | **部分盲区**：正文扩展块已由 contract 测试覆盖，其余选择器仍不做脆弱解析                |
| Accent 视觉面积、材质层级、字重观感                                  | —                                                               | 人工验收，见 §14.10                                                                     |

### 14.10 断点使用规范与人工验收

- 断点事实与口径见 §6：**A**（只有 `sm/lg/xl` 三档，无 `md:`/`2xl:`，无 `--breakpoint-*` 覆盖）。
- 组件内部局部尺寸条件（`prose.css` 中两个 `max-width: 640px` 媒体查询）不算断点，**不要为了统一而改写它们**。

**已实测完成（2026-11-17，Chromium / Windows，Dev Server + CDP）**：

| 项目                | 结论 | 证据                                                                                                                           |
| ------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------ |
| 暗色主题全套排版    | 通过 | 正文 13.32:1、h2 16.23:1、引用块 8.18:1、代码块 13.37:1、元信息 7.22:1，全部 ≥ AA 4.5                                          |
| 暗色衬线/无衬线层级 | 通过 | 标题与引用为 Serif、正文为 Sans，截图确认可分                                                                                  |
| 暗色日记卡片        | 通过 | 日号 40px/600 Serif + `tabular-nums`，条目 14.31:1、正文 7.22:1                                                                |
| 320px 极窄屏        | 通过 | 页面横向溢出 0、真正越界元素 0；正文 16.5 字/行；引用/表格/列表/代码块子元素泄漏均为 0                                         |
| 320px 滚到底遮挡    | 通过 | 三档视口 `coveredByNavPx = 0`（浮动底栏不遮蔽末行）                                                                            |
| 日文混排            | 通过 | 见 §5.2「日文字形」；平台字体命中率 100%                                                                                       |
| 正文链接可辨识度    | 通过 | 静置下划线 / hover / focus 数值为 2026-12-09 Clear Periwinkle 换色后的**计算值**（亮 3.85 / 5.62，暗 7.88 / 9.09，均对 raised；阅读面见 §14.3），非重新浏览器实测；focus-visible 结构实测 outline 2px `--accent`（口径见 §14.3） |

**仍未实测（不得写成 PASS）**：

| 项目                    | 状态           | 原因                                                                        |
| ----------------------- | -------------- | --------------------------------------------------------------------------- |
| Safari / macOS 字体观感 | **NOT TESTED** | 无可用环境                                                                  |
| iOS Safari 字体与安全区 | **NOT TESTED** | 无可用环境                                                                  |
| Android Chrome 字体     | **NOT TESTED** | 无可用环境                                                                  |
| Linux Chromium          | 部分等价       | 同 Blink + HarfBuzz 整形，但未在真机跑                                      |
| `:visited` 链接样式     | **无规则**     | 全站（除打印样式）未定义 `:visited`，访问过的链接不变化；属已知取舍，非缺陷 |

以下各项**必须人工视觉验收，本任务未声称通过**：

1. 亮/暗两套在 390 / 768 / 1024 / 1280 下的标题字重观感（§14.1 的合成粗体风险；自托管后主要看 100–400 区间的观感，而不是合成粗体）。
2. `.reading-sheet` 在 ≥640 / ≥1024 的铺纸与内边距节奏。
3. 材质全关（移除 `material.css` 导入）后版面是否仍完整。
4. Accent 的实际视觉面积占比（§14.4）。
5. Gallery 与预览层的组件专属 blur 在深色图片上是否过强（§14.5）。
6. **跨平台字体观感**（自托管后新增的验收项）：Safari / iOS / Windows / Android 上正文与标题的实际字形、行高与字重是否一致；罕见字回退到系统字体时的观感是否可接受（§5.2）。
7. 320–375px 窄屏的**中文标点挤压观感**与 `text-wrap: balance` 换行是否美观 —— 几何已实测合格（见上表），但"好不好看"仍需人眼确认。

### 14.11 文章封面与标题渐变（临时方案）

> **状态（**C**）：临时设计稿，尚未定稿。** 本节记录一次针对文章详情页的试验性调整，不构成当前事实，不是已确立的全局规范；定稿前不要把它当作其他地方可复用的模式。

**设计目的**：让封面与文章标题形成连续的视觉关系——封面底部不再以一条硬边结束，而是溶进标题所在的纸面，使标题成为封面与正文信息之间的衔接段落。

- **结构与方向**：封面（`.article-cover`）与标题容器（`.article-hero`）放进同一个 grid 单元叠着（`.article-cover-stack`），标题对齐到封面底边、直接压在图上；渐变在标题容器内**自上而下**由透明走到纸面底色，读起来是封面底边被标题这段纸色接管。
- **渐变终点**：容器底部 = 封面底边 = 标题结束处，那里正好收成 100% 纸面。容器高度 = 引导高度 + 标题实际高度 + 收尾留白（这三个量都由 `article-cover.css` 里的组件局部变量与标题内容决定，**不是站点 Token**），所以多行标题会把渐变带整体拉长、短标题自动收短，**没有固定高度**，也不会顺流滑进信息区。
- **信息区不参与渐变**：发布日期、阅读时间、阅读量、喜欢数、更新时间、分类与标签全部位于渐变区域之外，继续使用正常页面背景；不叠半透明色、不与封面重叠、不降低对比度。为此发布日期从原来的「面包屑行」下移到元信息行，与阅读数据同一行。
- **文字落点**：标题整体落在渐变带上（这正是本次调整的目的）：文字起始处渐变约 78–88% 不透明，最后一行的位置到 100%；不增加毛玻璃、模糊或装饰性描边。
- **无封面文章**：不渲染封面与渐变容器，标题回到原有的 `mt-5` 间距，不产生空白占位，也不影响标题与信息区的相对节奏。
- **响应式**：引导高度 `clamp(3.5rem, 7vw, 5.5rem)`，标题越长渐变带越长；渐变终点色必须与标题所在表面一致——`<640px` 正文直接铺页面纸（`--surface`），`≥640px` 起 `.reading-sheet` 铺 `--reading-surface`，两边不一致会在纸边留下色差。
- **实现位置**：结构在 `src/app/posts/[category]/[slug]/page.tsx`，样式在 `src/features/articles/article-cover.css`（经 `globals.css` 汇总引入）。
- **待定项**：过渡长度与留白的最终数值、暗色下的观感、以及是否把「封面在前」推广到日记/页面详情，均未定。

### 14.12 索引纸签（标签 / 分类）与筛选便签

> **状态（B）：实现已稳定，纸色取值与暗色细节仍在微调。** 用于 /tags、「探索 → 标签 / 分类」的索引签，以及「探索 → 归档」下方的筛选便签。

**形状**：一张从书页边缘伸出的纸签 —— 左边朝左的尖角，右边圆角矩形，两者是**同一块纸**：`clip-path` 在元素上裁出左尖角（`polygon(0 50%, 0.95rem 0, 100% 0, 100% 100%, 0.95rem 100%)`），右侧圆角由 `border-radius` 提供，二者取交集，圆角不会被裁掉。不是「箭头按钮 + 右侧卡片」拼出来的两件东西。

**投影**：`clip-path` 会连同 `box-shadow` 一起裁掉，所以投影挂在父级 `filter: drop-shadow()` 上，跟随裁剪后的轮廓，用 `--shadow-color` 的透明度档位控制强度。

**文字格式**：标签为 `#标签名 · 数量`，分类为 `分类名 {count} 篇`（分类是一级导航，无 `#` 前缀、字号走 `--text-lead`）。标签名用 `--text-heading` 与衬线体，数量用 `--text-meta` 字号；数量不可用时不渲染该段。数量与名字**都不用**次级色：`--text-secondary` 在这五档纸色上实测 3.94–4.64:1，12–14px 达不到 AA 4.5，因此名字走 `--text-heading`、数量走 `--text-primary`，层级交给字号与衬线差别。

**纸色**：五档低饱和复古纸色，新增语义变量 `--note-sage` / `--note-blue` / `--note-clay` / `--note-ochre` / `--note-cream`（暗色有独立取值，压到纸面之上一点）。饱和度与明度都贴着 `--surface` 走，避免彩色块把版面拽走；不使用荧光色与高饱和色。

**宽度**：`inline-flex` + 内容自适应，短标签自然收、长标签自然长，不写固定宽度；到容器宽度才收，仅在极端长名字上对标签名做省略号兜底。

**颜色分配**：由标签名生成稳定哈希后映射到五档纸色，不用随机数、不加依赖、不改接口与标签数据结构。组件内就地实现 FNV-1a 32 位哈希（不跨 feature 复用实现，避免 taxonomy 依赖 friends），按 UTF-16 code unit 迭代标签名，取无符号结果对 5 取模，落到固定序列 sage / blue / clay / ochre / cream。哈希只依赖 `name` 本身：同名恒同色；新增、删除标签或改变列表顺序都不会影响其它任何标签的颜色；服务端与浏览器计算结果一致。五档纸色及其暗色取值保持不变。代价是相邻标签可能撞色（不再保证列表上五色均匀轮转），这是换取「颜色跟着名字走」的取舍。

**交互**：Hover 整张纸上浮 1.5px、纸色略深（`color-mix` 与 `--text-primary` 混合）、投影加重，不做缩放与旋转；Focus 用 `--focus-ring` 画在未裁剪的外层链接上，保证焦点环不被 `clip-path` 裁掉；`prefers-reduced-motion` 下取消位移与过渡。

**实现位置**：组件 `src/features/taxonomy/components/tag-note-list.tsx`（`TagNoteList` / `CategoryNoteList`），样式 `src/features/taxonomy/tag-note.css`（经 `globals.css` 汇总引入），由 /tags、/explore 的标签与分类分区共用。

**探索 → 归档筛选便签**（`src/features/explore/explore.css` 的 `.explore-filter__option`）共用同一组纸色变量，但不做 clip-path 尖角：它们是四张「挂」在标签线下的圆角便签，顶部被线压住（`translateY(-space-2)`），hover / focus 时整张纸抽出到 `translateY(0)`。选中态**不位移**（避免选中便签与线之间出现缝），靠 accent 描边 + `inset` 内描边 + 纸色 `color-mix` 压深一档区分。

> **工程约束**：`explore.css` 与 `tag-note.css` 都是**未分层** CSS（`globals.css` 直接 `@import`，不进 `@layer`），按 CSS 规范「未分层 > 分层」会盖掉任何 Tailwind 工具类。所以纸签与便签的文字色、纸色、状态样式**只在这两个文件里声明**，TSX 里再写 `text-*` / `bg-*` 颜色类是死代码（曾经写错过，选中态只剩描边没有纸色变化，根因就在这）。

**待定项**：五档配色的最终取值、暗色下的观感、数量为空时的排版，以及是否把尖角换成更钝的楔形，均未定。

### 14.13 等宽字体覆盖范围（0.7 定案）

> **状态（A）**：两栈分工已定案并随 0.7 落地——承载代码 / 键位内容的等宽一律 `--font-code`（自托管 JetBrains Mono），装饰等宽一律 `--font-mono`（纯系统栈）。定案记录见 `docs/MARKDOWN-STYLE.md` §2。

`--font-code` 与 `--font-mono` 的分工收口：**一切承载代码 / 键位内容的等宽走 `--font-code`**，因为代码块里的四个部分——代码正文、行号槽、文件名、语言标识——必须同一套字形，混两套等宽会像两张纸拼的；行内 `code` / `kbd` 同段出现时若与围栏块字形不同，是缺陷不是风格。

**消费 `--font-code`（A，有契约测试守护）**

| 位置 | 选择器 |
| ---- | ------ |
| 代码正文 | `.code-block .code-block__content pre` / 其 `code` |
| 行号槽 | `.code-block__gutter` |
| 文件名 | `.code-block__filename` |
| 语言标识 | `.code-block__lang` |
| 行内代码 | `.prose code`（`prose.css`） |
| 键盘键 | `.prose kbd`（`prose.css`） |
| 公式渲染失败回退 | `.prose code.katex-error`（被 `.prose code` 命中，无需单独规则） |

**消费 `--font-mono`（装饰等宽，A）** —— 只做「数字对齐 / 技术感」的装饰，回归纯系统栈（栈里没有 `'JetBrains Mono'` 名字，拉丁字符不再静默命中自托管字体）：

| 位置 | 选择器 / 位置 |
| ---- | ------------- |
| 有序列表序号 | `.prose ol > li::marker`（`prose.css`） |
| 标题悬停锚点 `#` | `.prose .heading-anchor`（`prose.css`） |
| 相册计数器 | `.md-gallery__counter`（`media.css`） |
| 全屏预览计数器 | `.md-preview__counter`（`media.css`） |
| 错误页 / 空状态详情 | `app/error.tsx`、`components/ui/error-state.tsx` 的 `font-mono` |
| 首页 Hero 行内代码样式 | `components/home/hero.tsx` 的 `font-mono` |
| layout 的一段 meta 文本 | `app/layout.tsx` 的 `font-mono` |

**栈序约束（实测，别改）**：`--font-code` 里 `'Noto Sans SC'` 必须排在 `ui-monospace` / `Menlo` 这些系统族**之前**。macOS 的 CoreText 在首字族缺字时直接做系统替换，不会继续往后找 CSS 列表——把它放最后时，代码里的中文实测落到系统回退（100px 下「中」宽 97.67px）而不是 Noto（100px）；挪到 `'JetBrains Mono'` 之后才真正命中 Noto。ASCII 侧不受影响：仍是 JetBrains Mono 的 0.6em（100px 下 60px，系统等宽为 60.22px）。

**残余事项**：

- 西里尔 / 希腊 / 越南文未托管，落到系统等宽；代码里极罕见，但未实测。
- 跨平台（Windows / Linux / Android）代码块的实际字形与连字观感：**NOT TESTED**。
