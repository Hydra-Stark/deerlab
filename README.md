# DeerLab · 用代码理解生命

面向零基础读者的中文编程 + 生命科学模拟实验环境。用户用中文 DSL（`设 x = 1`、`重复 10 次:`、`DNA(500,300,640)`）编写程序，由浏览器内的自研解释器执行，实时绘制分子场景与数据曲线。

**DeerLab v3.6** · 纯静态网站，无外部依赖、无需联网、无 `eval`，双击即可运行。

## 快速开始

- 双击 `DeerLab/deerlab.html`（或发布到任意静态托管平台）
- 从首页进入「图像实验室」或「数据实验室」
- 新手建议：首页 →「范例与上手」→ 5 分钟实验 → 查阅《使用指南》

## 目录结构

```
DeerLab/          站点根（发布内容）
  deerlab.html    主应用：编辑器 + 解释器 + 双实验室 + 图表/统计/导入导出
  范例.html       范例与上手页（5 分钟实验 + 14 个模型范例）
  使用指南.html    15 章用户手册
  template.html   构建源模板（含 __STYLE__/__SCRIPT__ 占位符，不发布）
tests/            测试套件（见 tests/README.md）
  run-tests.js    Node 单元测试（26 项断言，秒级）
  lib/harness.js  DOM 桩件加载器
  browser/        Edge/Chrome 无头浏览器回归
docs/             文档
  DeerLab发布方案.md   分析报告 + 21 项 BUG 修复记录 + 分阶段发布方案
_audit/          测试产物（gitignore 排除）
archive/         项目历史记录归档（对话/修改记录，不入库不发布）
```

## 测试

```powershell
node tests/run-tests.js          # 单元测试（退出码 0 = 通过）
# 浏览器回归见 tests/README.md
```

## 发布

按 [docs/DeerLab发布方案.md](docs/DeerLab发布方案.md) 的阶段 0-5 执行；最小路径：修完断链后把 `DeerLab/` 文件夹拖到 Vercel/Netlify 即可上线。

## 版本历史

- v3.6（2026-12-27）：21 项 BUG 修复（停止/等待语义、静默错误治理、翻译器冲突、非法数字报错等）+ 首页排版调整 + 测试套件固化 + 发布前整理（favicon、meta/OG、404）。详见 docs/DeerLab发布方案.md 的「修复记录」。
