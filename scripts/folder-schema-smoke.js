async page => {
 const expected=await page.evaluate(()=>window.notedCachedFixture?.workspace);
 const invoke=(command,args={})=>page.evaluate(({command,args})=>window.__TAURI_INTERNALS__.invoke(command,args),{command,args});
 if(!expected||!/noted-simple-ai-[A-Za-z0-9]+[\\/]workspace$/i.test(expected))throw Error('Exact generated workspace required');
 const normalize=value=>String(value).replaceAll('\\','/').replace(/^\/\/\?\//,'').toLowerCase();
 const [workspace,runner,access]=await Promise.all([invoke('workspace_status'),invoke('subscription_status'),invoke('agent_access')]);
 if(normalize(workspace.path)!==normalize(expected)||runner.authentication!=='disabled'||runner.available||access.enabled||access.allowHosted||access.folderIds.length)throw Error('Disabled generated native fixture required');
 const checks=[],profiles=[],errors=[],record=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);},onError=error=>errors.push(error.message);page.on('pageerror',onError);
 const dialog=page.locator('dialog[aria-label="Note schemas"]'),editor=page.locator('#editor .tiptap');
 const content=()=>editor.evaluate(el=>JSON.stringify(el.editor.getJSON(),(_key,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value));
 const save=async()=>{await page.keyboard.press('Control+s');await page.waitForFunction(()=>document.querySelector('#save-state').textContent.includes('Saved'));};
 const open=async title=>{await page.keyboard.press('Control+p');await page.locator('#quick-open-search').fill(title);await page.waitForFunction(()=>document.querySelectorAll('[data-quick-note]').length===1&&!document.querySelector('[data-quick-results]').hasAttribute('aria-busy'));await page.locator('#quick-open-search').focus();await page.keyboard.press('Enter');await page.locator('#quick-open-host dialog').waitFor({state:'hidden'});};
 const tool=async(id,query)=>{await page.keyboard.press('Control+Shift+p');await page.locator('#toolbox-search').fill(query);await page.locator(`[data-tool="${id}"] .toolbox-run`).click();};
 let fixture=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-folder-schema-fixture')||'null'));
 try{
  if(!fixture){
   fixture=await page.evaluate(async()=>{
    const call=window.__TAURI_INTERNALS__.invoke,token=Date.now().toString(36),a=await call('create_folder',{name:'Generated compact guidance '+token,parentId:null}),b=await call('create_folder',{name:'Generated outline guidance '+token,parentId:null}),child=await call('create_folder',{name:'Generated no inheritance '+token,parentId:a.id});
    const note=await call('create_note',{title:'Generated free research '+token,folderId:a.id});note.content={type:'doc',content:[{type:'paragraph',attrs:{id:crypto.randomUUID()},content:[{type:'text',text:'Generated free-placement research without a required Summary section.'}]},{type:'paragraph',attrs:{id:crypto.randomUUID()},content:[{type:'text',text:'Keep this authored thought and its reading order.'}]}]};await call('save_note',{note,expectedRevision:note.revision});
    const value={syntheticOnly:true,a,b,child,note:note.id,title:note.title};localStorage.setItem('noted-folder-schema-fixture',JSON.stringify(value));return value;
   });
   await page.reload();await page.waitForFunction(()=>document.querySelector('#header-connection-handle button'));await open(fixture.title);
   await tool('schemas','Schemas and layout');await page.locator('[data-schema-version]').selectOption('free-placement@1');await page.locator('[data-schema-pin]').click();await page.waitForFunction(()=>document.querySelector('[data-schema-status]').textContent.startsWith('Version selected'));
   await page.locator('[data-schema-preview]').click();await page.waitForFunction(()=>!document.querySelector('[data-schema-apply]').disabled);await page.locator('[data-schema-apply]').click();await page.waitForFunction(()=>document.querySelector('[data-schema-status]').textContent.startsWith('Applied to'));await page.keyboard.press('Escape');await save();
   fixture.baseline=await content();fixture.document=(await invoke('load_note',{id:fixture.note})).document;
   await page.evaluate(value=>localStorage.setItem('noted-folder-schema-fixture',JSON.stringify(value)),fixture);
  }else{record('existing fixture is explicitly synthetic',fixture.syntheticOnly&&!!fixture.baseline);await open(fixture.title);}
  await page.locator('#view-toggle').click();await page.locator('[data-panel-choice=details]').setChecked(true);await page.keyboard.press('Escape');
  const baseline=JSON.stringify(JSON.parse(fixture.baseline),(_key,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value);
  for(const [width,height,theme,motion] of [[1280,900,'dark','no-preference'],[390,640,'dark','reduce'],[800,600,'light','reduce']]){
   await page.setViewportSize({width,height});await page.emulateMedia({reducedMotion:motion});await page.locator('#appearance-toggle').click();await page.locator('#appearance-mode').selectOption(theme);await page.keyboard.press('Escape');
   await tool('manage-folders','Manage folders');await page.locator('[data-folder-picker]').selectOption(fixture.a.id);await page.locator('[data-folder-schema]').selectOption('compact@1');await page.locator('[data-library="folders"] [data-library-close]').click();
   record('cancel does not save folder guidance '+width,!(await invoke('list_folders')).find(f=>f.id===fixture.a.id).schemaReference||fixture.configured);
   await tool('manage-folders','Manage folders');await page.locator('[data-folder-picker]').selectOption(fixture.a.id);await page.locator('[data-folder-schema]').selectOption('compact@1');await page.locator('[data-folder-save]').click();await page.locator('[data-library="folders"]').waitFor({state:'hidden'});
   await tool('manage-folders','Manage folders');await page.locator('[data-folder-picker]').selectOption(fixture.b.id);await page.locator('[data-folder-schema]').selectOption('outline@1');await page.locator('[data-folder-save]').click();await page.locator('[data-library="folders"]').waitFor({state:'hidden'});fixture.configured=true;
   const savedFolders=await invoke('list_folders');record('folder selections persist exact versions '+width,savedFolders.find(f=>f.id===fixture.a.id).schemaReference.id==='compact'&&savedFolders.find(f=>f.id===fixture.b.id).schemaReference.id==='outline');
   for(const [folder,schema] of [[fixture.a,'compact'],[fixture.b,'outline'],[fixture.child,null]]){
    await page.locator('#note-folder').selectOption(folder.id);await save();await tool('schemas','Schemas and layout');
    record('folder move preserves explicit note schema '+width+' '+folder.id,await page.locator('[data-schema-version]').inputValue()==='free-placement@1'&&await content()===baseline);
    const status=await page.locator('[data-schema-folder-status]').textContent();record('local guidance follows exact folder '+width+' '+folder.id,status.includes(folder.name)&&(schema?status.includes(schema==='compact'?'Compact':'Outline'):status.includes('no folder schema')));
    if(schema){await page.locator('[data-schema-folder-review]').focus();await page.keyboard.press('Enter');record('review names differences without changing placement '+width+' '+schema,(await page.locator('[data-schema-review-status]').textContent()).includes('Reviewing without changing')&&await page.locator('[data-schema-review-issues] li').count()>0&&await content()===baseline);}
    else record('child does not silently inherit guidance '+width,await page.locator('[data-schema-folder-review]').isHidden());
    record('example remains below authoring controls '+width+' '+folder.id,await page.locator('.schema-example').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('[data-schema-preview]'))&Node.DOCUMENT_POSITION_PRECEDING)));
    record('schema dialog stays inside viewport '+width+' '+folder.id,await dialog.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth+1;}));
    if(schema==='compact'){
     await page.locator('[data-schema-preview]').click();await page.waitForFunction(()=>!document.querySelector('[data-schema-apply]').disabled);record('rendered preview keeps original draft '+width,await content()===baseline&&await page.locator('[data-schema-preview-content]').evaluate(el=>!!el.firstElementChild?.shadowRoot));
     await page.locator('[data-schema-apply]').click();await page.waitForFunction(()=>document.querySelector('[data-schema-status]').textContent.startsWith('Applied to'));const applied=await content();record('explicit Apply changes presentation '+width,applied!==baseline);
     await page.keyboard.press('Escape');await editor.focus();await page.keyboard.press('Control+z');await page.waitForFunction(value=>JSON.stringify(document.querySelector('#editor .tiptap').editor.getJSON(),(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)===value,baseline);await save();record('Undo restores exact free-placement content '+width,await content()===baseline);
     await tool('schemas','Schemas and layout');await page.locator('[data-schema-folder-review]').click();
    }
    if(schema==='outline'&&theme==='dark'){await page.screenshot({path:expected.replace(/[\\/]workspace$/,'/ui-evidence')+'/folder-schema-'+width+'.png'});}
    await page.keyboard.press('Escape');record('Escape restores writing focus '+width+' '+folder.id,await editor.evaluate(el=>el===document.activeElement));
   }
   profiles.push({width,height,theme,motion,placementPreserved:true});
  }
  await page.locator('#note-folder').selectOption(fixture.b.id);await save();fixture.configured=true;await page.evaluate(value=>localStorage.setItem('noted-folder-schema-fixture',JSON.stringify(value)),fixture);
  await page.reload();await page.waitForFunction(()=>document.querySelector('#header-connection-handle button'));await open(fixture.title);await tool('schemas','Schemas and layout');record('reload preserves selected folder guidance and note-owned schema',(await page.locator('[data-schema-folder-status]').textContent()).includes('Outline v1')&&await page.locator('[data-schema-version]').inputValue()==='free-placement@1'&&await content()===baseline);await page.keyboard.press('Escape');
  const final=await invoke('load_note',{id:fixture.note});record('saved layout and words remain exact after moves, Apply and Undo',JSON.stringify(final.document.layout)===JSON.stringify(fixture.document.layout)&&JSON.stringify(final.document.objects)===JSON.stringify(fixture.document.objects)&&JSON.stringify(final.document.readingOrder)===JSON.stringify(fixture.document.readingOrder));
  const end=await invoke('agent_access');record('sharing remains disabled',!end.enabled&&!end.allowHosted&&!end.folderIds.length);record('no runtime errors',errors.length===0);
  return{passed:true,native:true,syntheticOnly:true,checks,profiles,noteId:fixture.note};
 }catch(error){return{passed:false,native:true,checks,profiles,error:String(error),errors};}finally{page.off('pageerror',onError);}
}
