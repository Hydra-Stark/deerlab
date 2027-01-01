# DeerLab 测试套件

## 一、单元测试（Node，无需浏览器，秒级）

```powershell
node tests/run-tests.js
```

- 环境：`tests/lib/harness.js` 在 Node 中用 Proxy 桩件替代 DOM，直接加载 `DeerLab/deerlab.html` 的内联脚本，暴露解释器内部对象。**每次运行都重新抽取脚本，始终测试最新代码**。
- 覆盖（43 项断言）：
  - 语法加载（等价 `node --check`）
  - 内容回归：`范例.html` 全部 14 个范例 + 上手预备代码可解析
  - 防回归：M2（裸 =）、M5（多重赋值）、M6（比较语义）、M7（非法数字）、M9（幂优先）、M13（概率分支）、M15（翻译器标识符）、M16（直方/柱状）、M3/M4（解析警告）
  - 运行时：S1（halt 中断长循环）、S2a/S2b（等待真实计时）、循环求和、函数嵌套
  - v3.6.1 交互回归：草稿落盘（`saveDraft/flushDraft`）、覆盖前确认（`confirmReplaceDraft`）、旧草稿备份（`draftBackupSave`）、《使用指南》41 张表均有 `.tbl-scroll` 包裹
  - v3.6.1 局部字号：11–26px 范围/默认 13、偏好落盘与读回、步进与上限
- 退出码 0 = 全部通过。

## 二、浏览器回归（Edge/Chrome 无头，覆盖 UI 与渲染）

```powershell
# 1) 启动本地服务器（仓库根目录）
python -m http.server 8123 --bind 127.0.0.1

# 2) 生成用例并逐一无头运行（约 3 分钟，产生 _audit/dumps-browser/）
pwsh -File tests/browser/run.ps1

# 3) 核对转储结果
node tests/browser/verify.js
```

- 用例：全部范例 + 冒烟（数据/图像）+ T1-T15 定向验证（`tests/browser/build-cases.js` 生成）。
- 依赖：Edge 或 Chrome（脚本自动探测常见安装路径）。
- 注意：在某些受限终端（如沙箱环境）中，浏览器无头进程可能需要额外授权才能运行；在普通终端（PowerShell/CMD）中直接运行即可，无此限制。

## 三、交互体验回归（v3.6.1 起，CDP，无需启动服务器）

```powershell
node tests/browser/ux-regression.js
```

- 脚本自行启动本地静态服务器与无头 Edge/Chrome（`tests/browser/lib/cdp.js`，零第三方依赖），运行后自动清理；截图写入 `_audit/ux-shots/`（gitignore）。
- 覆盖 51 项断言：编辑后立即返回首页→刷新仍能恢复草稿；带 `#code=` 进入后编辑→刷新不回退、hash 被消费；覆盖前的确认对话框取消/确认两路与「恢复草稿」备份；编辑区局部字号（`A−/A＋`、`Ctrl/⌘ + =/−/0`、`Ctrl+Shift+=` 即 Ctrl+「+」、刷新记忆、行高/辅助线/当前行/行号栏宽度同步）；768–1400px 数据模式工具栏与面板标题不裁切；canvas/console/toast/图标按钮 aria 语义与字号对比度；《使用指南》在 390–1400px 下不撑宽整页。
- 可选环境变量：`DEERLAB_EDGE`（浏览器 exe 路径）、`DEERLAB_UX_PORT`（默认 8137）、`DEERLAB_UX_DEBUG_PORT`（默认 9347）。
