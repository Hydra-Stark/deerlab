'use strict';
/*
 * 生成浏览器回归用例：{name, url} 列表（urls.txt / names.txt 纯 ASCII 行文件）
 * 用例 = 范例页全部范例 + 上手预备 + 冒烟 + 定向修复验证（T 系列）。
 */
const fs = require('fs');
const path = require('path');

const SITE_DIR = path.join(__dirname, '..', '..', 'DeerLab');
const BASE = process.env.DEERLAB_BASE || 'http://127.0.0.1:8123/DeerLab/deerlab.html';

function encodePayload(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const cases = [];
const add = (name, code, mode, vars, run) => {
  cases.push({ name, run: !!run, url: BASE + '#code=' + encodePayload({ code, mode, run, vars: vars || [], title: name }) });
};

/* 范例页全部内容 */
const exHtml = fs.readFileSync(path.join(SITE_DIR, '范例.html'), 'utf8');
const dataLine = exHtml.split('\n').find(l => l.startsWith('const DATA = '));
const data = JSON.parse(dataLine.slice('const DATA = '.length).replace(/;$/, ''));
for (const it of [...(data.examples || []), data.prep].filter(Boolean)) {
  /* 含未注释 输入() 的范例只验证载入，不自动运行 */
  const codeNoComment = it.code.split('\n').filter(l => { const t = l.trim(); return t && !t.startsWith('#') && !t.startsWith('//'); }).join('\n');
  const hasInput = /输入|粘贴表格|input\(/.test(codeNoComment);
  add(it.name, it.code, it.mode, it.vars || [], !hasInput);
}

/* 冒烟：数据 / 图像 */
add('冒烟-数据', [
  '设 小种群大小 = 10', '设 大种群大小 = 100', '设 初始频率 = 0.5',
  '设 小种群频率 = 初始频率', '设 大种群频率 = 初始频率',
  '重复 30 次:',
  '    设 世代 = 次数 + 1',
  '    设 小种群频率 = 二项(2 * 小种群大小, 小种群频率) / (2 * 小种群大小)',
  '    设 大种群频率 = 二项(2 * 大种群大小, 大种群频率) / (2 * 大种群大小)',
  '    采样("世代", 世代, "小种群频率", 小种群频率, "大种群频率", 大种群频率)',
  '输出 "数据模式运行完成"'
].join('\n'), 'data', [['世代', 0], ['小种群频率', 0.5], ['大种群频率', 0.5]], true);

add('冒烟-图像', [
  'DNA(500, 300, 640)', '设 轴y = 300', '设 起点x = 204', '设 每bp = 5',
  '设 p = 0.35', '设 位置 = 0',
  '设 酶 = Pro(起点x, 轴y, 40, 28, "RNAP", "紫")',
  '重复 5 次:',
  '    设 时间 = 次数 + 1',
  '    设 位置 = 位置 + 几何(p)',
  '    移动(酶, 限幅(起点x + 位置 * 每bp, 200, 800), 轴y)',
  '    采样("时间", 时间, "实际位置", 位置)',
  '    等待(60)',
  '输出 "图像模式运行完成"'
].join('\n'), 'image', [['时间', 0], ['实际位置', 0]], true);

/* 定向验证（T 系列，与 tests/run-tests.js 的防回归对应） */
add('T1-顶层等待计时', '输出 "开始"\n等待(1500)\n输出 "结束"', 'data', [['时间', 0]], true);
add('T2-函数内等待与返回', '定义 走():\n    输出 "a"\n    等待(1200)\n    输出 "b"\n    返回 42\n设 r = 走()\n输出 r', 'data', [['r', 0]], true);
add('T3-函数大循环', '定义 f():\n    设 s = 0\n    重复 5000 次:\n        设 s = s + 次数\n    返回 s\n输出 f()', 'data', [['s', 0]], true);
add('T4-多重赋值同值', '设 a, b = 随机()\n输出 a == b', 'data', [['a', 0], ['b', 0]], true);
add('T5-裸等号报错', '设 x = 5\n如果 x = 5:\n    输出 "yes"', 'data', [['x', 5]], true);
add('T6-负号优先级', '设 a = -2^2\n输出 a', 'data', [['a', 0]], true);
add('T7-字符串冒号保留', '设 s = "https:"\n输出 s', 'data', [['s', '']], true);
add('T8-否则挂接警告', '如果 真:\n    输出 "a"\n输出 "中间"\n否则:\n    输出 "b"', 'data', [], true);
add('T9-多余缩进', '如果 真:\n    输出 "a"\n        输出 "b"\n输出 "c"', 'data', [], true);
add('T10-单行块语句', '如果 真: 输出 1', 'data', [], true);
add('T11-字符串比较', '设 s = "结合"\n输出 s == "结合"\n输出 1 == "1"', 'data', [['s', '']], true);
add('T12-条件中的函数', '定义 f():\n    返回 1\n如果 f():\n    输出 "yes"', 'data', [], true);
add('T13-直方图', '设 数据 = 列表()\n重复 500 次:\n    设 数据 = 添加(数据, 正态(0, 1))\n直方(数据, 20, "样本值")', 'data', [], true);
add('T14-柱状图', '柱状图(列表("A", "B", "C"), 列表(3, 7, 5), "频率")', 'data', [], true);
add('T15-非法数字', '设 x = 1.2.3\n输出 x', 'data', [['x', 0]], true);

module.exports = { cases };
if (require.main === module) {
  const outDir = path.join(__dirname, '..', '..', '_audit');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'urls.txt'), cases.map(c => c.url).join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'names.txt'), cases.map(c => c.name).join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'run.txt'), cases.map(c => c.run ? '1' : '0').join('\n') + '\n');
  console.log('cases=' + cases.length);
}
