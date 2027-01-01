'use strict';
/*
 * DeerLab 交互体验回归（v3.6.1 起）：草稿落盘、hash 消费、覆盖确认/备份、编辑区局部字号、
 * 中等宽度工具栏/面板标题不被裁切、aria 语义。无第三方依赖，需要本机 Edge/Chrome。
 *
 * 用法：node tests/browser/ux-regression.js
 * 可选环境变量：DEERLAB_EDGE（浏览器路径）、DEERLAB_UX_PORT、DEERLAB_UX_DEBUG_PORT
 * 截图写入 _audit/ux-shots/（已 gitignore），不进入发布站点。
 */
const path = require('path');
const { startServer, launchEdge, newPage, sleep, waitLoad } = require('./lib/cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const SHOTS = path.join(ROOT, '_audit', 'ux-shots');
const PORT = Number(process.env.DEERLAB_UX_PORT) || 8137, DBG = Number(process.env.DEERLAB_UX_DEBUG_PORT) || 9347;
const BASE = 'http://127.0.0.1:' + PORT + '/DeerLab/deerlab.html';
const SITE_ROOT = 'http://127.0.0.1:' + PORT + '/DeerLab/';
function enc(obj) { return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
let pass = 0, fail = 0;
function check(name, cond, detail) { if (cond) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (detail ? ' -> ' + detail : '')); } }

