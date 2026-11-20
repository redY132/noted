async page=>{
 const expected=await page.evaluate(()=>window.notedCachedFixture);
 const guarded=await page.evaluate(async expected=>{
  if(!window.__TAURI_INTERNALS__||!expected?.workspace||!/noted-simple-ai-[A-Za-z0-9]+[\\/]workspace$/i.test(expected.workspace))return false;
  const norm=s=>String(s).replaceAll('\\','/').replace(/^\/\/\?\//,'').toLowerCase();
  const [s,r,p]=await Promise.all(['workspace_status','subscription_status','agent_access'].map(c=>window.__TAURI_INTERNALS__.invoke(c)));
  const current=document.querySelector('#header-connection-handle button')?.dataset.connectSource,fixture=JSON.parse(localStorage.getItem('noted-sidebar-fixture')||'null');
  return norm(s.path)===norm(expected.workspace)&&r.authentication==='disabled'&&!r.available&&!p.enabled&&!p.allowHosted&&!p.folderIds.length&&fixture?.notes?.includes(current);
 },expected);if(!guarded)throw Error('Exact generated native workspace with disabled runner and sharing required');
 const id=await page.evaluate(async()=>{
  const invoke=window.__TAURI_INTERNALS__.invoke,note=await invoke('create_note',{title:'Generated preset review trial',folderId:null});
  const text=(id,value)=>({type:'paragraph',attrs:{id},content:[{type:'text',text:value}]});
  note.content={type:'doc',content:[{type:'heading',attrs:{id:'preset-heading',level:2},content:[{type:'text',text:'Generated preset section'}]},{type:'paragraph',attrs:{id:'preset-linked'},content:[{type:'text',text:'Café 日本語 🙂 linked words',marks:[{type:'link',attrs:{href:'https://example.invalid/preset'}}]}]},{type:'taskList',attrs:{id:'preset-tasks'},content:[{type:'taskItem',attrs:{id:'preset-task',checked:true},content:[text('preset-task-text','A generated completed task.')]}]},...Array.from({length:16},(_,i)=>text('preset-paragraph-'+i,'Generated paragraph '+i+'. These original words and stable identifiers must survive every preset choice, save, reopen and Undo.'))]};
  await invoke('save_note',{note,expectedRevision:note.revision});const fixture=JSON.parse(localStorage.getItem('noted-sidebar-fixture'));fixture.notes=[...fixture.notes.slice(0,105),note.id];localStorage.setItem('noted-sidebar-fixture',JSON.stringify(fixture));return note.id;
 });
 const checks=[],profiles=[],errors=[],record=(label,ok)=>{if(!ok)throw Error(label);checks.push(label);};page.on('pageerror',e=>errors.push(e.message));
 const editor=page.locator('#editor .tiptap'),dialog=page.getByRole('dialog',{name:'Note presets',exact:true});
 const projection=()=>editor.evaluate(el=>JSON.stringify(el.editor.getJSON()));
 const canonical=value=>JSON.stringify(JSON.parse(value),(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
 const reload=async()=>{await page.reload();await page.evaluate(expected=>window.notedCachedFixture=expected,expected);await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id);};
 const open=async()=>{if(await page.locator('#open-presets').isVisible())await page.locator('#open-presets').click();else{await page.locator('#view-toggle').click();await page.locator('.shell-note-actions summary').click();await page.locator('#shell-action-open-presets').click();}await dialog.waitFor({state:'visible'});};
 const checked=async(keyboard=false)=>{if(keyboard){await page.locator('[data-preset-preview]').focus();await page.keyboard.press('Enter');}else await page.locator('[data-preset-preview]').click();await page.waitForFunction(()=>{const text=document.querySelector('[data-preset-status]').textContent;return text.startsWith('Preview checked.')||document.querySelector('[data-preset-render]').getAttribute('aria-busy')==='false';});if(await page.locator('[data-preset-apply]').isDisabled())throw Error('Real rendered preset rejected: '+await page.locator('[data-preset-status]').textContent());};
 const contrast=()=>dialog.evaluate(root=>{
  const rgb=s=>{const n=s.match(/[\d.]+/g).map(Number);if(s.startsWith('color(srgb '))for(let i=0;i<3;i++)n[i]*=255;return n;},lum=c=>c.slice(0,3).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  const bg=el=>{for(let p=el;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c.length===3||c[3]===1)return c;}return[255,255,255];};
  const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05),card=root.querySelector('input[name=note-preset]:checked').closest('label'),outline=getComputedStyle(card);
  return{text:Math.min(...[...root.querySelectorAll('*')].filter(el=>el.getClientRects().length&&!el.closest('[data-preset-render],:disabled')&&el.textContent.trim()).map(el=>ratio(lum(rgb(getComputedStyle(el).color)),lum(bg(el))))),selection:ratio(lum(rgb(outline.outlineColor)),lum(bg(card))),selectionWidth:parseFloat(outline.outlineWidth)};
 });
 try{
  await page.setViewportSize({width:1280,height:900});await page.emulateMedia({reducedMotion:'reduce'});await reload();
  if(await page.locator('[data-panel-toggle=navigation]').getAttribute('aria-expanded')==='true')await page.locator('[data-panel-toggle=navigation]').click();
  const baseline=await projection(),baselineHTML=await editor.innerHTML(),words=await editor.evaluate(el=>el.editor.state.doc.textContent);
  await open();await page.evaluate(()=>{document.querySelector('[data-preset-preview]').click();document.querySelector('[data-close-preset]').click();});await dialog.waitFor({state:'hidden'});
  record('immediate Close during preview save preserves content and clears the owned view',await projection()===baseline&&await page.locator('[data-preset-render]').evaluate(el=>el.childElementCount===0));
  for(const [name,rule,reason]of [['hidden','visibility:hidden!important','hides authored text'],['clipped','height:1px!important;overflow:hidden!important','clips authored text'],['translucent','opacity:.5!important','makes authored text translucent']]){
   await open();await dialog.locator('input[value=lecture]').check();await page.evaluate(rule=>{const style=document.createElement('style');style.id='generated-preset-negative-style';style.textContent='.tiptap [data-id="preset-linked"]{'+rule+'}';document.head.append(style);},rule);
   await page.locator('[data-preset-preview]').click();await page.waitForFunction(()=>document.querySelector('[data-preset-render]').getAttribute('aria-busy')==='false');
   record(name+' authored text remains rejected by real rendered validation',await page.locator('[data-preset-apply]').isDisabled()&&(await page.locator('[data-preset-status]').textContent()).includes(reason));
   await page.evaluate(()=>document.querySelector('#generated-preset-negative-style').remove());await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});record(name+' rejection preserves exact original content',await projection()===baseline);await reload();
  }
  for(const preset of ['lecture','project','journal']){
   await open();await dialog.locator('input[value='+preset+']').check();await checked(preset==='lecture');record(preset+' real preview leaves original words and content unchanged',await projection()===baseline);
   record(preset+' real checked document is visible and selectable',await page.locator('[data-preset-render]').evaluate(el=>el.textContent.trim()===''&&Boolean(el.querySelector('div')?.firstElementChild?.shadowRoot)&&getComputedStyle(el).userSelect==='text'));
   if(preset==='lecture'){await page.locator('[data-preset-apply]').focus();await page.keyboard.press('Enter');}else await page.locator('[data-preset-apply]').click();await dialog.waitFor({state:'hidden'});const applied=await projection();
   const task=await editor.evaluate(el=>{const tasks=[];el.editor.state.doc.descendants(node=>{if(node.type.name==='taskItem')tasks.push({id:node.attrs.id,checked:node.attrs.checked});});const boxes=[...el.querySelectorAll('li[data-checked=true] input[type=checkbox]')];return{model:tasks.length===1&&tasks[0].id==='preset-task'&&tasks[0].checked===true,visible:boxes.length===1&&boxes[0].checked,label:boxes[0]?.getAttribute('aria-label')};});
   record(preset+' Apply preserves words, links and checked task model plus visible checkbox',await editor.evaluate(el=>el.editor.state.doc.textContent)===words&&await editor.locator('a[href="https://example.invalid/preset"]').count()===1&&task.model&&task.visible);
   record(preset+' task checkbox retains its accessible label',Boolean(task.label));
   await page.keyboard.press('Control+z');record(preset+' Apply has one exact Undo',await projection()===baseline&&await editor.innerHTML()===baselineHTML);
   await page.keyboard.press('Control+Shift+z');record(preset+' Apply has one exact Redo',await projection()===applied);await page.keyboard.press('Control+z');
  }
  await open();await checked();await page.setViewportSize({width:800,height:560});await page.waitForFunction(()=>innerWidth===800);await page.locator('[data-preset-apply]').click();
  record('resized stale preview cannot change the note or close review',await dialog.isVisible()&&await projection()===baseline&&await page.locator('[data-preset-apply]').isDisabled());
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await page.setViewportSize({width:1280,height:900});
  await open();await dialog.locator('input[value=journal]').check();await checked();await page.locator('[data-preset-apply]').click();await page.keyboard.press('Control+s');await page.waitForFunction(()=>document.querySelector('#save-state').textContent.includes('Saved on this device'));
  const beforeReopen=await projection();await reload();const saved=await projection();record('accepted preset preserves the complete native tree and links after save/reopen',canonical(saved)===canonical(beforeReopen)&&await editor.locator('a').count()===1);
  const screenshotRoot=expected.workspace.replace(/[\\/]workspace$/,'/ui-evidence');
  for(const mode of ['light','dark'])for(const [width,height,large]of [[1200,800,false],[800,360,false],[390,840,false],[800,600,true],[390,840,true]]){
   await page.setViewportSize({width:1280,height:900});await page.evaluate(()=>document.documentElement.style.fontSize='');await page.locator('#appearance-toggle').click();await page.locator('#appearance-mode').selectOption(mode);await page.keyboard.press('Escape');
   await page.setViewportSize({width,height});await page.evaluate(large=>document.documentElement.style.fontSize=large?'200%':'',large);await page.emulateMedia({reducedMotion:large?'reduce':'no-preference'});const cancelSelection=await editor.evaluate(el=>JSON.stringify(el.editor.state.selection.toJSON()));await open();await checked();
   const body=dialog.locator('.authoring-dialog-body');await body.focus();await page.keyboard.press('End');
   await page.waitForFunction(()=>{const body=document.querySelector('.presets-dialog .authoring-dialog-body');return body.scrollHeight<=body.clientHeight+1||Math.abs(body.scrollTop-body.scrollHeight+body.clientHeight)<2;});
   await dialog.evaluate(async el=>{const finite=el.getAnimations({subtree:true}).filter(a=>a.playState==='running'&&Number.isFinite(a.effect?.getComputedTiming().endTime));await Promise.all(finite.map(a=>a.finished.catch(()=>{})));});
   const fits=await dialog.evaluate(el=>{const r=el.getBoundingClientRect(),inside=child=>{const b=child.getBoundingClientRect();return b.top>=r.top&&b.bottom<=r.bottom&&b.left>=r.left&&b.right<=r.right;};return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight+1&&document.documentElement.scrollWidth<=innerWidth+1&&[...el.querySelectorAll('button')].every(b=>inside(b)&&b.getBoundingClientRect().height>=44);});
   record(mode+' '+width+' '+height+' '+large+' dialog and persistent actions fit',fits);
   const ratios=await contrast();record(mode+' '+width+' '+height+' '+large+' interface text meets AA',ratios.text>=4.5);record(mode+' '+width+' '+height+' '+large+' selected preset has a visible high-contrast outline',ratios.selection>=3&&ratios.selectionWidth>=2);
   await page.screenshot({path:screenshotRoot+'/presets-'+mode+'-'+width+'-'+height+(large?'-large':'')+'.png'});
   await dialog.locator('input[name=note-preset]:checked').focus();await page.keyboard.press('ArrowRight');record(mode+' '+width+' '+height+' '+large+' radio choice works with keyboard and resets Apply',await page.locator('[data-preset-apply]').isDisabled()&&await dialog.locator('input[name=note-preset]:checked').evaluate(el=>document.activeElement===el));
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});record(mode+' '+width+' '+height+' '+large+' Escape keeps saved content, selection and releases the preview',await projection()===saved&&await editor.evaluate(el=>JSON.stringify(el.editor.state.selection.toJSON()))===cancelSelection&&await page.locator('[data-preset-render]').evaluate(el=>el.childElementCount===0));profiles.push({mode,width,height,large,minimumInterfaceContrast:ratios.text,selectionContrast:ratios.selection});
  }
  await page.evaluate(()=>document.documentElement.style.fontSize='');await page.setViewportSize({width:1280,height:900});record('preset workflow has no uncaught application errors',errors.length===0);
  return{passed:true,native:true,syntheticOnly:true,noModelCalls:true,checks,profiles};
 }catch(error){return{passed:false,native:true,syntheticOnly:true,checks,profiles,errors,error:String(error)};}
}
