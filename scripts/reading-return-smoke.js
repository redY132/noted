async page=>{
 if(!page.url().startsWith('http://127.0.0.1:19421/')||!await page.evaluate(()=>window.readingTestFixture?.syntheticOnly&&!window.__TAURI_INTERNALS__))throw Error('Generated headless reading fixture required');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-reading-smoke')));if(!saved?.syntheticOnly)throw Error('Generated source setup required');
 const checks=[],errors=[],external=[],record=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};
 page.on('pageerror',e=>errors.push(e.message));await page.context().route('**/*',route=>{const url=route.request().url();if(!url.startsWith('http://127.0.0.1:19421/')&&!url.startsWith('data:')&&!url.startsWith('blob:')){external.push(url);return route.abort();}return route.continue();});
 const editor=page.locator('#editor .tiptap'),reader=page.locator('.reading-dialog'),scroll=page.locator('.document-scroll');
 const position=()=>page.evaluate(()=>({top:document.querySelector('.document-scroll').scrollTop,text:window.getSelection()?.anchorNode?.textContent,offset:window.getSelection()?.anchorOffset,focused:!!document.activeElement?.closest('#editor')}));
 const tool=async()=>{await page.keyboard.press('Control+Shift+p');await page.locator('#toolbox-search').fill('Reading and annotations');await page.locator('[data-tool=open-reading] .toolbox-run').press('Enter');await reader.waitFor({state:'visible'});await page.locator('[data-reading-sources]').selectOption(saved.pdfId);await page.waitForFunction(()=>document.querySelector('[data-reading-status]').textContent.startsWith('Select passage text'));};
 try{
  if(await reader.isVisible())await page.keyboard.press('Escape');await page.emulateMedia({reducedMotion:'reduce'});
  for(const width of [1280,390]){
   await page.setViewportSize({width,height:800});await page.keyboard.press('Control+n');await editor.waitFor();await page.locator('#note-title').fill('Generated reading return '+width);await editor.click();
   for(let i=0;i<35;i++){await page.keyboard.insertText('Generated return paragraph '+i+' keeps ordinary writing separate from citations.');await page.keyboard.press('Enter');}
   await page.keyboard.press('Control+s');await editor.locator('p').nth(15).click({position:{x:5,y:5}});await page.keyboard.press('Home');await page.waitForFunction(()=>document.querySelector('#editor .tiptap').editor.state.selection.$from.parent.textContent.startsWith('Generated return paragraph 15')&&window.getSelection()?.anchorOffset===0);const before=await position(),original=await editor.textContent();
   await tool();await page.getByRole('button',{name:'Review citation',exact:true}).press('Enter');await page.locator('[data-reading-group-confirm]').click();await page.waitForFunction(()=>document.querySelector('[data-reading-status]').textContent.startsWith('Reviewed citations'));await page.keyboard.press('Escape');await page.waitForTimeout(100);
   const after=await position();record('keyboard close restores original caret and scroll '+width,after.focused&&after.text===before.text&&after.offset===before.offset&&Math.abs(after.top-before.top)<=1);
   await page.keyboard.insertText('Resume here. ');record('typing resumes in the original paragraph '+width,await editor.locator('p').nth(15).textContent().then(t=>t.startsWith('Resume here. Generated return paragraph 15')));
   await page.keyboard.press('Control+z');record('Undo removes resumed typing before citation '+width,await editor.textContent().then(t=>!t.includes('Resume here.')&&t.includes('PDF passage')));
   await page.keyboard.press('Control+z');record('return restoration adds no Undo step '+width,await editor.textContent()===original);
   await page.keyboard.press('Control+Shift+z');await page.keyboard.press('Control+s');const href=`noted://note/${saved.pdfId}#block=reading-${saved.annotation}`;
   record('Redo restores the original citation '+width,await editor.locator(`a[href="${href}"]`).count()===1);
   await editor.locator(`a[href="${href}"]`).click();await page.waitForFunction(()=>document.querySelector('[data-reading-status]').textContent==='Opened the cited passage.');
   await page.locator('[data-reading-close]').press('Enter');await page.waitForTimeout(100);record('citation closes back to a focused note '+width,(await position()).focused&&!await reader.isVisible());
   await editor.locator('p').nth(15).click({position:{x:5,y:5}});await page.keyboard.press('Home');await page.waitForFunction(()=>document.querySelector('#editor .tiptap').editor.state.selection.$from.parent.textContent.startsWith('Generated return paragraph 15')&&window.getSelection()?.anchorOffset===0);const idle=await position();await tool();await page.keyboard.press('Escape');await page.waitForTimeout(100);const idleAfter=await position();record('opening without mutation preserves the writing position '+width,idle.text===idleAfter.text&&idle.offset===idleAfter.offset&&Math.abs(idle.top-idleAfter.top)<=1&&idleAfter.focused);
   record('narrow document remains bounded '+width,await scroll.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1));
  }
  await page.keyboard.press('Control+s');await page.evaluate(()=>localStorage.setItem('noted-reading-return-smoke',JSON.stringify({syntheticOnly:true,title:document.querySelector('#note-title').value,id:document.querySelector('[data-connect-source]').dataset.connectSource})));
  await tool();await page.getByRole('button',{name:'Open cited note',exact:true}).first().press('Enter');await reader.waitFor({state:'hidden'});await page.waitForTimeout(100);
  record('backlink navigation never restores the old editor',await page.locator('#note-title').inputValue()==='Generated reading notebook'&&(await position()).focused);
  record('no external requests',external.length===0);record('no runtime errors',errors.length===0);return{passed:true,syntheticOnly:true,checks,errors,external};
 }catch(error){return{passed:false,checks,error:String(error),status:await page.locator('[data-reading-status]').textContent(),errors,external};}
}
