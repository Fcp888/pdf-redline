# PDF Redline

[![CI](https://github.com/Fcp888/pdf-redline/actions/workflows/deploy-pages.yml/badge.svg?branch=main)](https://github.com/Fcp888/pdf-redline/actions/workflows/deploy-pages.yml)
[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-087d72)](https://fcp888.github.io/pdf-redline/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**合同和论文的离线 PDF 对比台 · Compare PDFs locally, one pixel and one clause at a time.**

[在线体验 / Live Demo](https://fcp888.github.io/pdf-redline/) · [中文](#中文) · [English](#english) · [MIT](LICENSE)

![PDF Redline interactive workbench showing tampered contract page 1](docs/studio.png)

![Actual demo export showing a fee change, a shortened payment period, a changed interest rate and a removed clause](docs/demo.png)

## 中文

一份合同的金额、期限和利率都改了，首页却只有约 **0.03%** 的像素变化。PDF Redline 把像素位置和原文改动放在一起，便于逐项核对。变化比例只代表面积，不能衡量风险。

### 本地运行

使用 Node.js 24、npm 和近期版本的 Chrome、Edge 或 Firefox。首次安装依赖需要联网。

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1
```

打开终端打印的本地地址。也可以把完整的 `dist/` 复制到离线电脑，使用本地静态 HTTP 服务打开。请保留子目录和文件结构，直接双击 HTML 可能阻止加载模块或 Worker。开发时运行 `npm run dev`。

### 从示例开始

启动时，浏览器在内存中生成两份虚构合同。点击顶部示例按钮可以重新载入。

| 页码 | 核对重点                                                                 |
| ---- | ------------------------------------------------------------------------ |
| 1    | ¥12,800 → ¥18,200，30 天 → 15 天，10.00% → 18.00%                        |
| 2    | 无变化，用来检查误报                                                     |
| 3    | B 向右移动 8 个渲染像素、向下移动 6 个像素，删除了保密义务延续五年的条款 |
| 4    | 页脚从 CONFIDENTIAL 改为 INTERNAL USE                                    |

1. 点击或拖放文件到 A 和 B，分别替换原始版和修订版。中间的双箭头可交换版本。
2. 通过缩略图和「下一个变化页」定位。叠加视图中，红色表示删除，青绿色表示新增。「仅看差异」隐藏未变像素。并排视图共用缩放和滚动，卷帘可以拖动，闪烁模式按空格键切换。
3. 在「对比设置」调整颜色容差（0–60，默认 18）和自动对齐。若 B 在第 3 页插入 2 页，将起始页设为 3、偏移设为 2。A3 将与 B5 配对，B3 和 B4 单列。若 B 删除 2 页，偏移填 −2。一次支持一段连续插删。
4. 在叠加或「仅看差异」视图中勾选「高对比度」，橙色表示删除，蓝色表示新增。缩略图和 PDF 导出保留红绿配色。
5. 在右侧将当前页对标为「待审核」「已核实」或「需复核」，可选填本页审核备注。缩略图同步显示状态。状态与备注仅存于内存，刷新、替换或交换文件、修改对比参数都会重置。
6. 在「对比设置」中可勾选「自动匹配多处插删页面（按文本指纹）」，使用 Needleman-Wunsch 全局序列对齐处理长合同中的多处插页/删页。
7. 在「导出报告」中复制 Markdown 审阅摘要，下载带标注的 PDF、独立 HTML 或 JSON，或通过「保存/载入审核会话 JSON」恢复核对进度（仅存文件名、SHA-256、页对、状态与备注，不含 PDF 原文或字节，载入时自动校验 SHA-256）。默认只导出变化页。**报告和剪贴板内容包含原文摘录，PDF 还包含页面图像，分享前请复核。**

### 隐私与边界

- 计算在浏览器中进行。应用不上传文档，不使用 CDN、遥测或持久化文档存储。生产环境 CSP 限制连接到同源。在线部署仍需从站点加载程序、字体和解码资源。完全断网使用时请本地托管整个构建目录。
- 扫描件只有像素对比，无 OCR。缺少文本层、错误的字形映射、隐藏文字和多栏阅读顺序都会影响文字结果。密码保护的 PDF 暂不支持。
- 自动对齐仅补偿 ±12 个渲染像素的整数平移。旋转、缩放、重排、重度倾斜或扫描噪声可能导致误报。需要检查位移本身时关闭自动对齐。
- 大页会降采样。高容差、低对比度或极细笔画可能漏检。大量页面或高分辨率图像会消耗内存，导出大文件时尤其明显。请保留原件，另行核验签名、附件和元数据。

## English

The demo changes three financial terms on page one while affecting about **0.03%** of its pixels. Use the overlay to find the location and the text panel to check the values. A small affected area can still mean a material change.

### Run offline

With Node.js 24 and npm, run the [local setup commands](#本地运行) above. Open the printed localhost URL in a recent browser. To use another computer without internet, copy the entire built `dist/` directory and serve it over loopback HTTP, for example with `python -m http.server 8080 --bind 127.0.0.1 --directory dist`. ES modules and the PDF.js worker need an HTTP origin.

**Privacy.** Files stay in memory. The application has no upload endpoint, analytics, external fonts or CDN dependencies. The production CSP restricts connections to the same origin. A hosted copy fetches application assets and may load PDF.js fonts, character maps and decoders on demand. For disconnected use, serve the build locally. **Exports contain excerpts and the redline PDF contains page images.** Check them before sharing.

### Review a pair

- Switch to **EN**. The in-memory demo changes a fee, payment period and interest rate, leaves page 2 alone, removes a confidentiality clause on a shifted page 3, and changes a footer. Reload it with **Try tampered contract demo**.
- Drop an original on A and a revision on B, or click each file selector. Use the arrows to reverse the comparison. Check the A/B page numbers in the inspector.
- In **Settings**, a shift of +2 starting at page 3 treats B3–B4 as inserted, pairing A3 with B5. Use −2 for two deletions. A single contiguous insertion or deletion is supported per run. Unpaired pages remain visible.
- **Overlay** fades common ink. Crimson indicates lost ink and teal indicates new ink. A dashed box marks a deletion and the text list uses minus/plus signs. For color substitutions, the darker side determines direction. Use **Mask only** to isolate changes, **Side by side** for shared zoom, **Curtain** to drag the boundary, or **Flicker** and Space to switch A/B manually.
- **High contrast** switches Overlay and Mask to orange for removals and blue for additions. Thumbnails and the annotated PDF retain red and teal.
- Mark each pair **Unreviewed**, **Verified** or **Flagged** in the inspector and add optional per-page reviewer notes. The thumbnail rail mirrors your choices. State lives in memory and resets on reload, file replacement, swap or a change to comparison settings.
- In **Settings**, enable **Auto-match inserted/deleted pages (text fingerprints)** to run global Needleman-Wunsch alignment across multiple separate insertions and deletions (bounded at 40,000 page-pair cells).
- Use **Export report → Save Session JSON / Load Session** to resume review progress later without storing PDF bytes or extracted text. Sessions record filenames, SHA-256 digests, alignment pairs, review statuses and notes, and warn immediately on hash mismatch.
- Choose **Export report → Copy Markdown Review Summary** for a table of page pairs, affected area, offsets, review status and edits. If clipboard access fails, copy the selected text manually. Check excerpts before sharing. The changed-only filter starts enabled. Status counts cover the exported pairs. HTML and JSON also include each pair’s status.
- Export a printable PDF with a paginated summary and flattened annotated images. The PDF summary can also show alignment offsets on otherwise identical pairs. PDF excerpts are shortened to 80 characters. Non-Latin excerpts use the browser’s available fonts.

### How it works and where it can fail

| Layer     | Method and limits                                                                                                                                                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rendering | PDF.js renders pairs at a common scale up to 2×, approximately 3.2 MP and 2,400 px on the long edge. Zoom enlarges this raster. Small or faint marks may disappear. Pages are processed sequentially and re-rendered for export. Large scans and reports can exhaust browser memory.                         |
| Alignment | Coarse 3×3 luminance blocks nominate translations. Sampled ink overlap refines them within ±12 rendered pixels. Offsets describe movement applied to B. Rotate, deskew and rescale separately. Repeated patterns, edge ink or noise may defeat registration. Disable alignment to inspect physical movement. |
| Pixels    | A channel difference above tolerance (0–60, default 18) counts once against the full shared canvas. Adjacent occupied tiles form regions. The first 400 boxes are drawn per page, with all changed pixels retained. A region can span several words.                                                         |
| Text      | PDF.js text runs feed a token LCS with grouped amounts, dates and individual CJK characters. Above four million matrix cells the unmatched span becomes one edit. Reading order, hidden text and broken character maps can mislead. Image-only pages use pixels without OCR.                                 |
| Scope     | “Same” refers to compared content at the current settings. This tool does not validate digital signatures, metadata, attachments or authenticity. Password-protected files are unsupported. Preserve the originals.                                                                                          |

### Development and deployment

```sh
npm run dev
npx tsc --noEmit
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Vitest includes real PDF.js rendering through a Node canvas, a 50-page fixture, and a pdf-lib export round trip. Playwright serves the production build at a nested path and checks the demo, requests, downloads, controls, file replacement and pairing.

For GitHub Pages, select **GitHub Actions** as the Pages source. The [workflow](.github/workflows/deploy-pages.yml) verifies pull requests and deploys successful main builds. Manual runs can skip Chromium. Vite uses a relative base and bundles the matching PDF.js worker and local resources. Keep third-party license files with the distributed assets.

MIT © Fcp888