(async () => {
  const srv = await startServer(ROOT, PORT);
  const edge = await launchEdge({ port: DBG });
  let cdp;
  const logs = [];
  try {
    cdp = await newPage(DBG, 'about:blank');
    cdp.on(m => { if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text)); });
    async function go(w, h, url) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w || 1400, height: h || 900, deviceScaleFactor: 1, mobile: false });
      await cdp.send('Page.navigate', { url: url || BASE });
      await waitLoad(cdp); await sleep(550);
    }
    async function home2app(mode) { await cdp.eval(`document.querySelector('.card[data-mode="${mode}"]').click(); 'ok'`); await sleep(500); }
    async function home() { await cdp.eval(`document.querySelector('#btnHome').click(); 'ok'`); await sleep(200); }

    console.log('== A. quick-home draft persistence ==');
    await go(); await cdp.eval(`localStorage.clear(); 'ok'`);
    await home2app('image');
    await cdp.eval(`TA.value='设 新草稿 = 123\\n输出 新草稿'; TA.dispatchEvent(new Event('input',{bubbles:true})); 'typed'`);
    await sleep(100);
    check('typing marks dirty and not yet saved', await cdp.eval(`state.draftDirty===true && localStorage.getItem('biolab.drafts.v1')===null`));
    await home();
    const ls1 = JSON.parse(await cdp.eval(`localStorage.getItem('biolab.drafts.v1')||'{}'`));
    check('Home immediately flushes draft to localStorage', !!(ls1.image && ls1.image.code.includes('新草稿')));
    await cdp.send('Page.reload'); await sleep(800); await waitLoad(cdp); await sleep(400);
    await home2app('image');
    check('after reload edits restored from flushed draft', await cdp.eval(`TA.value.includes('设 新草稿 = 123')`), await cdp.eval(`TA.value.slice(0,40)`));

    console.log('== B. removing monitor chip marks dirty and saves ==');
    await home(); await home2app('data');
    await cdp.eval(`saveDraft(true); state.draftDirty=false; document.querySelectorAll('#vbList .vb-chip .x')[0].click(); 'removed'`);
    await sleep(120);
    const rm = JSON.parse(await cdp.eval(`JSON.stringify({dirty:state.draftDirty,dom:document.querySelectorAll('#vbList .vb-chip').length})`));
    check('chip removal marks dirty', rm.dirty === true, JSON.stringify(rm));
    await cdp.eval(`saveDraft(false); 'saved'`);
    const savedVars = await cdp.eval(`JSON.parse(localStorage.getItem('biolab.drafts.v1')).data.vars.length`);
    check('autosave reflects removed var count (2)', savedVars === 2, 'savedVars=' + savedVars);

    console.log('== C. hash payload consumed, edits survive reload ==');
    await cdp.eval(`localStorage.clear(); 'ok'`);
    const demo = '设 我的变量 = 7\n输出 我的变量';
    await go(1400, 900, BASE + '#code=' + enc({ code: demo, mode: 'data', run: false, vars: [['我的变量', 7]], title: '刷新测试' }));
    const hl = JSON.parse(await cdp.eval(`JSON.stringify({ta:TA.value,hash:location.hash,mode:state.mode})`));
    check('hash example loaded', hl.ta === demo && hl.mode === 'data', JSON.stringify(hl));
    check('URL hash consumed after load', hl.hash === '', 'hash=' + hl.hash.slice(0, 30));
    await cdp.eval(`TA.value='设 我的变量 = 99\\n输出 "这是我修改后的代码"'; TA.dispatchEvent(new Event('input',{bubbles:true})); saveDraft(true); 'edited'`);
    await sleep(150);
    await cdp.send('Page.reload'); await sleep(800); await waitLoad(cdp); await sleep(600);
    const homeShown = await cdp.eval(`!document.querySelector('#home').classList.contains('hidden')`);
    check('reload returns to home (no hash replay)', homeShown === true);
    await home2app('data');
    check('edited code survives reload', await cdp.eval(`TA.value.includes('这是我修改后的代码')`), await cdp.eval(`TA.value.slice(0,40)`));
    await sleep(10600);
    const draftAfter = await cdp.eval(`JSON.parse(localStorage.getItem('biolab.drafts.v1')).data.code`);
    check('autosave after reload keeps edited code', draftAfter.includes('这是我修改后的代码'), draftAfter.slice(0, 40));

    console.log('== D. hash overwrite backs up old draft ==');
    await go(1400, 900, BASE + '#code=' + enc({ code: '设 另一个范例 = 1\n输出 另一个范例', mode: 'data', run: false, vars: [], title: '另一个范例' }));
    await sleep(300);
    const bk1 = JSON.parse(await cdp.eval(`JSON.stringify({ta:TA.value,backup:localStorage.getItem('deerlab.draftbackup.v1'),btnHidden:document.querySelector('#btnRestoreBackup').hidden,hash:location.hash})`));
    check('incoming hash example applied', bk1.ta.includes('另一个范例'));
    check('old draft saved into backup slot', !!bk1.backup && bk1.backup.includes('这是我修改后的代码'));
    check('restore button visible', bk1.btnHidden === false);
    await cdp.eval(`document.querySelector('#btnRestoreBackup').click(); 'restore'`);
    await sleep(600);
    const rst = JSON.parse(await cdp.eval(`JSON.stringify({ta:TA.value,backup:localStorage.getItem('deerlab.draftbackup.v1'),btnHidden:document.querySelector('#btnRestoreBackup').hidden})`));
    check('restore button brings old draft back', rst.ta.includes('这是我修改后的代码'), rst.ta.slice(0, 40));
    check('backup slot cleared after restore + button hidden', rst.backup === null && rst.btnHidden === true);

    console.log('== E. in-app example import asks confirmation ==');
    await sleep(100);
    cdp.dialogs.length = 0; cdp.dialogMode = 'dismiss';
    // 当前 data 草稿来自恢复；再打开导入范例，选一个数据实验室的范例（同模式才会覆盖草稿）
    await cdp.eval(`document.querySelector('#btnExamples').click(); 'open'`); await sleep(250);
    const beforeCode = await cdp.eval(`TA.value`);
    const itemsMeta = JSON.parse(await cdp.eval(`JSON.stringify([...document.querySelectorAll('#exList .ex-item')].map((el,i)=>({i,name:el.querySelector('.ex-name').textContent,tag:el.querySelector('.ex-tag').textContent})))`));
    const dataItems = itemsMeta.filter(x => x.tag.includes('数据') && !beforeCode.includes(x.name));
    const picked = dataItems.length ? dataItems[0].i : itemsMeta[0].i;
    await cdp.eval(`document.querySelectorAll('#exList .ex-item')[${picked}].click(); 'clicked'`); await sleep(350);
    const afterDismiss = JSON.parse(await cdp.eval(`JSON.stringify({ta:TA.value,open:document.querySelector('#exMask').classList.contains('show')})`));
    check('confirm dialog shown when importing over existing draft', cdp.dialogs.length === 1 && cdp.dialogs[0].includes('覆盖'), JSON.stringify(cdp.dialogs));
    check('dismiss keeps code and picker open', afterDismiss.ta === beforeCode && afterDismiss.open === true, JSON.stringify({ same: afterDismiss.ta === beforeCode, open: afterDismiss.open }));
    // 接受确认：再次选择同一项，这次确认
    cdp.dialogMode = 'accept'; cdp.dialogs.length = 0;
    await cdp.eval(`document.querySelectorAll('#exList .ex-item')[${picked}].click(); 'clicked'`); await sleep(500);
    const afterAcceptCode = await cdp.eval(`TA.value`);
    check('accept imports example after confirmation', cdp.dialogs.length === 1 && cdp.dialogs[0].includes('覆盖') && afterAcceptCode !== beforeCode, JSON.stringify(cdp.dialogs));
    const bk2 = await cdp.eval(`localStorage.getItem('deerlab.draftbackup.v1')||''`);
    check('example import also backs up old draft', bk2.includes('这是我修改后的代码'));
    check('restore button visible after accepted import', await cdp.eval(`document.querySelector('#btnRestoreBackup').hidden===false`));

    console.log('== F. editor-local font zoom ==');
    await home(); await home2app('image');
    await cdp.eval(`TA.value='如果 真:\\n    设 缩进 = 1\\n    输出 缩进'; TA.dispatchEvent(new Event('input',{bubbles:true})); 'setcode'`);
    const f0 = JSON.parse(await cdp.eval(`JSON.stringify({fs:getComputedStyle(TA).fontSize,lh:getComputedStyle(TA).lineHeight,hl:getComputedStyle(HL).fontSize,gut:getComputedStyle(document.querySelector('.gutter-inner')).fontSize, gh:getComputedStyle(document.querySelector('.gutter-inner span')).height})`));
    check('default editor metrics 13px / 22px everywhere', f0.fs === '13px' && f0.hl === '13px' && f0.gut === '13px' && f0.lh === '22px' && f0.gh === '22px', JSON.stringify(f0));
    await cdp.eval(`document.querySelector('#btnEdFontUp').click(); document.querySelector('#btnEdFontUp').click(); 'up2'`); await sleep(150);
    const f1 = JSON.parse(await cdp.eval(`JSON.stringify((()=>{const g=document.querySelector('.ig-wrap i'); setCurLine(2); const bg=HL.querySelector('.cur-bg'); return {fs:getComputedStyle(TA).fontSize,lh:getComputedStyle(TA).lineHeight,hl:getComputedStyle(HL).fontSize,gut:getComputedStyle(document.querySelector('.gutter-inner')).fontSize, gap:getComputedStyle(document.querySelector('.gutter-inner span')).height,guideTop:g&&g.style.top, bgTop:bg&&bg.style.top, label:document.querySelector('#btnEdFontReset').textContent, saved:localStorage.getItem('deerlab.editor.fontsize'), other:getComputedStyle(document.querySelector('.out-pane')).fontSize, body:getComputedStyle(document.body).fontSize};})())`));
    check('A+ twice -> editor 15px / line-height 25px (hl, gutter, mirror use same vars)', f1.fs === '15px' && f1.lh === '25px' && f1.hl === '15px' && f1.gut === '15px' && f1.gap === '25px', JSON.stringify(f1));
    check('guide line & current line background follow new line-height (16+1*25=41)', f1.guideTop === '41px' && f1.bgTop === '41px', JSON.stringify({ g: f1.guideTop, b: f1.bgTop }));
    check('font size persisted in localStorage', f1.saved === '15');
    await cdp.send('Page.reload'); await sleep(700); await waitLoad(cdp); await sleep(400);
    await home2app('image');
    const f2 = JSON.parse(await cdp.eval(`JSON.stringify({fs:getComputedStyle(TA).fontSize,lh:getComputedStyle(TA).lineHeight})`));
    check('font size restored after reload', f2.fs === '15px' && f2.lh === '25px', JSON.stringify(f2));
    await cdp.eval(`document.querySelector('#btnEdFontReset').click(); 'reset'`); await sleep(100);
    const f3 = JSON.parse(await cdp.eval(`JSON.stringify({fs:getComputedStyle(TA).fontSize,lh:getComputedStyle(TA).lineHeight, saved:localStorage.getItem('deerlab.editor.fontsize')})`));
    check('reset returns to 13px / 22px', f3.fs === '13px' && f3.lh === '22px' && f3.saved === '13', JSON.stringify(f3));
    // Ctrl+= shortcut
    await cdp.eval(`TA.focus(); 'focus'`);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '=', code: 'Equal', windowsVirtualKeyCode: 187, modifiers: 2 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '=', code: 'Equal', windowsVirtualKeyCode: 187, modifiers: 2 });
    await sleep(150);
    check('Ctrl+= enlarges editor font (14px)', await cdp.eval(`getComputedStyle(TA).fontSize==='14px'`), await cdp.eval(`getComputedStyle(TA).fontSize`));
    check('gutter widens with the code font (14px -> 47px)', await cdp.eval(`getComputedStyle(document.querySelector('.gutter')).width==='47px'`), await cdp.eval(`getComputedStyle(document.querySelector('.gutter')).width`));
    // Ctrl+Shift+= 即实际键盘上的 Ctrl + 「+」，也应只放大代码区（不能变成浏览器整页缩放）
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '+', code: 'Equal', windowsVirtualKeyCode: 187, modifiers: 10 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '+', code: 'Equal', windowsVirtualKeyCode: 187, modifiers: 10 });
    await sleep(150);
    check('Ctrl+Shift+= (Ctrl + plus) enlarges to 15px, gutter 51px', await cdp.eval(`getComputedStyle(TA).fontSize==='15px' && getComputedStyle(document.querySelector('.gutter')).width==='51px'`), await cdp.eval(`getComputedStyle(TA).fontSize+' / '+getComputedStyle(document.querySelector('.gutter')).width`));
    await cdp.eval(`document.querySelector('#btnEdFontReset').click(); 'resetfont'`); await sleep(120);
    check('reset button back to 13px before layout checks', await cdp.eval(`getComputedStyle(TA).fontSize==='13px' && getComputedStyle(document.querySelector('.gutter')).width==='44px'`));

    console.log('== G. toolbar complete without hidden scroll at message widths ==');
    for (const w of [1400, 1280, 1251, 1250, 1200, 1100, 1024, 900, 820, 768]) {
      await go(w, w <= 900 ? 1000 : 768); await cdp.eval(`localStorage.clear(); 'ok'`); await home2app('data');
      const info = JSON.parse(await cdp.eval(`JSON.stringify((()=>{
        const t=document.querySelector('.toolbar'); const tr=t.getBoundingClientRect();
        const items=[...t.children].map(x=>{const r=x.getBoundingClientRect();return {id:x.id||x.textContent.trim().slice(0,8)||x.className, w:r.width, h:r.height, inView:r.width===0||(r.left>=-0.5&&r.right<=innerWidth+0.5)}}).filter(x=>x.w>0);
        const bad=[...document.querySelectorAll('.pane-head')].map(p=>({cls:p.parentElement.className,sw:p.scrollWidth,cw:p.clientWidth})).filter(x=>x.sw>x.cw+1);
        return {vw:innerWidth,tbScrollW:document.querySelector('.topbar').scrollWidth,tbH:Math.round(document.querySelector('.topbar').getBoundingClientRect().height),toolbarOverflow:getComputedStyle(t).overflowX,toolbarSW:t.scrollWidth,toolbarCW:t.clientWidth,notInView:items.filter(x=>!x.inView).map(x=>x.id),panes:[...document.querySelectorAll('.pane')].map(p=>Math.round(p.getBoundingClientRect().width)),badHeads:bad, bodyOverflow:document.documentElement.scrollWidth};})())`));
      check(w + 'px: topbar within viewport, all toolbar controls visible, pane heads not clipped', info.tbScrollW <= info.vw && info.notInView.length === 0 && info.badHeads.length === 0, JSON.stringify(info));
      if ([1250, 1200, 1024, 820, 768].includes(w)) await cdp.screenshot(path.join(SHOTS, 'after-' + w + 'x' + (w <= 900 ? 1000 : 768) + '.png'));
    }

    console.log('== H. aria / semantic attributes ==');
    await go(1400, 900); await home2app('data');
    const aria = JSON.parse(await cdp.eval(`JSON.stringify((()=>{
      const q=s=>document.querySelector(s);
      return {console:[q('#console').getAttribute('role'),q('#console').getAttribute('aria-live')],toast:[q('#toast').getAttribute('role'),q('#toast').getAttribute('aria-live')],
        cv:[q('#cv').getAttribute('role'),q('#dataCv').getAttribute('role'),q('#chartCv').getAttribute('role'),q('#dataCv').getAttribute('aria-label')],
        iconBtns:[...document.querySelectorAll('#app button')].filter(b=>!b.textContent.trim()).map(b=>({id:b.id,aria:b.getAttribute('aria-label'),title:b.title})),
        ink3:getComputedStyle(document.documentElement).getPropertyValue('--ink3').trim(),
        sizes:[getComputedStyle(q('.save-state')).fontSize,getComputedStyle(q('.pane-foot .hint')).fontSize,getComputedStyle(q('.axisbar label')).fontSize,getComputedStyle(q('.keyhint')||document.body).fontSize]};})())`));
    check('console role=log aria-live=polite, toast role=status', aria.console[0] === 'log' && aria.console[1] === 'polite' && aria.toast[0] === 'status' && aria.toast[1] === 'polite', JSON.stringify(aria));
    check('all canvases role=img with aria-label', aria.cv[0] === 'img' && aria.cv[1] === 'img' && aria.cv[2] === 'img' && (aria.cv[3] || '').length > 4);
    check('every icon-only button has aria-label', aria.iconBtns.every(b => b.aria && b.aria.length > 1), JSON.stringify(aria.iconBtns));
    check('ink3 darkened & hints >= 11px', aria.ink3 === '#6f695c' && aria.sizes.every(s => parseFloat(s) >= 11), JSON.stringify(aria.sizes));

    console.log('== I. guide page tables not stretching document at tablet widths ==');
    for (const w of [1400, 1024, 900, 820, 768, 390]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w <= 560 });
      await cdp.send('Page.navigate', { url: SITE_ROOT + encodeURIComponent('使用指南.html') });
      await sleep(700);
      const g = JSON.parse(await cdp.eval(`JSON.stringify({iw:innerWidth,sw:document.documentElement.scrollWidth,tables:document.querySelectorAll('table').length,wraps:document.querySelectorAll('.tbl-scroll').length})`));
      check(w + 'px guide: scrollWidth === innerWidth, all tables wrapped', g.sw === g.iw && g.tables === 41 && g.wraps === 41, JSON.stringify(g));
    }

    console.log('== J. console errors ==');
    check('no page exceptions', logs.length === 0, logs.join('\n'));
  } catch (e) {
    console.error('FAIL(exception)', e && e.stack || e);
    fail++;
  } finally {
    console.log('\nRESULT PASS ' + pass + ' / FAIL ' + fail);
    try { cdp && cdp.close(); } catch (e) { }
    try { require('child_process').execFileSync('taskkill', ['/PID', String(edge.proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) { }
    try { srv.close(); } catch (e) { }
    setTimeout(() => process.exit(fail ? 1 : 0), 200);
  }
})();
