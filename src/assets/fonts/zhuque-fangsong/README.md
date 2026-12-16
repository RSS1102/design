# 朱雀仿宋 · Folio 阅读字体

来源：[TrionesType/zhuque v0.212](https://github.com/TrionesType/zhuque/releases/tag/v0.212)，上游标记为预览测试版，只有 Regular 字重。许可原文保存在相邻的 `LICENSE-OFL-ZhuqueFangsong.txt`，保留官方版权信息；字体内嵌的名称、版权与许可字段也随分片保留。

只由文章正文与文章列表摘要、摘录消费，字体栈和缺字回退见 `tokens.css` 的 `--font-reading`。缺字、字体加载失败时回退到已有的自托管 Noto Serif SC，不向第三方字体服务发请求。

## 离线重新生成

1. 从上述官方发布页下载 `ZhuqueFangsong-v0.212.zip`。脚本会校验固定的 SHA-256，拒绝其他版本或被修改的包。
2. 在临时 Python 3.9+ 环境安装 `fonttools[woff]==4.60.2`，不需要增加应用运行时依赖。
3. 在仓库根目录执行：

```sh
python scripts/subset-zhuque-font.py /path/to/ZhuqueFangsong-v0.212.zip
pnpm exec prettier --write src/design-system/styles/reading-fonts.css src/assets/fonts/zhuque-fangsong/manifest.json
```

生成器将已有 Noto Sans 分片当作分组配方，与朱雀实际 cmap 取交集，再将余下码位分组补齐；保留所有原始编码字符及 OpenType 特性所需的字形，不重新绘制字形。每片的 `unicode-range` 与实际 cmap 一致且互不重叠。来源、哈希、字符量和字节数记录于 `manifest.json`，浏览器只下载当前文字需要的分片。

升级时同时核对官方发布包、许可、脚本版本常量、manifest、CSS 与测试。生成器不访问网络，应用构建和读者访问也不依赖上游服务。
