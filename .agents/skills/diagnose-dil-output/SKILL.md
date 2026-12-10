---
name: diagnose-dil-output
description: 定位 ChatGPT DIL Local 的导出和渲染问题。用户报告 Markdown、图标、公式、布局、交互或插件导出的图表异常，或询问缺陷属于哪一端时使用。
---

# 定位 DIL 导出与渲染问题

分析问题时先定位异常最早出现的环节。用截图定位同一个图块，对照原始 ChatGPT 内容、导出 Markdown、可用的 `chatgpt-dil-source.json` 和 Obsidian 的实际渲染。若指定样本里找不到对应图块，用标题或邻近文字定位实际笔记。证据不足时说明还缺哪份材料，避免先按截图推断根因。

- **ChatGPT 导出**。如果原始内容中有目标数据，导出的 Markdown 却丢失或改坏了标签、属性、文本或附件，检查 `userscripts/chatgpt-obsidian-exporter.user.js`。ZIP 里的 DIL 源 JSON 可用于确认导出前的输入。
- **Obsidian 渲染链路**。如果 Markdown 已保留必要数据，比较它与生成的 `· DIL.md`，再验证编译结果和页面。导入转换看 `src/convert.js`，DIL 编译看 `vendor/compiler/`，组件显示看 `vendor/renderer/` 和 `src/frame-entry.js`。例如，`<icon name="brain"/>` 完整保留但显示为圆点时，检查 `vendor/renderer/icons.js` 的名称映射。
- **插件图表导出**。如果 Obsidian 阅读视图正常，只有导出的 HTML、PNG、JPEG 或 SVG 异常，复现对应格式并检查 `src/export.js`。SVG 快照还要检查 `src/svg-export.js`。

修改最早出现差异的环节，并用同一份输入在受影响的入口验证。回报时交代定责依据、修复范围，以及已有笔记是否需要重新导出或转换。
