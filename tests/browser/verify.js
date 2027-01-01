'use strict';
/*
 * 核对浏览器回归转储（tests/browser/run.ps1 的输出）。
 * 用法：node tests/browser/verify.js   （退出码 0 = 全部通过）
 * 依据 _audit/run.txt 清单：1 = 应运行完成；0 = 仅验证载入。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DUMP_DIR = path.join(ROOT, '_audit', 'dumps-browser');
const names = fs.readFileSync(path.join(ROOT, '_audit', 'names.txt'), 'utf8').trim().split('\n');
const runs = fs.readFileSync(path.join(ROOT, '_audit', 'run.txt'), 'utf8').trim().split('\n').map(s => s.trim() === '1');

function consoleText(d) {
  /* v3.6.1 给 #console 加了 role / aria-* 属性，开标签不再恰好以 ">" 结尾，这里用正则定位 */
  const m = d.match(/<div class="console" id="console"[^>]*>/);
  if (!m) return '(无控制台)';
  const s = m.index;
  const e = d.indexOf('</section>', s);
  const seg = d.slice(s, e > s ? e : s + 6000);
  return seg.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ')
    .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (detail ? '  → ' + detail : '')); }
}

const files = fs.readdirSync(DUMP_DIR).filter(f => /^\d+\.html$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
for (const f of files) {
  const idx = parseInt(f) - 1;
  const d = fs.readFileSync(path.join(DUMP_DIR, f), 'utf8');
  const ct = consoleText(d);
  const name = names[idx] || ('#' + f);
  const shouldRun = runs[idx];
  const loaded = d.includes('DeerLab') && !ct.includes('运行出错') && !ct.includes('未在异步路径中展开');
  const finished = ct.includes('运行结束') && !ct.includes('程序已中断');

  if (!shouldRun) { check(name + '（仅载入）', loaded, ct.slice(0, 80)); continue; }

  switch (name) {
    case 'T1-顶层等待计时': {
      const m = ct.match(/用时 ([\d.]+)s/); const t = m ? parseFloat(m[1]) : -1;
      check(name, m && t > 1.2 && t < 2.3, 't=' + t); break;
    }
    case 'T2-函数内等待与返回': {
      const m = ct.match(/用时 ([\d.]+)s/); const t = m ? parseFloat(m[1]) : -1;
      check(name, m && t > 0.9 && t < 2.1 && ct.includes('42'), 't=' + t); break;
    }
    case 'T3-函数大循环': check(name, finished && ct.includes('12497500'), ct.slice(0, 60)); break;
    case 'T4-多重赋值同值': check(name, finished && /(^| )1( |$)/.test(ct.split('运行结束')[0]), ct.slice(0, 40)); break;
    case 'T5-裸等号报错': check(name, ct.includes('条件里出现了单独的') && ct.includes('程序未运行'), ct.slice(0, 80)); break;
    case 'T6-负号优先级': check(name, finished && ct.includes('-4'), ct.slice(0, 40)); break;
    case 'T7-字符串冒号保留': check(name, finished && ct.includes('https:'), ct.slice(0, 40)); break;
    case 'T8-否则挂接警告': check(name, finished && ct.includes('「否则」必须紧跟在') && ct.includes('中间'), ct.slice(0, 90)); break;
    case 'T9-多余缩进': check(name, ct.includes('缩进不一致') && ct.includes('程序未运行'), ct.slice(0, 90)); break;
    case 'T10-单行块语句': check(name, finished && ct.includes('冒号要写在行尾') && ct.includes('是块语句'), ct.slice(0, 90)); break;
    case 'T11-字符串比较': check(name, finished && (ct.startsWith('1 1 ') || ct.includes(' 1 1 ')), ct.slice(0, 30)); break;
    case 'T12-条件中的函数': check(name, finished && ct.includes('yes'), ct.slice(0, 40)); break;
    case 'T13-直方图': {
      const legendOk = /直方图[\s\S]*?500 个数据[\s\S]*?20/.test(d) && /class="lg-item"/.test(d);
      check(name, finished && legendOk, ct.slice(0, 60)); break;
    }
    case 'T14-柱状图': {
      const legendOk = /柱状图[\s\S]*?3 项/.test(d) && /class="lg-item"/.test(d);
      check(name, finished && legendOk, ct.slice(0, 60)); break;
    }
    case 'T15-非法数字': check(name, ct.includes('数字格式不对') && ct.includes('程序未运行'), ct.slice(0, 70)); break;
    default:
      check(name, loaded && finished, ct.slice(0, 70));
  }
}

console.log('\nPASS ' + pass + '  /  FAIL ' + fail);
process.exit(fail ? 1 : 0);
