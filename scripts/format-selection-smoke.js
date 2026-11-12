async page=>{
 const native=await page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__));
 const expected=native?await page.evaluate(()=>window.notedCachedFixture):null;
 if(native){const ok=await page.evaluate(async expected=>{
  if(!expected?.workspace||!/noted-simple-ai-[A-Za-z0-9]+[\\/]workspace$/i.test(expected.workspace))return false;
  const norm=s=>String(s).replaceAll('\\','/').replace(/^\/\/\?\//,'').toLowerCase();
  const [s,r,p]=await Promise.all(['workspace_status','subscription_status','agent_access'].map(c=>window.__TAURI_INTERNALS__.invoke(c)));
  return norm(s.path)===norm(expected.workspace)&&r.authentication==='disabled'&&!r.available&&!p.enabled&&!p.allowHosted&&!p.folderIds.length;
 },expected);if(!ok)throw Error('Disabled exact generated native fixture required');}
 else if(new URL(page.url()).origin!=='http://127.0.0.1:1436')throw Error('Synthetic preview required');
 const current=await page.locator('#header-connection-handle button').getAttribute('data-connect-source');
 if(!await page.evaluate(id=>JSON.parse(localStorage.getItem('noted-sidebar-fixture')||'null')?.notes?.includes(id),current))throw Error('Generated explorer note required');
 const id=await page.evaluate(async()=>{
  const invoke=window.__TAURI_INTERNALS__?.invoke,api=invoke?null:(await import('/src/api.ts')).api;
  const note=invoke?await invoke('create_note',{title:'Synthetic table formatting selection',folderId:null}):await api.createNote('Synthetic table formatting selection',null);
  const paragraph=(i,text)=>({type:'paragraph',attrs:{id:'selection-p-'+i},content:[{type:'text',text,marks:[{type:'textStyle',attrs:{color:'#111111'}}]}]});
  const cell=i=>({type:'tableCell',attrs:{id:'selection-cell-'+i},content:[paragraph(i,'Synthetic cell '+i)]});
  note.content={type:'doc',content:[paragraph('intro','Generated table selection trial.'),{type:'table',attrs:{id:'selection-table'},content:[{type:'tableRow',attrs:{id:'selection-row-0'},content:[0,1,2].map(cell)},{type:'tableRow',attrs:{id:'selection-row-1'},content:[3,4,5].map(cell)}]},{type:'paragraph',attrs:{id:'selection-tail'},content:[{type:'text',text:'Continue writing here.'}]}]};
  if(invoke)await invoke('save_note',{note,expectedRevision:note.revision});else await api.save(note,note.revision);
  const fixture=JSON.parse(localStorage.getItem('noted-sidebar-fixture'));fixture.notes=[...fixture.notes.slice(0,105),note.id];localStorage.setItem('noted-sidebar-fixture',JSON.stringify(fixture));return note.id;
 });
 await page.reload();if(native)await page.evaluate(expected=>window.notedCachedFixture=expected,expected);await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id);
 const checks=[],profiles=[],errors=[],record=(label,ok)=>{if(!ok)throw Error(label);checks.push(label);};page.on('pageerror',e=>errors.push(e.message));
 const editor=page.locator('#editor .tiptap'),cells=editor.locator('td'),selected=()=>cells.evaluateAll(els=>els.map((el,i)=>el.classList.contains('selectedCell')?i:-1).filter(i=>i>=0));
 const exactSelected=async()=>JSON.stringify(await selected())==='[1,4]';
 const chooseCells=async()=>{await cells.nth(1).click();await cells.nth(4).click({modifiers:['Shift']});await page.waitForFunction(()=>document.querySelectorAll('#editor td.selectedCell').length===2);};
 const colors=()=>cells.evaluateAll(els=>els.map(el=>el.querySelector('span[style*="color"]')?.style.color??null));
 const load=()=>page.evaluate(async id=>window.__TAURI_INTERNALS__?window.__TAURI_INTERNALS__.invoke('load_note',{id}):(await import('/src/api.ts')).api.load(id),id);
 try{
  await page.setViewportSize({width:1280,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  if(await page.locator('[data-panel-toggle=navigation]').getAttribute('aria-expanded')==='true')await page.locator('[data-panel-toggle=navigation]').click();
  await page.locator('#view-toggle').click();await page.locator('[data-panel-choice=formatting]').check();await page.keyboard.press('Escape');
  for(const mode of ['light','dark']){
   await page.locator('#appearance-toggle').click();await page.locator('#appearance-mode').selectOption(mode);await page.keyboard.press('Escape');
   await chooseCells();record(mode+' native pointer/Shift selection targets the middle column',await exactSelected());const before=await editor.innerHTML();
   await page.locator('#custom-color-open').click();await page.locator('#custom-color-value').fill('#2468ac');await page.locator('#custom-color-value').dispatchEvent('input');await page.keyboard.press('Escape');
   record(mode+' color Cancel keeps cell selection and exact content',await exactSelected()&&await editor.innerHTML()===before);
   await page.locator('#custom-color-open').click();await page.locator('#custom-color-value').fill('#2468ac');await page.locator('#custom-color-value').dispatchEvent('input');await page.locator('[data-color-apply]').click();
   const colored=await editor.innerHTML();record(mode+' color Apply preserves disjoint cell selection',await exactSelected());
   record(mode+' custom color changes only selected cells',JSON.stringify(await colors())===JSON.stringify(Array.from({length:6},(_,i)=>[1,4].includes(i)?'rgb(36, 104, 172)':'rgb(17, 17, 17)')));
   await page.locator('#custom-color-open').click();await page.locator('[data-color-default]').click();const defaulted=await editor.innerHTML();
   record(mode+' Use default color keeps other cells and the selected region',await exactSelected()&&JSON.stringify(await colors())===JSON.stringify(Array.from({length:6},(_,i)=>[1,4].includes(i)?null:'rgb(17, 17, 17)')));
   await page.keyboard.press('Control+z');record(mode+' default-color Undo restores exact colored cells',await editor.innerHTML()===colored);
   await page.keyboard.press('Control+Shift+z');record(mode+' default-color Redo restores the exact projection',await editor.innerHTML()===defaulted);await page.keyboard.press('Control+z');
   await page.locator('[data-edit=url]').click();await page.locator('#url-value').fill('https://example.invalid/selected-cells');await page.locator('#url-form button[type=submit]').click();const linked=await editor.innerHTML();
   record(mode+' URL Apply keeps the selected cells and touches no other destinations',await exactSelected()&&JSON.stringify(await cells.evaluateAll(els=>els.map(el=>el.querySelector('a')?.getAttribute('href')??null)))===JSON.stringify(Array.from({length:6},(_,i)=>[1,4].includes(i)?'https://example.invalid/selected-cells':null)));
   await editor.focus();await page.keyboard.press('Control+z');record(mode+' URL Undo restores the exact colored projection',await editor.innerHTML()===colored);
   await page.keyboard.press('Control+Shift+z');record(mode+' URL Redo restores the exact linked projection',await editor.innerHTML()===linked);
   await page.keyboard.press('Control+z');await page.keyboard.press('Control+z');record(mode+' independent color Undo restores every original cell',await editor.innerHTML()===before);
   profiles.push({mode,width:1280,height:900,selectedCells:[1,4]});
  }
  await chooseCells();await page.locator('#custom-color-open').click();await page.locator('#custom-color-value').fill('#2468ac');await page.locator('#custom-color-value').dispatchEvent('input');await page.locator('[data-color-apply]').click();
  await page.locator('[data-edit=url]').click();await page.locator('#url-value').fill('https://example.invalid/selected-cells');await page.locator('#url-form button[type=submit]').click();await page.keyboard.press('Control+s');await page.waitForFunction(()=>document.querySelector('#save-state').textContent.includes('Saved on this device'));const saved=JSON.stringify((await load()).content);
  await page.reload();if(native)await page.evaluate(expected=>window.notedCachedFixture=expected,expected);await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id);
  record('selected-cell colors and destinations persist after save and reopen',JSON.stringify((await load()).content)===saved&&await editor.locator('td a').count()===2&&JSON.stringify(await colors())===JSON.stringify(Array.from({length:6},(_,i)=>[1,4].includes(i)?'rgb(36, 104, 172)':'rgb(17, 17, 17)')));
  await editor.locator('[data-id=selection-tail]').click();await page.keyboard.press('End');await page.locator('[data-edit=bold]').click();await page.locator('#custom-color-open').click();await page.locator('#custom-color-value').fill('#2468ac');await page.locator('#custom-color-value').dispatchEvent('input');await page.locator('[data-color-apply]').click();
  const beforeLabel=await editor.innerHTML();await page.locator('[data-edit=url]').click();await page.locator('#url-value').fill('https://example.invalid/styled-label');await page.locator('#url-label').fill(' Styled synthetic link');await page.locator('#url-form button[type=submit]').click();
  record('new URL label keeps deliberate bold and custom color at the caret',await editor.locator('[data-id=selection-tail] a').evaluate(el=>el.textContent===' Styled synthetic link'&&Boolean(el.querySelector('strong'))&&Boolean(el.querySelector('span[style*="color"]'))));
  await editor.focus();await page.keyboard.press('Control+z');record('new styled link remains one exact Undo step',await editor.innerHTML()===beforeLabel);await page.keyboard.press('Control+s');
  await page.keyboard.press('Control+f');await editor.locator('[data-id=selection-p-intro]').click();await page.keyboard.press('End');await page.locator('[data-edit=bold]').click();
  const beforeAppearance=await editor.innerHTML();
  await page.evaluate(()=>{const query=document.querySelector('#find-query');query.value='Continue writing here.';query.dispatchEvent(new Event('input'));document.querySelector('#paragraph-typography-open').click();});
  await page.waitForFunction(()=>document.querySelector('#editor .tiptap').editor.state.selection.$from.parent.attrs.id==='selection-tail');
  record('a pending Find genuinely changes selection while Paragraph appearance is open',await page.locator('#paragraph-typography-dialog').evaluate(el=>el.open));
  await page.locator('[data-typography=fontSize]').fill('22');await page.locator('[data-typography=fontSize]').dispatchEvent('input');await page.locator('[data-typography-apply]').click();
  const appeared=await editor.innerHTML();
  record('Paragraph appearance applies to its captured target after deferred Find',await editor.evaluate(el=>{const e=el.editor;return e.state.doc.firstChild.attrs.schemaStyle?.fontSize===22&&!e.state.doc.lastChild.attrs.schemaStyle&&e.state.selection.$from.parent.attrs.id==='selection-p-intro';}));
  await page.keyboard.type('Z');record('paragraph styling retains deliberate bold for subsequent typing',await editor.locator('[data-id=selection-p-intro] strong').evaluate(el=>el.textContent==='Z'));
  await page.keyboard.press('Control+z');record('typing after paragraph styling has its own exact Undo',await editor.innerHTML()===appeared);
  await page.keyboard.press('Control+z');record('paragraph styling after deferred Find has one exact Undo',await editor.innerHTML()===beforeAppearance);
  await editor.locator('[data-id=selection-p-intro]').click();const beforeTable=await editor.innerHTML();
  await page.evaluate(()=>{const query=document.querySelector('#find-query');query.value='Continue writing here.';query.dispatchEvent(new Event('input'));const action=document.querySelector('#table-action');action.value='customTable';action.dispatchEvent(new Event('change'));});
  await page.waitForFunction(()=>document.querySelector('#editor .tiptap').editor.state.selection.$from.parent.attrs.id==='selection-tail');
  record('a pending Find genuinely changes selection while Insert table is open',await page.locator('#table-insert-dialog').evaluate(el=>el.open));
  await page.locator('[data-start-table-apply]').click();
  record('custom table stays after its captured paragraph despite deferred Find',await editor.evaluate(el=>{const doc=el.editor.state.doc;return doc.childCount===4&&doc.child(0).attrs.id==='selection-p-intro'&&doc.child(1).type.name==='table'&&doc.child(2).attrs.id==='selection-table'&&doc.child(3).attrs.id==='selection-tail'&&el.editor.isActive('table');}));
  await page.keyboard.press('Control+z');record('table insertion after deferred Find has one exact Undo',await editor.innerHTML()===beforeTable);await page.locator('#find-close').click();await page.keyboard.press('Control+s');
  record('formatting selection flow has no application errors',errors.length===0);return{passed:true,native,syntheticOnly:true,noModelCalls:true,checks,profiles};
 }catch(error){return{passed:false,native,syntheticOnly:true,checks,profiles,errors,error:String(error)};}
}
