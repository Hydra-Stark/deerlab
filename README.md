# DeerLab · 用代码理解生命

面向零基础读者的中文编程 + 生命科学模拟实验环境。用户用中文 DSL（`设 x = 1`、`重复 10 次:`、`DNA(500,300,640)`）编写程序，由浏览器内的自研解释器执行，实时绘制分子场景与数据曲线。

**DeerLab v3.6.1** · 纯静态网站，无外部依赖、无需联网、无 `eval`，双击即可运行。

🌐 **在线体验**：<https://hydra-stark.github.io/deerlab/> · 仓库：<https://github.com/Hydra-Stark/deerlab> · [![Deploy](https://github.com/Hydra-Stark/deerlab/actions/workflows/pages.yml/badge.svg)](https://github.com/Hydra-Stark/deerlab/actions)

## 快速开始

- 在线打开：<https://hydra-stark.github.io/deerlab/>
- 或双击 `DeerLab/deerlab.html`（可离线使用）
- 从首页进入「图像实验室」或「数据实验室」
- 新手建议：首页 →「范例与上手」→ 5 分钟实验 → 查阅《使用指南》
- 代码字太小：点编辑栏里的 `A− / 13px / A＋`（或 `Ctrl/⌘ + =`、`Ctrl/⌘ + −`、`Ctrl/⌘ + 0`），**只调整代码编辑区的字号**，画布、图表与输出不受影响，刷新后仍会记住。

## 目录结构

```
DeerLab/          站点根（发布内容）
  deerlab.html    主应用：编辑器 + 解释器 + 双实验室 + 图表/统计/导入导出
  范例.html       范例与上手页（5 分钟实验 + 14 个模型范例）
  使用指南.html    15 章用户手册
tests/            测试套件（见 tests/README.md）
  run-tests.js    Node 单元测试（43 项断言，秒级）
  lib/harness.js  DOM 桩件加载器
  browser/        Edge/Chrome 无头浏览器回归（含布局/草稿/字号 UX 回归）
docs/             文档
  DeerLab发布方案.md   分析报告 + 21 项 BUG 修复记录 + 分阶段发布方案
_audit/          测试产物（gitignore 排除）
archive/         项目历史归档（对话/修改记录、已淘汰的 template.html，不入库不发布）
```

> 说明：历史上的 `template.html` 只有 `/*__STYLE__*/`、`/*__SCRIPT__*/` 两个占位符，没有对应的样式/脚本源与构建脚本，且已与发布版脱节（缺 favicon/meta 等）。2026-12-30 已移入 `archive/`；**`DeerLab/deerlab.html` 是唯一需要维护的主应用源文件**，不要用旧模板重建。

## 测试

```powershell
node tests/run-tests.js          # 单元测试（退出码 0 = 通过）
# 浏览器回归见 tests/README.md
```

## 部署

站点通过 **GitHub Pages** 自动部署：推送到 `main` 分支后，GitHub Actions 先运行单元测试（`node tests/run-tests.js`），通过后部署到 <https://hydra-stark.github.io/deerlab/>。本地预览直接双击 `DeerLab/deerlab.html` 即可。详细步骤见 [docs/DeerLab发布方案.md](docs/DeerLab发布方案.md)。

```powershell
# 日常更新流程
node tests/run-tests.js
git add -A
git commit -m "改动说明"
git push origin main      # 自动触发测试 + 部署
```

## 许可

- **程序代码**（`DeerLab/` 中的 HTML/CSS/JavaScript 代码、`tests/`、`setup-git.ps1` 等）：[MIT License](LICENSE)
- **文档与教学内容**（`README.md`、`docs/`、《使用指南》、《范例与上手》的文字说明等）：[CC BY 4.0](LICENSE-CONTENT.md)

## 版本历史

- v3.6（2026-12-27）：21 项 BUG 修复（停止/等待语义、静默错误治理、翻译器冲突、非法数字报错等）+ 首页排版调整 + 测试套件固化 + 发布前整理（favicon、meta/OG、404）。详见 docs/DeerLab发布方案.md 的「修复记录」。
- 2026-12-30：上线 GitHub Pages（Hydra-Stark/deerlab）；新增 MIT / CC BY 4.0 许可、CI 测试门禁。
- v3.6.1（2026-12-30）：体验与缺陷修复——草稿落盘（返回首页/刷新不再丢最近修改，删监控变量也标脏）、范例 hash 用后即清（刷新不再回退覆盖）、载入范例/导入文件前确认并备份旧草稿（编辑栏「恢复草稿」）、1021–1250px 顶栏/面板标题自动换行不再裁切按钮、《使用指南》41 张表全部可横滚不再撑宽页面、可访问性（更深文字对比度、语义/aria、焦点样式）；新增**仅代码编辑区**的局部字号缩放（`A− / A＋`、`Ctrl/⌘ + =/−/0`）；移除脱节的 `template.html`。
