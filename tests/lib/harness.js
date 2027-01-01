'use strict';
/*
 * DeerLab 测试桩件环境
 * 在 Node 中加载 deerlab.html 的 <script>，用 Proxy 桩件替代 DOM，
 * 暴露解释器、解析器、翻译器等内部对象供单元测试使用。
 * 特点：每次加载都重新从 deerlab.html 抽取脚本，始终测试最新代码。
 */
const fs = require('fs');
const path = require('path');

const SITE_DIR = path.join(__dirname, '..', '..', 'DeerLab');

/* 从 HTML 中抽取内联脚本 */
function extractScript(html) {
  const blocks = [];
  const re = /<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) blocks.push(m[1]);
  return blocks.join('\n;\n');
}

/* 构造 DOM 桩件并加载应用，返回内部 API */
function loadApp() {
  const html = fs.readFileSync(path.join(SITE_DIR, 'deerlab.html'), 'utf8');
  const src = extractScript(html);
  if (!src.trim()) throw new Error('deerlab.html 中未找到内联脚本');

  function mkEl() {
    return new Proxy({
      classList: { add() { }, remove() { }, toggle() { }, contains() { return false; } },
      style: {}, dataset: {}, children: [],
      addEventListener() { }, appendChild() { }, removeChild() { }, insertBefore() { },
      focus() { }, select() { }, click() { },
      getContext() { return ctxStub; },
      getBoundingClientRect() { return { x: 0, y: 0, width: 300, height: 200, left: 0, top: 0 }; },
      setAttribute() { }, removeAttribute() { },
      querySelectorAll() { return []; }, querySelector() { return null; },
      textContent: '', value: '', innerHTML: '',
      width: 300, height: 200, clientWidth: 300, clientHeight: 200
    }, {
      get(t, k) { if (k in t) return t[k]; return () => undefined; },
      set(t, k, v) { t[k] = v; return true; }
    });
  }
  const ctxStub = new Proxy({ canvas: mkEl() }, {
    get(t, k) { if (k in t) return t[k]; return () => undefined; },
    set(t, k, v) { t[k] = v; return true; }
  });
  const doc = new Proxy({ body: mkEl(), documentElement: mkEl() }, {
    get(t, k) {
      if (k === 'getElementById') return () => mkEl();
      if (k === 'querySelector') return () => null;
      if (k === 'querySelectorAll') return () => [];
      if (k === 'createElement' || k === 'createElementNS') return () => mkEl();
      if (k === 'createTextNode') return () => ({});
      if (k === 'addEventListener') return () => { };
      return t[k];
    }
  });

  const store = {};
  const g = {
    window: { addEventListener() { }, devicePixelRatio: 1, innerWidth: 1400, innerHeight: 900, location: { hash: '' } },
    document: doc,
    navigator: { clipboard: {}, userAgent: 'node-deerlab-harness' },
    performance: { now: () => Date.now() },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    location: { hash: '' },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => { },
    ResizeObserver: class { observe() { } unobserve() { } disconnect() { } },
    MutationObserver: class { observe() { } disconnect() { } },
    IntersectionObserver: class { observe() { } disconnect() { } },
    Image: class { }, FileReader: class { }, Blob: class { },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL: () => { } },
    TextEncoder, TextDecoder,
    matchMedia: () => ({ matches: false, addEventListener() { } }),
    getComputedStyle: () => ({}),
    /* 注意：setTimeout 用真实定时器（等待()/停止测试依赖真实时间），
       setInterval 置空以免应用顶层定时器拖住 Node 进程 */
    setTimeout, clearTimeout,
    setInterval: () => 0, clearInterval: () => { },
    btoa: s => Buffer.from(String(s), 'binary').toString('base64'),
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    queueMicrotask,
    structuredClone: o => JSON.parse(JSON.stringify(o)),
    confirm: () => false, alert: () => { }
  };
  for (const k of Object.keys(g)) {
    /* Node 24 的 navigator 等内置全局可能是只读访问器，赋值失败时用 defineProperty 覆盖 */
    try { globalThis[k] = g[k]; }
    catch (e) {
      try { Object.defineProperty(globalThis, k, { value: g[k], configurable: true, writable: true }); }
      catch (e2) { /* 保持内置实现 */ }
    }
  }

  const api = new Function(src + '\n;return { parseProgram, translateCode, lex, Interp, RT, checkProbability, checkNonNegInt, BUILTINS, FUNC_ARITY, MODEL_DOCS, AUTO_ITEMS, HINTS, chart, gfx, state, CODE_IMAGE, CODE_DATA, get PARSE_WARNS() { return PARSE_WARNS; },\n' +
    '  TA, DRAFT_KEY, DRAFT_BACKUP_KEY, ED_FONT_KEY, ED_FONT_DEF, ED_FONT_MIN, ED_FONT_MAX,\n' +
    '  saveDraft, readDrafts, loadDraft, flushDraft, readDraftBackup, draftBackupSave, confirmReplaceDraft, updateBackupButton, restoreDraftBackup,\n' +
    '  edFontNorm, edFontApply, edFontRead, edFontStep, edMetrics, get edFontGet() { return edFontPx; },\n' +
    '  get DRAFT_KEY_VALUE() { return DRAFT_KEY; }, get ED_FONT_KEY_VALUE() { return ED_FONT_KEY; } };')();
  api._src = src;
  return api;
}

/* 便捷运行器：执行一段 DSL 代码，返回 { res, prints } */
async function runDsl(api, code, monitors) {
  const prints = [];
  const interp = new api.Interp(code, {
    monitors: monitors || [],
    onPrint: l => prints.push(l),
    onSample: () => { }
  });
  const res = await interp.run();
  return { res, prints };
}

module.exports = { SITE_DIR, extractScript, loadApp, runDsl };
