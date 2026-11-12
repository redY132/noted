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
 const fixture=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-sidebar-fixture')||'null'));
 const currentId=await page.locator('#header-connection-handle button').getAttribute('data-connect-source');
 if(!fixture?.notes?.includes(currentId))throw Error('Generated explorer note required');
 const id=await page.evaluate(async()=>{
  const invoke=window.__TAURI_INTERNALS__?.invoke,api=invoke?null:(await import('/src/api.ts')).api;
  const note=invoke?await invoke('create_note',{title:'Synthetic writing customization trial',folderId:null}):await api.createNote('Synthetic writing customization trial',null);
  note.content={type:'doc',content:[{type:'paragraph',attrs:{id:'writing-color-trial'},content:[{type:'text',text:'Synthetic editable words for custom color and writing-width checks.'}]},{type:'paragraph',attrs:{id:'writing-second-paragraph'},content:[{type:'text',text:'A second generated paragraph preserves its words and reading order.'}]}]};
  if(invoke)await invoke('save_note',{note,expectedRevision:note.revision});else await api.save(note,note.revision);
  const fixture=JSON.parse(localStorage.getItem('noted-sidebar-fixture'));fixture.notes=[...fixture.notes.slice(0,105),note.id];localStorage.setItem('noted-sidebar-fixture',JSON.stringify(fixture));return note.id;
 });
 await page.reload();if(native)await page.evaluate(expected=>window.notedCachedFixture=expected,expected);
 await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id);
 const load=()=>page.evaluate(async id=>window.__TAURI_INTERNALS__?window.__TAURI_INTERNALS__.invoke('load_note',{id}):(await import('/src/api.ts')).api.load(id),id);
 const checks=[],profiles=[],errors=[],record=(label,condition)=>{if(!condition)throw Error(label);checks.push(label);};page.on('pageerror',e=>errors.push(e.message));
 const interfaceContrast=async dialog=>dialog.evaluate(root=>{
  const rgb=s=>{const values=s.match(/[\d.]+/g).map(Number);if(s.startsWith('color(srgb '))for(let i=0;i<3;i++)values[i]*=255;return values;};
  const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  const background=el=>{for(let p=el;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c.length===3||c[3]===1)return c;}return[255,255,255];};
  return Math.min(...[...root.querySelectorAll('*')].filter(el=>el.getClientRects().length&&!el.closest('[data-color-sample],:disabled')&&(el.textContent.trim()||el.matches('input,select'))).map(el=>{const a=lum(rgb(getComputedStyle(el).color)),b=lum(background(el));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);}));
 });
 const pinnedActions=async dialog=>{
  const body=dialog.locator('.authoring-dialog-body'),before=await page.locator('.document-scroll').evaluate(el=>({top:el.scrollTop,left:el.scrollLeft}));await body.focus();await page.keyboard.press('End');
  const id=await dialog.getAttribute('id');await page.waitForFunction(id=>{const el=document.querySelector('#'+id+' .authoring-dialog-body');return el.scrollHeight<=el.clientHeight+1||Math.abs(el.scrollTop-(el.scrollHeight-el.clientHeight))<2;},id);
  const scrollable=await body.evaluate(el=>el.scrollHeight>el.clientHeight+1),scrolled=await body.evaluate(el=>el.scrollTop>0),fields=await body.locator('input:not(:disabled),select:not(:disabled),button:not(:disabled)').count();
  for(let i=0;i<fields;i++){
   await page.keyboard.press('Tab');await page.waitForFunction(id=>{const body=document.querySelector('#'+id+' .authoring-dialog-body'),focus=document.activeElement,rect=focus.getBoundingClientRect(),area=body.getBoundingClientRect();return body.contains(focus)&&focus.matches('input,select,button')&&rect.top>=area.top-1&&rect.bottom<=area.bottom+1;},id);
  }
  return dialog.evaluate((el,{before,scrollable,scrolled})=>{
   const bounds=el.getBoundingClientRect(),body=el.querySelector('.authoring-dialog-body'),area=body.getBoundingClientRect(),focus=document.activeElement,rect=focus.getBoundingClientRect(),documentScroll=document.querySelector('.document-scroll');
   const visible=[...el.querySelectorAll('header,footer,[role=status]')].every(node=>{const r=node.getBoundingClientRect();return r.top>=bounds.top&&r.bottom<=bounds.bottom;});
   return{visible,scrollable,keyboardScrolled:!scrollable||scrolled,focusedFieldVisible:body.contains(focus)&&rect.top>=area.top-1&&rect.bottom<=area.bottom+1,documentStable:documentScroll.scrollTop===before.top&&documentScroll.scrollLeft===before.left};
  },{before,scrollable,scrolled});
 };
 const actionsPass=value=>value.visible&&value.keyboardScrolled&&value.focusedFieldVisible&&value.documentStable;
 try{
 await page.setViewportSize({width:1400,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 if(await page.locator('[data-panel-toggle=navigation]').getAttribute('aria-expanded')==='true')await page.locator('[data-panel-toggle=navigation]').click();
 await page.locator('#view-toggle').click();await page.locator('[data-panel-choice=formatting]').check();await page.keyboard.press('Escape');
 const editor=page.locator('#editor .tiptap'),dialog=page.locator('#text-color-dialog');
 const original=await editor.innerHTML();await editor.focus();await page.keyboard.press('Control+a');
 await page.locator('#custom-color-open').click();await page.locator('#custom-color-value').fill('#abc');await page.locator('#custom-color-value').dispatchEvent('input');
 record('live color preview does not edit the document',await editor.innerHTML()===original);
 record('short hex synchronizes the native picker',await page.locator('#custom-color-picker').inputValue()==='#aabbcc');
 await page.locator('#custom-color-picker').evaluate(el=>{el.value='#2468ac';el.dispatchEvent(new Event('input',{bubbles:true}));});
 record('native color-input events update hex and preserve the document',await page.locator('#custom-color-value').inputValue()==='#2468ac'&&await editor.innerHTML()===original);
 await page.locator('[data-color-close]').click();await dialog.waitFor({state:'hidden'});
 record('Cancel preserves content and restores its control',await editor.innerHTML()===original&&await page.locator('#custom-color-open').evaluate(el=>el===document.activeElement));
 await page.locator('#custom-color-open').click();await page.locator('#custom-color-value').fill('oops');await page.locator('#custom-color-value').dispatchEvent('input');
 record('invalid colors cannot apply',await page.locator('[data-color-apply]').isDisabled());
 await page.locator('#custom-color-value').fill('#13579b');await page.locator('#custom-color-value').dispatchEvent('input');
 await page.keyboard.press('Enter');await dialog.waitFor({state:'hidden'});
 const colored=await editor.innerHTML();record('custom color formats the chosen text',colored!==original&&await editor.locator('span[style*="color"]').count()>0);
 await page.keyboard.press('Control+z');record('custom color Undo restores the full projection',await editor.innerHTML()===original);
 await page.keyboard.press('Control+Shift+z');record('custom color Redo restores the full projection',await editor.innerHTML()===colored);
 await page.locator('#paragraph-typography-open').click();
 await page.locator('[data-typography=fontSize]').fill('22');await page.locator('[data-typography=fontSize]').dispatchEvent('input');
 await page.locator('[data-paragraph-background]').selectOption('custom');await page.locator('[data-background-hex]').fill('#efe');await page.locator('[data-background-hex]').dispatchEvent('input');
 record('paragraph example preview leaves note content untouched',await editor.innerHTML()===colored);
 await page.locator('[data-typography-close]').click();await page.locator('#paragraph-typography-dialog').waitFor({state:'hidden'});
 record('canceling paragraph appearance preserves existing formatting',await editor.innerHTML()===colored);
 await page.locator('#paragraph-typography-open').click();await page.locator('[data-typography=fontSize]').fill('999');await page.locator('[data-typography=fontSize]').dispatchEvent('input');
 record('invalid paragraph typography cannot apply',await page.locator('[data-typography-apply]').isDisabled());
 await page.locator('[data-typography=fontSize]').fill('22');await page.locator('[data-typography=fontFamily]').selectOption('serif');
 await page.locator('[data-paragraph-background]').selectOption('custom');await page.locator('[data-background-hex]').fill('invalid');await page.locator('[data-background-hex]').dispatchEvent('input');
 record('invalid background cannot apply or change note content',await page.locator('[data-typography-apply]').isDisabled()&&await editor.innerHTML()===colored);
 await page.locator('[data-background-hex]').fill('#fff2a5');await page.locator('[data-background-hex]').dispatchEvent('input');
 await page.locator('[data-typography=lineHeight]').fill('1.9');await page.locator('[data-typography=spacing]').fill('18');await page.locator('[data-typography=spacing]').dispatchEvent('input');
 await page.locator('[data-typography-apply]').click();await page.locator('#paragraph-typography-dialog').waitFor({state:'hidden'});
 const styled=await editor.innerHTML();record('manual paragraph appearance changes existing validated attributes',styled!==colored&&await editor.locator('[data-schema-style]').count()>0);
 record('paragraph background applies to selected paragraphs without changing inline color',await editor.locator('[data-note-background="#fff2a5"]').count()===2&&await editor.locator('span[style*="color"]').count()>0);
 await editor.focus();await page.keyboard.press('Control+z');record('paragraph appearance Undo restores the exact projection',await editor.innerHTML()===colored);
 await page.keyboard.press('Control+Shift+z');record('paragraph appearance Redo restores the exact projection',await editor.innerHTML()===styled);
 await page.locator('#paragraph-typography-open').click();await page.locator('[data-paragraph-background]').selectOption('inherit');await page.locator('[data-typography-apply]').click();await page.locator('#paragraph-typography-dialog').waitFor({state:'hidden'});
 const inheritedBackground=await editor.innerHTML();record('Use document background preserves typography and inline color',await editor.locator('[data-note-background]').count()===0&&await editor.locator('[data-schema-style]').count()===2&&await editor.locator('span[style*="color"]').count()>0);
 await editor.focus();await page.keyboard.press('Control+z');record('background reset Undo restores the exact projection',await editor.innerHTML()===styled);
 await page.keyboard.press('Control+Shift+z');record('background reset Redo restores the exact projection',await editor.innerHTML()===inheritedBackground);await page.keyboard.press('Control+z');
 await page.locator('#paragraph-typography-open').click();await page.locator('[data-typography-reset]').click();await page.locator('#paragraph-typography-dialog').waitFor({state:'hidden'});
 record('Use inherited typography retains paragraph backgrounds and inline colors',await editor.locator('[data-note-background="#fff2a5"]').count()===2&&await editor.locator('[data-schema-style]').count()===0&&await editor.locator('span[style*="color"]').count()>0);
 await editor.focus();await page.keyboard.press('Control+z');record('typography reset Undo restores the exact projection',await editor.innerHTML()===styled);
 const originalWords=await editor.textContent();await editor.focus();await page.keyboard.press('Control+a');
 await page.locator('#table-action').selectOption('customTable');await page.locator('#table-start-rows').fill('4');await page.locator('#table-start-rows').dispatchEvent('input');
 record('custom table preview leaves existing prose unchanged',await editor.innerHTML()===styled);
 await page.locator('[data-table-close]').click();await page.locator('#table-insert-dialog').waitFor({state:'hidden'});
 record('canceling table insertion preserves the document',await editor.innerHTML()===styled);
 await page.locator('#table-action').selectOption('customTable');await page.locator('#table-start-rows').fill('0');await page.locator('#table-start-rows').dispatchEvent('input');
 record('invalid table sizes cannot apply',await page.locator('[data-start-table-apply]').isDisabled());
 await page.locator('#table-start-rows').fill('4');await page.locator('#table-start-columns').fill('2');await page.locator('#table-start-header').uncheck();await page.locator('#table-start-rows').dispatchEvent('input');
 await page.locator('[data-start-table-apply]').click();await page.locator('#table-insert-dialog').waitFor({state:'hidden'});
 record('custom table preserves selected prose and uses the chosen size/header',await editor.textContent()===originalWords&&await editor.locator('table tr').count()===4&&await editor.locator('table td').count()===8&&await editor.locator('table th').count()===0);
 await editor.focus();await page.keyboard.press('Tab');
 record('inserted table retains keyboard cell navigation',await page.evaluate(()=>{const cell=getSelection()?.anchorNode?.parentElement?.closest('td');return cell&&[...document.querySelectorAll('#editor table td')].indexOf(cell)===1;}));
 await page.keyboard.press('Shift+Tab');
 record('Shift Tab returns to the first table cell',await page.evaluate(()=>{const cell=getSelection()?.anchorNode?.parentElement?.closest('td');return cell&&[...document.querySelectorAll('#editor table td')].indexOf(cell)===0;}));
 const customized=await editor.innerHTML();await editor.focus();await page.keyboard.press('Control+z');record('table insertion Undo restores the full projection',await editor.innerHTML()===styled);
 await page.keyboard.press('Control+Shift+z');record('table insertion Redo restores the full projection',await editor.innerHTML()===customized);
 await page.keyboard.press('Control+s');await page.waitForFunction(async id=>{
  const note=window.__TAURI_INTERNALS__?await window.__TAURI_INTERNALS__.invoke('load_note',{id}):await(await import('/src/api.ts')).api.load(id);
  return JSON.stringify(note.content).includes('#13579b')&&JSON.stringify(note.content).includes('"fontSize":22')&&JSON.stringify(note.content).includes('"type":"table"');
 },id);
 const saved=await load();
 await page.locator('#appearance-toggle').click();await page.locator('#writing-width').selectOption('comfortable');await page.keyboard.press('Escape');
 record('comfortable width centers the existing document',await page.locator('.workspace .document').evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return r.width<=760.5&&r.width>700&&Math.abs((r.left-p.left)-(p.right-r.right))<2;}));
 record('width changes preserve document content and editor selection',await editor.innerHTML()===customized);
 await page.reload();if(native)await page.evaluate(expected=>window.notedCachedFixture=expected,expected);
 await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id);
 record('custom color persists after native save and reopen',JSON.stringify((await load()).content)===JSON.stringify(saved.content)&&await editor.locator('span[style*="color"]').count()>0);
 record('paragraph typography persists after native save and reopen',await editor.locator('[data-schema-style]').evaluateAll(els=>els.some(el=>JSON.parse(el.getAttribute('data-schema-style')).fontSize===22)));
 record('paragraph backgrounds persist after native save and reopen',await editor.locator('[data-note-background="#fff2a5"]').count()===2);
 record('custom table structure persists after native save and reopen',await editor.locator('table tr').count()===4&&await editor.locator('table td').count()===8);
 record('writing width persists after reopening the profile',await page.locator('#writing-width').inputValue()==='comfortable');
 const screenshotRoot=native?expected.workspace.replace(/[\\/]workspace$/,'/ui-evidence'):'output/playwright';
 for(const mode of ['light','dark']){
  await page.locator('#appearance-toggle').click();await page.locator('#appearance-mode').selectOption(mode);await page.keyboard.press('Escape');
  for(const [width,height,large]of [[1200,800,false],[800,560,false],[390,840,false],[800,600,true],[800,360,false],[390,840,true]]){
   await page.setViewportSize({width,height});await page.evaluate(large=>document.documentElement.style.fontSize=large?'200%':'',large);
   await page.locator('#view-toggle').click();await page.locator('[data-panel-choice=formatting]').check();await page.keyboard.press('Escape');
   await page.locator('#custom-color-open').click();await dialog.waitFor({state:'visible'});
   const measured=await dialog.evaluate(el=>{const r=el.getBoundingClientRect(),body=el.querySelector('.authoring-dialog-body');return{fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight+.5,scrollable:body.scrollHeight>body.clientHeight,minimumControlHeight:Math.min(...[...el.querySelectorAll('button,input')].map(e=>e.getBoundingClientRect().height)),overflow:document.documentElement.scrollWidth>innerWidth+1};});
   const minimumInterfaceContrast=await interfaceContrast(dialog);
   const profile={mode,width,height,large,...measured,minimumInterfaceContrast};profiles.push(profile);record(mode+' '+width+' '+height+' custom color fits, scrolls and keeps native targets',measured.fits&&!measured.overflow&&measured.minimumControlHeight>=44);
   record(mode+' '+width+' '+height+' color dialog interface text meets AA',minimumInterfaceContrast>=4.5);
   profile.colorActions=await pinnedActions(dialog);record(mode+' '+width+' '+height+' color actions stay visible with local keyboard scrolling',actionsPass(profile.colorActions));
   await page.screenshot({path:screenshotRoot+'/custom-color-'+mode+'-'+width+'-'+height+(large?'-large':'')+'.png'});
   await page.keyboard.press('Tab');record(mode+' '+width+' '+height+' keyboard focus stays in the color dialog',await dialog.evaluate(el=>el.contains(document.activeElement)));
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   await page.locator('#paragraph-typography-open').click();const typography=page.locator('#paragraph-typography-dialog');await typography.waitFor({state:'visible'});
   await page.locator('[data-paragraph-background]').selectOption('custom');await page.locator('[data-background-hex]').fill('#fff2a5');await page.locator('[data-background-hex]').dispatchEvent('input');
   record(mode+' '+width+' '+height+' paragraph appearance fits and keeps 44px controls',await typography.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight+.5&&[...el.querySelectorAll('button,input,select')].every(e=>e.getBoundingClientRect().height>=44);}));
   record(mode+' '+width+' '+height+' paragraph dialog interface text meets AA',await interfaceContrast(typography)>=4.5);
   profile.paragraphActions=await pinnedActions(typography);record(mode+' '+width+' '+height+' paragraph actions stay visible with local keyboard scrolling',actionsPass(profile.paragraphActions));
   await page.screenshot({path:screenshotRoot+'/paragraph-appearance-'+mode+'-'+width+'-'+height+(large?'-large':'')+'.png'});
   await page.keyboard.press('Escape');await typography.waitFor({state:'hidden'});
   await page.locator('#table-action').selectOption('customTable');const tableDialog=page.locator('#table-insert-dialog');await tableDialog.waitFor({state:'visible'});
   record(mode+' '+width+' '+height+' table dialog fits and keeps accessible targets',await tableDialog.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight+.5&&[...el.querySelectorAll('button,input:not([type=checkbox]),label.table-header-choice')].every(e=>e.getBoundingClientRect().height>=44);}));
   record(mode+' '+width+' '+height+' table dialog interface text meets AA',await interfaceContrast(tableDialog)>=4.5);
   profile.tableActions=await pinnedActions(tableDialog);record(mode+' '+width+' '+height+' table actions stay visible with local keyboard scrolling',actionsPass(profile.tableActions));
   await page.screenshot({path:screenshotRoot+'/custom-table-'+mode+'-'+width+'-'+height+(large?'-large':'')+'.png'});
   await page.keyboard.press('Escape');await tableDialog.waitFor({state:'hidden'});
  }
 }
 await page.evaluate(()=>document.documentElement.style.fontSize='');await page.setViewportSize({width:1400,height:900});
 await page.locator('#appearance-toggle').click();await page.locator('#reset-appearance').click();
 record('Reset appearance restores full writing width',await page.locator('#writing-width').inputValue()==='full');await page.keyboard.press('Escape');
 record('writing preferences never rewrite the saved note',JSON.stringify((await load()).content)===JSON.stringify(saved.content));
 const freeId=await page.evaluate(async()=>{
  const invoke=window.__TAURI_INTERNALS__?.invoke,api=invoke?null:(await import('/src/api.ts')).api;
  const note=invoke?await invoke('create_note',{title:'Synthetic writing-width free canvas',folderId:null}):await api.createNote('Synthetic writing-width free canvas',null);
  note.content={type:'doc',content:[{type:'paragraph',attrs:{id:'width-intro'},content:[{type:'text',text:'Synthetic free canvas width test.'}]},{type:'notePanel',attrs:{id:'width-panel',width:640,placement:'free',x:1100,y:90,z:1},content:[{type:'paragraph',attrs:{id:'width-panel-text'},content:[{type:'text',text:'This generated panel must remain reachable.'}]}]}]};
  if(invoke)await invoke('save_note',{note,expectedRevision:note.revision});else await api.save(note,note.revision);
  const fixture=JSON.parse(localStorage.getItem('noted-sidebar-fixture'));fixture.notes=[...fixture.notes.slice(0,106),note.id];localStorage.setItem('noted-sidebar-fixture',JSON.stringify(fixture));return note.id;
 });
 await page.reload();if(native)await page.evaluate(expected=>window.notedCachedFixture=expected,expected);
 await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,freeId);
 await page.locator('#appearance-toggle').click();await page.locator('#writing-width').selectOption('narrow');await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.querySelector('#editor [data-placement=free]'));
 const reachable=await page.locator('.document-scroll').evaluate(el=>{el.scrollLeft=el.scrollWidth;return el.scrollLeft>0;});
 record('narrow writing width preserves horizontal access to free-placement content',reachable);
 await page.locator('.document-scroll').evaluate(el=>el.scrollLeft=0);
 await page.locator('#appearance-toggle').click();await page.locator('#reset-appearance').click();await page.keyboard.press('Escape');
 const clearId=await page.evaluate(async()=>{
  const invoke=window.__TAURI_INTERNALS__?.invoke,api=invoke?null:(await import('/src/api.ts')).api,fixture=JSON.parse(localStorage.getItem('noted-sidebar-fixture'));
  const note=invoke?await invoke('create_note',{title:'Synthetic link-preserving formatting',folderId:null}):await api.createNote('Synthetic link-preserving formatting',null);
  note.content={type:'doc',content:[{type:'paragraph',attrs:{id:'clear-links',indent:2,schemaStyle:{fontSize:20}},content:[{type:'text',text:'Synthetic web link',marks:[{type:'bold'},{type:'textStyle',attrs:{color:'#13579b'}},{type:'link',attrs:{href:'https://example.invalid/synthetic'}}]},{type:'text',text:' and '},{type:'text',text:'Synthetic note link',marks:[{type:'italic'},{type:'link',attrs:{href:'noted://note/'+fixture.notes[0]}}]}]}]};
  if(invoke)await invoke('save_note',{note,expectedRevision:note.revision});else await api.save(note,note.revision);
  fixture.notes=[...fixture.notes.slice(0,107),note.id];localStorage.setItem('noted-sidebar-fixture',JSON.stringify(fixture));return note.id;
 });
 await page.reload();if(native)await page.evaluate(expected=>window.notedCachedFixture=expected,expected);
 await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,clearId);
 await editor.focus();await page.keyboard.press('Control+a');const beforeClear=await editor.innerHTML(),linkTargets=await editor.locator('a').evaluateAll(els=>els.map(el=>el.getAttribute('href')));
 await page.locator('[data-edit=clear]').focus();await page.keyboard.press('Enter');const cleared=await editor.innerHTML();
 record('keyboard Clear returns focus to note content',await editor.evaluate(el=>el===document.activeElement));
 record('Clear text formatting preserves web and note destinations',JSON.stringify(await editor.locator('a').evaluateAll(els=>els.map(el=>el.getAttribute('href'))))===JSON.stringify(linkTargets)&&linkTargets.length===2);
 record('Clear removes inline appearance while retaining block typography and indent',await editor.locator('strong,em,span[style*="color"]').count()===0&&await editor.locator('[data-indent="2"]').count()===1&&await editor.locator('[data-schema-style]').count()===1);
 record('link-only text leaves Clear unavailable and Unlink explicit',await page.locator('[data-edit=clear]').isDisabled());
 await editor.focus();await page.keyboard.press('Control+z');record('Clear has one exact Undo step',await editor.innerHTML()===beforeClear);
 await page.keyboard.press('Control+Shift+z');record('Clear has one exact Redo step',await editor.innerHTML()===cleared);
 await page.keyboard.press('Control+s');await page.waitForFunction(()=>document.querySelector('#save-state').textContent.includes('Saved on this device'));
 await page.reload();if(native)await page.evaluate(expected=>window.notedCachedFixture=expected,expected);
 await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,clearId);
 record('link-preserving Clear persists after save and reopen',JSON.stringify(await editor.locator('a').evaluateAll(els=>els.map(el=>el.getAttribute('href'))))===JSON.stringify(linkTargets)&&await editor.innerHTML()===cleared);
 await editor.focus();await page.keyboard.press('Control+Home');await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>!document.querySelector('[data-edit=unlink]').disabled);record('Unlink remains available at the retained link',await page.locator('[data-edit=unlink]').isEnabled());
 await page.locator('[data-edit=unlink]').click();record('explicit Unlink removes only the chosen destination',await editor.locator('a').count()===1);
 await editor.focus();await page.keyboard.press('Control+z');record('Unlink Undo restores the original destinations',await editor.innerHTML()===cleared);await page.keyboard.press('Control+s');
 record('no uncaught rendering errors',errors.length===0);
 return{passed:true,native,syntheticOnly:true,noGenerationRequested:true,checks,profiles,errors};
 }catch(error){return{passed:false,native,syntheticOnly:true,checks,profiles,errors,error:String(error)};}
}
