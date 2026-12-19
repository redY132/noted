// Run only in a disposable preview or an isolated desktop test workspace.
async page => {
  const native=await page.evaluate(async()=>{
    if(window.__TAURI_INTERNALS__){
      const status=await window.__TAURI_INTERNALS__.invoke('workspace_status');
      if(!/noted-dash-[a-f0-9]{32}[\\/]workspace$/i.test(status.path))throw Error('Use a disposable dashboard workspace');
      return true;
    }
    if(location.origin!=='http://127.0.0.1:1430')throw Error('Use the test preview');
    return false;
  });
  const errors=[];
  page.on('pageerror', reason=>errors.push(String(reason)));
  const check=(ok,description)=>{if(!ok)throw Error(description);};
  const q=s=>page.locator(s);
  async function checkScene(scope) {
    const aligned=await q(scope).evaluate(panel=>{
      const svg=panel.querySelector('svg.browse-scene');
      const dots=[...svg.querySelectorAll('circle[data-point]')];
      return dots.length>0&&dots.every(dot=>{
        const id=dot.dataset.point;
        const target=panel.querySelector('[data-orbit="'+id+'"],[data-folder-graph-note="'+id+'"]');
        const box=target.getBoundingClientRect(), point=dot.getBoundingClientRect();
        const gradient=getComputedStyle(dot).fill.match(/#([^")]+)/)?.[1];
        return gradient&&svg.querySelector('#'+gradient+' stop')&&
          Math.hypot(box.left+box.width/2-point.left-point.width/2,
            box.top+box.height/2-point.top-point.height/2)<.15;
      });
    });
    check(aligned,scope+' lighting and hit targets');
  }
  page.setDefaultTimeout(4500);
  if(!native)await page.setViewportSize({width:1200,height:800});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(async()=>{
    const invoke=window.__TAURI_INTERNALS__?.invoke;
    const api=invoke?{
      createFolder:(name,parentId)=>invoke('create_folder',{name,parentId}),
      createNote:(title,folderId)=>invoke('create_note',{title,folderId}),
      save:(note,expectedRevision)=>invoke('save_note',{note,expectedRevision}),
      setRelation:(a,b,connected,dismissed,expectedRevision,strength)=>invoke('set_relation',{a,b,connected,dismissed,expectedRevision,strength}),
    }:(await import('/src/api.ts')).api;
    const prefix='Desk'+crypto.randomUUID().slice(0,6)+' ';
    const parent=await api.createFolder(prefix+'test',null);
    sessionStorage.setItem('test-desk-prefix',prefix);
    const folder=await api.createFolder('Grove photos',parent.id);
    const appendix=await api.createNote(prefix+'Appendix',parent.id);
    const notes=[];
    for(const name of ['Grove child','Grove journal','Light study','River','Sky','Source']){
      const note=await api.createNote(prefix+name,name==='Grove child'?folder.id:parent.id);
      note.content.content=Array.from({length:18},(_,i)=>({type:'paragraph',attrs:{id:crypto.randomUUID()},content:[{type:'text',text:'Water and trees '+i}]}));
      if(name==='Source')note.content.content.push({type:'paragraph',attrs:{id:crypto.randomUUID()},
        content:[{type:'text',text:'See also',marks:[{type:'link',attrs:{href:'noted://note/'+appendix.id}}]}]});
      notes.push(await api.save(note,note.revision));
    }
    for(let i=0;i<5;i++)await api.setRelation(notes[5].id,notes[i].id,true,undefined,undefined,i+1);
    await api.setRelation(notes[2].id,notes[3].id,true);
    sessionStorage.setItem('test-desk-folder',parent.id);
  });
  await page.reload();
  const prefix=await page.evaluate(()=>sessionStorage.getItem('test-desk-prefix'));
  await q('#note-title').waitFor();
  check(!await q('#navigation-panel').isVisible()&&!await q('#note-dashboard').isVisible(),'quiet editor');
  check(await q('#writing-hotbar [data-edit=undo]').isVisible()&&await q('#writing-hotbar [data-edit=redo]').isVisible(),'edit history');
  await page.mouse.move(300,120);
  check(await q('[data-edge=top]').isVisible()&&await q('[data-edge=right]').isVisible(),'edge indicators');
  const x=await page.evaluate(()=>{
    for(let i=innerWidth/2;i<innerWidth;i+=5)if(!document.elementFromPoint(i,16)?.closest('button,input,select,textarea,a,[role=button]'))return i;
  });
  await page.mouse.move(x,16);
  await q('#note-dashboard').waitFor();
  await q('.orbit-stage[data-nodes="6"][data-edges="6"]').waitFor();
  check(await q('#connected-strip .note-object').count()===5,'confirmed strip');
  const strengths=await q('#connected-strip [data-kind=saved]').evaluateAll(bs=>bs.map(b=>b.querySelectorAll('.filled').length));
  check(strengths.sort().join(',')==='1,2,3,4,5','direct strengths');
  if(await page.evaluate(()=>document.documentElement.dataset.rotation==='off'))await q('#dashboard-pause').click();
  await q('#note-dashboard').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  await checkScene('#note-dashboard');
  await q('#connected-strip .note-object').first().hover();
  await q('#note-glimpse .glimpse-tags').waitFor({state:'attached'});
  check(await q('#note-glimpse').evaluate(e=>e.scrollHeight>e.clientHeight&&!e.querySelector('[contenteditable]')),'read-only scrolling');
  const point=q('.orbit-point:not(.is-root)').first();
  const before=await point.evaluate(el=>el.style.transform);
  await page.waitForFunction(before=>document.querySelector('.orbit-point:not(.is-root)').style.transform!==before,before);
  check(await q('#note-glimpse').isVisible(),'preview remains open as the graph turns');
  await page.keyboard.press('Escape');
  await page.mouse.move(310,30);
  await q('#dashboard-query').fill(prefix+'Appendix');
  await q('#dashboard-results [data-kind=reference][aria-label*="1 outgoing"]').waitFor();
  await page.keyboard.press('Enter');
  await page.waitForFunction(prefix=>document.querySelector('#note-title').value===prefix+'Appendix',prefix);
  await page.keyboard.press('Control+k');
  await q('#connected-strip [data-kind=reference][aria-label*="1 incoming"]').waitFor();
  await q('.orbit-stage[data-edges="0"][data-references="1"]').waitFor();
  check(await q('#connected-count').textContent()==='1 reference','references fallback');
  await q('#dashboard-query').fill(prefix+'Grove');
  await q('.orbit-stage[data-nodes="2"][data-edges="0"]').waitFor();
  await q('#dashboard-query').fill(prefix+'Light study');
  await page.keyboard.press('Enter');
  await page.waitForFunction(prefix=>document.querySelector('#note-title').value===prefix+'Light study',prefix);
  await page.mouse.move(await page.evaluate(()=>innerWidth-18),300);
  await q('#navigation-panel').waitFor();
  const parent=await page.evaluate(()=>sessionStorage.getItem('test-desk-folder'));
  await q('[data-folder="'+parent+'"]').click();
  await q('#folder-graph .browse-scene circle').first().waitFor();
  await checkScene('#folder-graph');
  await q('#search').fill('Grove');
  await q('#folder-children [data-folder]').waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('#note-list [data-tile]').length===1);
  check((await q('#note-list .tile-title').textContent())===prefix+'Grove journal','search respects direct membership');
  await q('#note-list [data-tile]').click();
  await page.waitForFunction(prefix=>document.querySelector('#note-title').value===prefix+'Grove journal',prefix);
  check(await q('#navigation-panel').isVisible(),'persistent explorer');
  await page.keyboard.press('Control+,');
  await q('[data-page=appearance]').click();
  await q('#note-shape').selectOption('ticket');
  await q('#pause-rotation').check();
  await q('#settings-close').click();
  await page.reload();
  await q('#note-title').waitFor();
  check(await page.evaluate(()=>document.documentElement.dataset.noteShape==='ticket'&&document.documentElement.dataset.rotation==='off'),'persisted preferences');
  await page.keyboard.press('Control+Shift+e');
  await q('#navigation-panel').waitFor();
  await q('#visit-notes [data-tile]').first().waitFor();
  await page.keyboard.press('Control+Shift+e');
  await page.keyboard.press('Control+k');
  await q('#dashboard-query').waitFor();
  await page.keyboard.press('Escape');
  check(errors.length===0,errors.join('\n'));
  return (native?'Native':'Preview')+' dashboard checks passed';
}
