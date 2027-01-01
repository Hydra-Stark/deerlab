'use strict';
/*
 * DeerLab 单元测试套件（Node 运行，无需浏览器）
 * 覆盖：解析回归、已修复 BUG 的防回归、解释器端到端、翻译器、图表状态。
 * 用法：node tests/run-tests.js   （退出码 0 = 全部通过）
 */
const fs = require('fs');
const path = require('path');
const { loadApp, runDsl, SITE_DIR } = require('./lib/harness');

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (detail ? '  → ' + detail : '')); }
}
function section(title) { console.log('\n== ' + title + ' =='); }

async function main() {
  const api = loadApp();
  const { parseProgram, translateCode, Interp, checkProbability, chart } = api;
  /* PARSE_WARNS 每次 parseProgram 都会重新生成，必须通过 api 实时读取 */

  section('语法与加载');
  check('应用脚本可加载（new Function 语法检查通过）', typeof parseProgram === 'function');

  const exHtml = fs.readFileSync(path.join(SITE_DIR, '范例.html'), 'utf8');
  const dataLine = exHtml.split('\n').find(l => l.startsWith('const DATA = '));
  const data = JSON.parse(dataLine.slice('const DATA = '.length).replace(/;$/, ''));
  const allExamples = [...(data.examples || []), data.prep].filter(Boolean);

  section('内容回归：全部范例与上手预备可解析');
  let parsedOk = true;
  for (const it of allExamples) {
    try { parseProgram(it.code); }
    catch (e) { parsedOk = false; console.log('    解析失败: ' + it.name + ' → ' + String(e.message).slice(0, 80)); }
  }
  check(`全部 ${allExamples.length} 个范例代码通过词法/语法解析`, parsedOk);

  section('M7：非法数字报错（防回归）');
  let threw = null;
  try { parseProgram('设 x = 1.2.3'); } catch (e) { threw = e; }
  check('「1.2.3」抛错且提示「数字格式不对」', threw && /数字格式不对/.test(String(threw.message || threw)), threw && String(threw.message).slice(0, 60));
  check('报错带行号（第 1 行）', threw && /第 1 行/.test(String(threw.message || threw)));
  let okNum = true;
  try { parseProgram('设 a = 1.2\n设 b = .5\n设 c = 3.\n设 d = -2.5e2'); } catch (e) { okNum = false; }
  check('合法数字写法不受影响（1.2 / .5 / 3. / 科学计数）', okNum);

  section('M2：条件中的裸 =（防回归）');
  threw = null;
  try { parseProgram('如果 x = 5:\n    输出 "yes"'); } catch (e) { threw = e; }
  check('「如果 x = 5:」抛错并提示 ==', threw && /单独的 =/.test(String(threw.message || threw)));
  let okEq = true;
  try { parseProgram('如果 x == 5:\n    输出 "yes"\n如果 x != 5:\n    输出 "no"\n如果 x >= 3:\n    输出 "big"'); } catch (e) { okEq = false; }
  check('== / != / >= 正常写法不误报', okEq);

  section('解释器端到端');
  let r = await runDsl(api, '设 s = 0\n重复 5 次:\n    设 s = s + 次数\n输出 s', [['s', 0]]);
  check('循环变量 次数 求和 = 10', r.res === 'done' && r.prints.includes('10'), r.prints.join(' | '));

  r = await runDsl(api, '定义 f():\n    设 t = 0\n    重复 4 次:\n        设 t = t + 次数\n    返回 t\n输出 f()', []);
  check('函数内嵌套循环返回值 = 6', r.res === 'done' && r.prints.includes('6'), r.prints.join(' | '));

  section('M5：多重赋值只求值一次（防回归）');
  r = await runDsl(api, '设 a, b = 随机()\n输出 a == b', [['a', 0], ['b', 0]]);
  check('设 a, b = 随机() → a == b 输出 1', r.res === 'done' && r.prints.includes('1'), r.prints.join(' | '));

  section('M6：比较语义（防回归）');
  r = await runDsl(api, '设 s = "结合"\n输出 s == "结合"\n输出 s != "游离"\n输出 1 == "1"', [['s', '']]);
  check('文字状态值按字符串比较 + 数字字符串按数值', r.res === 'done' && r.prints.join(' ').includes('1 1 1'), r.prints.join(' | '));

  section('M9：幂优先于负号（防回归）');
  r = await runDsl(api, '设 a = -2^2\n输出 a', [['a', 0]]);
  check('-2^2 = -4', r.res === 'done' && r.prints.includes('-4'), r.prints.join(' | '));

  section('S2a：顶层 等待() 真实生效（计时）');
  const t0 = Date.now();
  r = await runDsl(api, '输出 "开始"\n等待(300)\n输出 "结束"', []);
  const dt = Date.now() - t0;
  check('等待(300) 实际耗时 ≥ 280ms 且程序完成', r.res === 'done' && dt >= 280 && r.prints.includes('结束'), '实际 ' + dt + 'ms');

  section('S2b：函数内 等待() 与返回值（防回归）');
  const t1 = Date.now();
  r = await runDsl(api, '定义 走():\n    输出 "a"\n    等待(250)\n    输出 "b"\n    返回 42\n设 x = 走()\n输出 x', [['x', 0]]);
  const dt1 = Date.now() - t1;
  check('函数内等待 ≥ 230ms 且返回 42', r.res === 'done' && dt1 >= 230 && r.prints.includes('42'), '实际 ' + dt1 + 'ms，输出 ' + r.prints.join(' | '));

  section('S1：停止按钮可中断长循环');
  const long = new Interp('重复 300000 次:\n    设 x = 次数\n输出 "不会执行到这里"', {
    monitors: [], onPrint: () => { }, onSample: () => { }
  });
  const p = long.run();
  setTimeout(() => long.halt(), 50);
  const resStop = await p;
  check('halt() 后返回 stopped（不再卡死）', resStop === 'stopped', 'res=' + resStop);

  section('T3：函数大循环正确性（防回归）');
  r = await runDsl(api, '定义 f():\n    设 s = 0\n    重复 5000 次:\n        设 s = s + 次数\n    返回 s\n输出 f()', []);
  check('0..4999 求和 = 12497500', r.res === 'done' && r.prints.includes('12497500'), r.prints.join(' | '));

  section('M15：翻译器标识符不冲突（防回归）');
  const py = translateCode('设 _上限 = 100\n设 次数 = 5\n重复 次数 次:\n    设 世代 = 次数 + 1\n输出 世代', 'py');
  check('Python：循环变量用 _i 且次数在 range 前求值', /for _i in range\(int\(次数\)\)/.test(py.code) && py.code.includes('世代 = _i + 1'), py.code.split('\n').slice(-3).join(' | '));
  const js = translateCode('设 _上限 = 100\n设 次数 = 5\n重复 次数 次:\n    设 世代 = 次数 + 1\n输出 世代', 'js');
  check('JS：上界改名避开用户 _上限，次数先求值无 TDZ', /let _上限_ = \(次数\);/.test(js.code) && /for \(let 次数 = 0; 次数 < _上限_; 次数\+\+\)/.test(js.code), js.code.split('\n').slice(-5).join(' | '));
  const js2 = translateCode('设 n = 10\n重复 n 次:\n    设 世代 = 次数 + 1', 'js');
  check('JS：无冲突时保持 _上限 原名', /let _上限 = \(n\);/.test(js2.code));

  section('M13：概率 p=1 分支可用（防回归）');
  let c13 = null;
  try { checkProbability('几何', 1, { allowZero: false, allowOne: false }); } catch (e) { c13 = e; }
  check('allowOne:false 拦截 p=1', c13 && /概率不能为 1/.test(String(c13.message || c13)));
  let c13b = true;
  try { checkProbability('几何', 1, { allowZero: false, allowOne: true }); } catch (e) { c13b = false; }
  check('allowOne:true 放行 p=1（几何默认）', c13b);

  section('M16：直方图 / 柱状图状态正确（防回归）');
  r = await runDsl(api, '设 数据 = 列表()\n重复 500 次:\n    设 数据 = 添加(数据, 正态(0, 1))\n直方(数据, 20, "样本值")', []);
  const histOk = r.res === 'done' && chart.hist && chart.hist.bins === 20 && chart.hist.counts && chart.hist.counts.length === 20 && chart.hist.counts.reduce((a, b) => a + b, 0) === 500;
  check('直方：20 箱、总计数 500', histOk, 'bins=' + (chart.hist && chart.hist.bins));
  r = await runDsl(api, '柱状图(列表("A", "B", "C"), 列表(3, 7, 5), "频率")', []);
  const barsOk = r.res === 'done' && chart.bars && chart.bars.labels && chart.bars.labels.length === 3 && JSON.stringify(chart.bars.values) === JSON.stringify([3, 7, 5]);
  check('柱状图：3 个标签、数值 [3,7,5]', barsOk, JSON.stringify(chart.bars && { labels: chart.bars.labels, values: chart.bars.values }));

  section('解析层警告（M3/M4 防回归）');
  parseProgram('如果 真:\n    输出 "a"\n输出 "中间"\n否则:\n    输出 "b"');
  check('否则挂接失败产生警告', api.PARSE_WARNS.some(w => /否则/.test(w.text)), JSON.stringify(api.PARSE_WARNS));
  parseProgram('如果 真:\n    输出 "a"\n        输出 "b"');
  check('多余缩进产生警告', api.PARSE_WARNS.some(w => /缩进/.test(w.text)), JSON.stringify(api.PARSE_WARNS));
  parseProgram('如果 x > 0: 输出 1');
  check('单行块语句产生警告', api.PARSE_WARNS.some(w => /块语句/.test(w.text)), JSON.stringify(api.PARSE_WARNS));

  section('草稿落盘与覆盖保护（v3.6.1 防回归）');
  localStorage.removeItem(api.DRAFT_KEY);
  localStorage.removeItem(api.DRAFT_BACKUP_KEY);
  api.state.mode = 'data';
  api.state.draftDirty = true;
  api.TA.value = '设 草稿甲 = 1';
  api.state.monitors = [{ name: '草稿甲', value: 1 }];
  const saved01 = api.saveDraft(false);
  const drafts01 = api.readDrafts();
  check('saveDraft 写入代码、变量并清除 dirty', saved01 === true && drafts01.data.code === '设 草稿甲 = 1' && drafts01.data.vars.length === 1 && api.state.draftDirty === false);
  check('loadDraft 能读回同一模式的草稿', api.loadDraft('data') && api.loadDraft('data').code === '设 草稿甲 = 1');
  api.state.draftDirty = true;
  api.TA.value = '设 草稿乙 = 2';
  check('flushDraft 立即写入 dirty 草稿', api.flushDraft() === true && api.readDrafts().data.code === '设 草稿乙 = 2');
  check('flushDraft 在无修改时不重复写盘', api.flushDraft() === false);

  let asked = '';
  const realConfirm = global.confirm;
  global.confirm = m => { asked = String(m); return false; };
  api.state.mode = 'data';
  api.state.draftDirty = true;
  api.TA.value = '设 未保存 = 3';
  check('覆盖前有草稿/未保存修改时弹确认，取消返回 false', api.confirmReplaceDraft('data', '设 来者 = 0', '载入范例「测试」') === false && /覆盖/.test(asked) && /载入范例/.test(asked), asked);
  global.confirm = () => true;
  check('用户确认后放行覆盖', api.confirmReplaceDraft('data', '设 来者 = 0', '载入范例「测试」') === true);
  global.confirm = realConfirm;
  check('目标模式没有草稿也没有未保存修改时不打扰', api.confirmReplaceDraft('image', '新代码', '载入') === true);

  api.state.draftDirty = false;
  api.state.monitors = [];
  api.TA.value = '设 屏幕值 = 4';
  const bkOk = api.draftBackupSave('data', '设 新范例 = 0', '测试范例');
  const bk01 = api.readDraftBackup();
  check('覆盖前把旧草稿存入备份槽', bkOk === true && bk01 && bk01.mode === 'data' && bk01.code === '设 草稿乙 = 2' && bk01.label === '测试范例', JSON.stringify(bk01));
  api.state.draftDirty = true;
  api.TA.value = '设 屏幕上的未保存 = 5';
  api.state.monitors = [{ name: '屏幕上的未保存', value: 5 }];
  api.draftBackupSave('data', '设 新范例 = 0', '再次覆盖');
  const bk02 = api.readDraftBackup();
  check('屏幕上尚未落盘的修改优先进入备份', bk02 && bk02.code === '设 屏幕上的未保存 = 5' && bk02.vars.length === 1, JSON.stringify(bk02));
  localStorage.removeItem(api.DRAFT_BACKUP_KEY);
  localStorage.removeItem(api.DRAFT_KEY);
  api.state.draftDirty = false;

  section('代码编辑区局部字号缩放（v3.6.1）');
  check('字号范围 11–26px，默认 13px', api.edFontNorm(1) === 11 && api.edFontNorm(99) === 26 && api.edFontNorm('abc') === 13 && api.ED_FONT_DEF === 13);
  localStorage.removeItem(api.ED_FONT_KEY);
  check('没有保存过偏好时用默认 13px', api.edFontRead() === 13);
  api.edFontApply(16, true);
  check('应用字号会写入偏好并更新当前值', api.edFontGet === 16 && localStorage.getItem(api.ED_FONT_KEY) === '16');
  check('读取偏好恢复为 16px', api.edFontRead() === 16);
  api.edFontStep(1);
  check('快捷键步进 +1 → 17px', api.edFontGet === 17);
  api.edFontStep(100);
  check('字号上限 26px', api.edFontGet === 26);
  api.edFontApply(api.ED_FONT_DEF, true);
  check('恢复默认 13px', api.edFontGet === 13 && api.edFontRead() === 13);

  section('发布页面结构防回归（v3.6.1）');
  const guideHtml = fs.readFileSync(path.join(SITE_DIR, '使用指南.html'), 'utf8');
  const guideTables = [...guideHtml.matchAll(/<table\b/g)];
  const allWrapped = guideTables.length > 0 && guideTables.every(m => /<div class="tbl-scroll">\s*$/.test(guideHtml.slice(Math.max(0, m.index - 80), m.index)));
  check(`《使用指南》全部 ${guideTables.length} 张表都在 .tbl-scroll 容器内（不再撑宽页面）`, allWrapped);

  console.log('\n==============================');
  console.log('PASS ' + pass + '  /  FAIL ' + fail);
  console.log('==============================');
  process.exit(fail ? 1 : 0);
}

main().catch(e => {
  console.error('测试套件异常：' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
