'use strict';
/*
 * DeerLab 浏览器交互回归的最小 CDP 驱动（零第三方依赖）
 * - Node 24 自带 WebSocket / fetch
 * - 本机需要 Edge 或 Chrome；可用环境变量 DEERLAB_EDGE 指定可执行文件
 * 用法见 tests/browser/ux-regression.js / tests/README.md
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };

function findEdge() {
  if (process.env.DEERLAB_EDGE && fs.existsSync(process.env.DEERLAB_EDGE)) return process.env.DEERLAB_EDGE;
  const cands = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ];
  for (const c of cands) if (fs.existsSync(c)) return c;
  const bin = ['msedge', 'google-chrome', 'chromium', 'chromium-browser'].find(b => {
    try { require('child_process').execFileSync(b, ['--version'], { stdio: 'ignore' }); return true; } catch (e) { return false; }
  });
  if (bin) return bin;
  throw new Error('未找到 Edge / Chrome；请设置环境变量 DEERLAB_EDGE 指向浏览器可执行文件');
}

function startServer(root, port) {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      try {
        let p = decodeURIComponent(req.url.split('?')[0]);
        if (p.endsWith('/')) p += 'index.html';
        const file = path.join(root, p);
        if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
        if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(file).pipe(res);
      } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    srv.on('error', reject);
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

function httpJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, r => {
      let s = '';
      r.on('data', d => s += d);
      r.on('end', () => { try { resolve(JSON.parse(s)); } catch (e) { reject(new Error(s)); } });
    }).on('error', reject);
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launchEdge(opts) {
  const edge = (opts && opts.edge) || findEdge();
  const port = (opts && opts.port) || 9347;
  const dir = (opts && opts.userDir) || path.join(require('os').tmpdir(), 'deerlab-ux-profile-' + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=' + port,
    '--user-data-dir=' + dir, '--window-size=' + ((opts && opts.width) || 1400) + ',' + ((opts && opts.height) || 900), '--hide-scrollbars', 'about:blank'];
  const proc = spawn(edge, args, { stdio: 'ignore' });
  let ver = null;
  for (let i = 0; i < 80; i++) {
    try { ver = await httpJson('http://127.0.0.1:' + port + '/json/version'); break; } catch (e) { await sleep(250); }
  }
  if (!ver) { try { proc.kill(); } catch (e) { } throw new Error('Edge CDP 不可达（端口 ' + port + '）'); }
  return { proc, port, dir, edge };
}

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); this.listeners = []; }
  async open() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = e => rej(new Error('WebSocket 连接失败')); });
    this.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id); this.pending.delete(m.id);
        if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result);
      } else if (m.method) { for (const l of this.listeners) l(m); }
    };
    return this;
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  on(fn) { this.listeners.push(fn); }
  async eval(expression, awaitPromise) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: awaitPromise !== false });
    if (r.exceptionDetails) throw new Error('页面脚本执行异常: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result.value;
  }
  async screenshot(file) {
    const r = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  }
  close() { try { this.ws.close(); } catch (e) { } }
}

async function newPage(port, url) {
  const info = await new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/json/new?' + encodeURIComponent(url || 'about:blank'), method: 'PUT' }, r => {
      let s = ''; r.on('data', d => s += d); r.on('end', () => { try { resolve(JSON.parse(s)); } catch (e) { reject(new Error(s)); } });
    });
    req.on('error', reject); req.end();
  });
  const cdp = new CDP(info.webSocketDebuggerUrl);
  await cdp.open();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  /* 原生 confirm/alert 必须由 CDP 处理，否则 Runtime.evaluate 会一直等对话框关闭 */
  cdp.dialogs = [];
  cdp.dialogMode = 'accept';
  cdp.on(m => {
    if (m.method === 'Page.javascriptDialogOpening') {
      cdp.dialogs.push(m.params.message);
      cdp.send('Page.handleJavaScriptDialog', { accept: cdp.dialogMode !== 'dismiss' }).catch(() => { });
    }
  });
  return cdp;
}

async function waitLoad(cdp, timeout) {
  const end = Date.now() + (timeout || 15000);
  while (Date.now() < end) {
    try { if (await cdp.eval('document.readyState === "complete" && typeof enterApp === "function"')) return true; } catch (e) { }
    await sleep(150);
  }
  return false;
}

module.exports = { startServer, launchEdge, newPage, CDP, sleep, waitLoad };
