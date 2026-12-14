# design

实验性质的 Mix-space 前端主题，暂名 Design

> 目标是实现一个现代化均衡的博客个人空间与阅读新体验

Design 使用 [Mix-Space](https://github.com/mx-space/) Core（12.x）API v2 进行开发，未来会更新到 v3，目前只是为了快速实现利用现有资产使用 v2。

借鉴使用:

- [Shiro](https://github.com/Innei/Shiro) / [Yohaku](https://github.com/Innei/Yohaku)
- [kami](https://github.com/mx-space/kami)
- [mx-starter](https://github.com/miaoermua/mx-starter)

支持 Mix-space [Markdown 扩展(部分)](https://shiro.innei.in/#/markdown),翻译，搜索，评论，友链，一言，项目，点赞，订阅……

与传统 mx 前端不同的是，没有时间线这个概念取而代之是探索，将分类，标签，时间线聚合在一起。

## 技术栈

- Next.js 16
- React 19
- TypeScript 6
- Tailwind CSS 4
- marked / sanitize-html / shiki / katex / mermaid
- Vitest 5 / jsdom / Testing Library
- Node.js 22.12+ / pnpm 10

## 构建与运行

需要 Node.js 22.12+ 与 pnpm 10.x（见 `package.json` 的 `engines` / `packageManager`）。

```bash
pnpm install
cp .env.example .env.local   # 至少填写 MX_SERVER_URL
pnpm dev                     # http://localhost:3000
```

`MX_SERVER_URL` 填后端 origin，**不要**带 `/api/v2`（客户端会自动拼接该前缀），例如 `https://api.miaoer.net`。只想离线预览时设 `MX_MOCK=1`，使用内置 fixtures，无需后端；其余变量说明见 `.env.example`。

生产构建与全量检查：

```bash
pnpm build && pnpm start
pnpm verify                  # typecheck + lint + test + build
```
