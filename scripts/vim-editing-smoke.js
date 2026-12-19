// Playwright CLI run-code. Writes only to a disposable preview or desktop profile.
async page => {
  page.setDefaultTimeout(5500);
  const native = await page.evaluate(async () => {
    if (window.__TAURI_INTERNALS__) {
      const status = await window.__TAURI_INTERNALS__.invoke('workspace_status');
      if (!/noted-dash-[a-f0-9]{32}[\\/]workspace$/i.test(status.path)) throw Error('Use a disposable workspace');
      return true;
    }
    if (location.origin !== 'http://127.0.0.1:1430') throw Error('Use the test preview');
    return false;
  });
  if (!native) await page.setViewportSize({width:900,height:700});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (ok, description) => { if (!ok) throw Error(description); };
  const editor = page.locator('#editor .tiptap'), badge = page.locator('#vim-status');
  const keys = async (...keys) => { for (const key of keys) await page.keyboard.press(key); };
  const start = async (id, offset = 0) => {
    await editor.focus();
    await editor.evaluate((el, [id, offset]) => {
      let pos;
      el.editor.state.doc.descendants((node, at) => {
        if (node.attrs.id === id && node.isTextblock) pos = at + 1 + offset;
      });
      if (!pos) throw Error('Missing paragraph ' + id);
      el.editor.commands.setTextSelection(pos);
    },[id,offset]);
  };
  const cursor = () => editor.evaluate(el => {
    const mark = el.querySelector('.vim-break-cursor,.vim-block-cursor,.vim-block-cursor-eol');
    const box = mark.getBoundingClientRect();
    const s = el.editor.state.selection;
    return {x:box.left, y:box.top+el.closest('.document-scroll').scrollTop, pos:s.head,
      anchor:s.anchor, h:parseFloat(getComputedStyle(el.querySelector('p')).lineHeight)};
  });
  const depth = () => editor.evaluate(el => el.editor.state.selection.$head.parent.attrs.indent);
  const outline = () => editor.evaluate(el => {
    const group = el.querySelector('[data-id="parent"]');
    return Array.from(group.querySelectorAll('p'),p=>[p.textContent,Number(p.dataset.indent || 0)]);
  });
  const settings = async () => {
    await page.locator('#editor-settings').click();
    await page.locator('#workspace-settings [data-page=view]').click();
  };
  const title = await page.evaluate(async () => {
    const invoke = window.__TAURI_INTERNALS__?.invoke;
    const api = invoke ? {
      createNote:title=>invoke('create_note',{title,folderId:null}),
      save:(note,expectedRevision)=>invoke('save_note',{note,expectedRevision}),
    } : (await import('/src/api.ts')).api;
    const note = await api.createNote('Writing '+crypto.randomUUID().slice(0,6),null);
    const t = text => ({type:'text',text}), br = {type:'hardBreak'};
    const p = (id, ...content) => ({type:'paragraph',attrs:{id},content});
    const long = 'From the bridge the river curves past the trees. There is a narrow path beside the railway. ';
    note.content.content = [p('wide',t(long.repeat(12))),p('tiny',t('Hi')),
      p('breaks',t('ABCDEFGH'),br,t('I'),br,br,t('ABCDEFGH')),
      {type:'indentGroup',attrs:{id:'row',inset:true},content:[p('import',t('Imported')),p('sibling',t('Beside'))]},
      p('parent',t('Parent'))];
    await api.save(note,note.revision);
    localStorage.setItem('noted-vim-mode','on');
    localStorage.removeItem('noted-indent-on-enter');
    return note.title;
  });
  const reopen = async () => {
    await page.reload();
    await editor.waitFor();
    check(await page.locator('#note-title').inputValue()===title,'wrong test note');
  };
  await reopen();
  check(await badge.isVisible(),'mode hidden');
  await start('wide',17);
  const a = await cursor();
  await keys('j'); const b = await cursor();
  check(Math.abs(b.y-a.y-a.h)<3 && Math.abs(b.x-a.x)<10,'one wrapped row');
  await keys('2','j'); const c = await cursor();
  check(Math.abs(c.y-a.y-3*a.h)<3 && Math.abs(c.x-a.x)<10,'counted rows');
  await keys('3','k'); check((await cursor()).pos===a.pos,'column return');
  await keys('v','j'); const selection = await cursor();
  check(selection.anchor===a.pos && selection.pos===b.pos+1,'inclusive Visual selection');
  await keys('Escape','k','V','j','>','Tab');
  const selected = () => editor.evaluate(el=>[...el.querySelectorAll(':scope > p')].slice(0,2).map(p=>Number(p.dataset.indent||0)));
  check(String(await selected())==='2,2','repeated selection indent');
  await keys('Alt+5');
  check(String(await selected())==='5,5','absolute depth on a selection');
  await keys('Alt+2');
  await keys('Shift+Tab','<','Escape');
  check(String(await selected())==='0,0','repeated selection outdent');
  await start('breaks',5);
  const before = await cursor();
  await keys('j','j');
  check(await editor.locator('.vim-break-cursor').count()===1,'blank line cursor');
  await keys('j'); check(Math.abs((await cursor()).x-before.x)<2,'column after blank line');
  await keys('3','k'); check((await cursor()).pos===before.pos,'reverse across breaks');
  await start('import');
  const siblingX = async () => (await editor.locator('[data-id=sibling]').boundingBox()).x;
  const x = await siblingX();
  await keys('Shift+Tab');
  check((await editor.locator('[data-id=import]').boundingBox()).x<x-5 && Math.abs(await siblingX()-x)<1,'inherited outdent');
  await start('parent',2);
  await keys('Enter');
  check(await depth()===1 && await badge.getAttribute('data-mode')==='insert','Normal Enter opens child');
  await keys('Alt+7','Alt+7');check(await depth()===7,'absolute depth in Insert mode');
  await keys('Alt+1');
  await page.keyboard.type('Child');
  await keys('Enter','Tab','Shift+Tab');check(await depth()===2,'Insert Enter + Tab');
  await keys('Enter','Backspace');check(await depth()===0,'empty line outdent');
  await keys('Tab');await page.keyboard.type('Sibling');
  await keys('Escape','O');check(await depth()===1,'O indent');
  await page.keyboard.type('Above');await keys('Escape','o');check(await depth()===1,'o indent');
  await page.keyboard.type('Below');await keys('Escape');
  const expected = [['Parent',0],['Child',1],['Above',1],['Below',1],['Sibling',1]];
  check(JSON.stringify(await outline())===JSON.stringify(expected),'same-block outline '+JSON.stringify(await outline()));
  await keys('Control+s');
  await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent.includes('Saved on this device'));
  await reopen();
  check(JSON.stringify(await outline())===JSON.stringify(expected),'saved outline');
  await settings();
  const enter = page.locator('#noted-indent-on-enter');
  check(await enter.isChecked(),'indent default');
  await enter.uncheck();await page.locator('#noted-vim-mode').uncheck();await keys('Escape');
  await reopen();
  check(!await badge.isVisible(),'Vim preference');
  await start('tiny',2);await keys('Enter');
  check(await depth()===0,'plain paragraph preference');
  await keys('Control+z','Escape','ArrowLeft','Tab');
  check(await depth()===1 && await editor.evaluate(el=>el===document.activeElement),'Tab after continuing');
  await keys('Control+s');
  await page.waitForFunction(()=>document.querySelector('#save-state')?.textContent.includes('Saved on this device'));
  check(!errors.length,errors.join(', '));
  return {native,rows:3,returnColumn:Math.round(a.x),outline:expected.length,saved:true,settings:true,errors};
}
