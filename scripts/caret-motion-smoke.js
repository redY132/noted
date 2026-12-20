// Playwright CLI run-code. Only use a disposable preview or desktop profile.
async page => {
  page.setDefaultTimeout(5000);
  const native = await page.evaluate(async () => {
    if (window.__TAURI_INTERNALS__) {
      const status = await window.__TAURI_INTERNALS__.invoke('workspace_status');
      if (!/noted-dash-[a-f0-9]{32}[\\/]workspace$/i.test(status.path)) throw Error('Use a disposable workspace');
      return true;
    }
    if (location.origin !== 'http://127.0.0.1:1430') throw Error('Use the test preview');
    return false;
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const editor = page.locator('#editor .tiptap');
  const press = key => page.keyboard.press(key);
  const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  const idle = async () => {
    await frame();
    await page.waitForFunction(() => !document.querySelector('#editor.caret-in-motion'));
    check(await page.locator('.moving-caret').isHidden(), 'resting cursor');
  };
  const settings = async () => {
    await page.locator('#editor-settings').click();
    await page.locator('#workspace-settings [data-page=view]').click();
  };
  const vim = page.locator('#noted-vim-mode'), motion = page.locator('#noted-caret-motion');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await press('Control+n');
  await page.locator('#note-title').fill('Cursor study');
  await settings();
  check(await motion.isChecked(), 'default motion');
  await vim.uncheck();
  await press('Escape');
  await editor.focus();
  await idle();
  const trace = async () => editor.evaluate(el => {
    const cursor = el.parentElement.querySelector('.moving-caret');
    const samples = [];
    window.caretTrace = samples;
    function sample() {
      if (window.caretTrace !== samples || !el.isConnected) return;
      const rect = cursor.getBoundingClientRect();
      const {head} = el.editor.state.selection;
      const block = el.querySelector('.vim-block-cursor');
      const point = block?.getBoundingClientRect() ?? el.editor.view.coordsAtPos(head);
      samples.push({head, x:rect.left, width:rect.width, y:rect.top, to:point.left, top:point.top,
        hidden:getComputedStyle(el).caretColor==='rgba(0, 0, 0, 0)'});
      if (samples.length<120) requestAnimationFrame(sample);
    }
    sample();
  });
  const samples = () => page.evaluate(() => {
    const rows = window.caretTrace;
    delete window.caretTrace;
    return rows.filter(r=>r.width>0);
  });
  await trace();
  await page.keyboard.type('Follow the winding river.',{delay:16});
  await idle();
  const typing = await samples();
  check(typing.some(r=>r.to-r.x>1 && r.hidden), 'typing did not trail');
  check(await editor.evaluate(el=>el.editor.state.doc.textContent==='Follow the winding river.'),'text changed');
  await trace();
  await press('Home');
  await idle();
  const move = await samples();
  check(new Set(move.map(r=>Math.round(r.x))).size>2 && move[0].x>move.at(-1).x,'backward motion');
  await editor.evaluate(el => {
    el.editor.commands.insertContent('Clouds over the hill. '.repeat(16));
    const view = el.editor.view;
    const first = view.coordsAtPos(1);
    for (let i=2; i<el.editor.state.doc.firstChild.content.size-2; i++) {
      if (view.coordsAtPos(i).top > first.bottom) {
        el.editor.commands.setTextSelection(i-2);
        return;
      }
    }
    throw Error('Expected wrapped paragraph');
  });
  await idle();
  await trace();
  await press('ArrowRight');
  await press('ArrowRight');
  await press('ArrowRight');
  await idle();
  const wrap = await samples();
  check(wrap.some(r=>r.top-r.y>2 && r.x>r.to+10),'soft wrap');
  await press('End');
  await press('Control+End');
  await idle();
  await trace();
  await press('Enter');
  await idle();
  const line = await samples();
  check(line.some(r=>r.top-r.y>2),'indent and line movement');
  await page.keyboard.type('A second line');
  await press('Shift+ArrowLeft');
  await frame();
  check(await page.locator('.moving-caret').isHidden() && await page.evaluate(()=>String(getSelection())==='e'),'range selection');
  await press('ArrowRight');
  await idle();
  await press('Home');
  await editor.dispatchEvent('compositionstart');
  await frame();
  check(await page.locator('.moving-caret').isHidden(),'composition fallback');
  await editor.dispatchEvent('compositionend');
  await idle();
  await settings();
  await vim.check();
  await press('Escape');
  await editor.focus();
  await idle();
  await trace();
  await press('l');
  await idle();
  const block = await samples();
  check(block.some(r=>r.width>3 && r.x<r.to),'Vim block motion');
  await press('i');
  await idle();
  await trace();
  await press('End');
  await idle();
  check((await samples()).some(r=>r.width===2),'Vim insert caret');
  await page.emulateMedia({reducedMotion:'reduce'});
  await frame();
  await trace();
  await press('Home');
  await frame();
  check(!(await samples()).length,'reduced motion');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await settings();
  await motion.uncheck();
  await vim.uncheck();
  await press('Escape');
  await press('Control+s');
  await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent.includes('Saved on this device'));
  await page.reload();
  await editor.waitFor();
  await editor.focus();
  await frame();
  await trace();
  await press('End');
  await frame();
  check(!(await samples()).length,'disabled after reload');
  await settings();
  check(!await motion.isChecked(),'stored preference');
  await motion.check();
  await press('Escape');
  await editor.focus();
  await idle();
  await press('Home');
  await press('Control+n');
  await page.waitForFunction(()=>document.querySelector('#note-title')?.value!=='Cursor study');
  await idle();
  check(await page.locator('.moving-caret').count()===1,'cursor cleanup on note change');
  check(!errors.length,errors.join(', '));
  return {native,typingFrames:typing.length,backwardFrames:move.length,wrapFrames:wrap.length,blockFrames:block.length,errors};
}
