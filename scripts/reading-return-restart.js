async page=>{
 if(!page.url().startsWith('http://127.0.0.1:19421/')||!await page.evaluate(()=>window.readingTestFixture?.syntheticOnly&&!window.__TAURI_INTERNALS__))throw Error('Generated headless restart fixture required');
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-reading-return-smoke'))),reading=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-reading-smoke')));
 if(!state?.syntheticOnly||!state.id||!reading?.syntheticOnly)throw Error('Completed generated return workflow required');
 const checks=[],errors=[],record=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};page.on('pageerror',e=>errors.push(e.message));
 await page.context().route('**/*',route=>{const u=route.request().url();return u.startsWith('http://127.0.0.1:19421/')||u.startsWith('data:')||u.startsWith('blob:')?route.continue():route.abort();});
 const editor=page.locator('#editor .tiptap'),open=async(title,id)=>{await page.keyboard.press('Control+p');await page.locator('#quick-open-search').fill(title);await page.locator(`[data-quick-note="${id}"]`).press('Enter');await page.locator('.quick-open-dialog').waitFor({state:'hidden'});};
 try{
  await page.setViewportSize({width:390,height:800});await open(state.title,state.id);
  record('restart preserves ordinary text and the appended citation',await editor.textContent().then(t=>t.includes('Generated return paragraph 34')&&t.includes('PDF passage')&&!t.includes('Resume here.')));
  await editor.locator('p').nth(15).click({position:{x:5,y:5}});await page.keyboard.press('Home');await page.waitForFunction(()=>document.querySelector('#editor .tiptap').editor.state.selection.$from.parent.textContent.startsWith('Generated return paragraph 15')&&window.getSelection()?.anchorOffset===0);
  const top=await page.locator('.document-scroll').evaluate(el=>el.scrollTop);
  await page.keyboard.press('Control+Shift+p');await page.locator('#toolbox-search').fill('Reading and annotations');await page.locator('[data-tool=open-reading] .toolbox-run').press('Enter');await page.locator('[data-reading-sources]').selectOption(reading.pdfId);await page.waitForFunction(()=>document.querySelector('[data-reading-status]').textContent.startsWith('Select passage text'));
  record('restart preserves saved annotation and citation backlinks',await page.locator('[data-reading-annotations]').textContent().then(t=>t.includes('Edited generated comment.')&&t.includes('Open cited note')));
  await page.keyboard.press('Escape');await page.waitForTimeout(100);
  record('new return context works after browser process restart',await page.evaluate(()=>window.getSelection()?.anchorNode?.textContent.startsWith('Generated return paragraph 15')&&window.getSelection()?.anchorOffset===0&&!!document.activeElement?.closest('#editor'))&&Math.abs(await page.locator('.document-scroll').evaluate(el=>el.scrollTop)-top)<=1);
  await page.keyboard.insertText('Restart resume. ');await page.keyboard.press('Control+s');await open('Generated reading notebook',reading.notebook);await open(state.title,state.id);
  record('resumed writing saves and reopens in the correct paragraph',await editor.locator('p').nth(15).textContent().then(t=>t.startsWith('Restart resume. Generated return paragraph 15')));
  const href=`noted://note/${reading.pdfId}#block=reading-${reading.annotation}`;await editor.locator(`a[href="${href}"]`).click();await page.waitForFunction(()=>document.querySelector('[data-reading-status]').textContent==='Opened the cited passage.');
  record('saved citation retains its exact source anchor after restart',await page.locator('[data-reading-quote]').textContent()==='PDF passage');await page.keyboard.press('Escape');
  record('no runtime errors',errors.length===0);return{passed:true,syntheticOnly:true,checks,errors};
 }catch(error){return{passed:false,checks,error:String(error),errors};}
}
