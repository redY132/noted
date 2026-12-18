import { icon, iconButton, shape } from './dashboard-model.ts';

const actions = [
  ['manage-folders','folder','Folders & privacy','Organize folders and review inherited privacy.'],
  ['open-agent','sliders','Agent access','Choose what agents can see or change.'],
  ['workspace-info','notes','Workspace & backup','Storage, backups, imports and the search index.'],
  ['open-trash','refresh','Trash','Restore deleted notes.'],
  ['open-review','calendar','Daily review','Revisit notes from your workspace.'],
  ['open-study','map','Study','Schedule reviews and practice offline.'],
  ['settings-reading','notes','Reading & annotations','Read local PDFs and EPUBs.'],
] as const;

export const settingsMarkup=`
<dialog id="workspace-settings" aria-labelledby="settings-title">
  <header><h2 id="settings-title">Settings</h2>${iconButton('settings-close','close','Close settings')}</header>
  <div class="settings-layout">
    <nav aria-label="Settings sections">
      <button data-page="workspace">${icon('folder')} Workspace</button>
      <button data-page="appearance">${icon('sliders')} Appearance</button>
      <button data-page="view">${icon('notes')} Editor</button>
    </nav>
    <div class="settings-content">
      <section data-settings="workspace">
        <h3 id="workspace-label">On this device</h3>
        ${actions.map(([id,glyph,name,detail],i)=>(i===4?'<h3>Library</h3>':'')+
          '<button class="settings-action" id="'+id+'">'+icon(glyph)+'<span>'+name+'<small>'+detail+'</small></span>'+icon('next')+'</button>').join('')}
      </section>
      <section data-settings="appearance" hidden>
        <h3>Browsing</h3>
        <label>Note shape<select id="note-shape"><option value="paper">Folded paper</option><option value="square">Square corners</option><option value="round">Rounded</option><option value="ticket">Ticket</option></select></label>
        <label><input id="pause-rotation" type="checkbox"> Pause graph rotation</label>
        <button type="button" id="clear-visits">Clear recent and frequent notes</button>
        <small role="status" id="visits-status"></small>
      </section>
      <section data-settings="view" hidden></section>
    </div>
  </div>
</dialog>`;

const key='noted-dashboard-v1';
export function initializeSettings(beforeShow:()=>void,clear:()=>void){
  const $=<T extends HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
  const modal=$<HTMLDialogElement>('#workspace-settings');
  const noteShape=$<HTMLSelectElement>('#note-shape'),pause=$<HTMLInputElement>('#pause-rotation');
  const rotation=$('#dashboard-pause');
  try {
    const stored=JSON.parse(localStorage.getItem(key)??'{}');
    noteShape.value=shape(stored?.shape);pause.checked=stored?.paused===true;
  } catch { /* The controls remain usable without storage. */ }

  function apply(store=false) {
    const value={shape:shape(noteShape.value),paused:pause.checked};
    document.documentElement.dataset.noteShape=value.shape;
    document.documentElement.dataset.rotation=value.paused?'off':'on';
    rotation.title=value.paused?'Resume graph rotation':'Pause graph rotation';
    rotation.setAttribute('aria-label',rotation.title);
    rotation.innerHTML=icon(value.paused?'play':'pause');
    document.dispatchEvent(new Event('noted-rotation'));
    if(store)try{localStorage.setItem(key,JSON.stringify(value));}catch{}
  }
  apply();
  noteShape.onchange=pause.onchange=()=>apply(true);
  rotation.onclick=()=>{pause.checked=!pause.checked;apply(true);};
  $('#clear-visits').onclick=()=>{clear();$('#visits-status').textContent='Cleared on this device.';};
  $('#settings-reading').onclick=()=>$('#open-reading').click();
  for(const name of ['appearance','view']){
    const section=$('#'+name+'-popover');
    section.hidden=false;section.inert=false;
    $('section[data-settings="'+name+'"]').append(section);
  }
  function page(name:string){
    for(const section of modal.querySelectorAll<HTMLElement>('.shell-popover')){section.hidden=false;section.inert=false;}
    for(const s of modal.querySelectorAll<HTMLElement>('[data-settings]'))s.hidden=s.dataset.settings!==name;
    for(const b of modal.querySelectorAll<HTMLElement>('[data-page]'))b.setAttribute('aria-current',String(b.dataset.page===name));
    $('.settings-content').scrollTop=0;
  }
  function show(name='workspace'){
    beforeShow();page(name);$('#visits-status').textContent='';
    if(!modal.open)modal.showModal();
    modal.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }
  document.addEventListener('noted-settings',e=>show((e as CustomEvent).detail==='#appearance-popover'?'appearance':'view'));
  modal.addEventListener('click',e=>{
    const button=(e.target as HTMLElement).closest('button');
    if(!button)return;
    if(button.dataset.page){page(button.dataset.page);return;}
    if(button.matches('[data-accent],#reset-appearance,#reset-layout,#clear-visits'))return;
    // Release the modal focus scope before a command opens another dialog.
    if(button.closest('.settings-action,#view-popover,#appearance-popover')||button.id==='settings-close')modal.close();
  },true);
  for(const id of ['explorer-settings','dashboard-settings','editor-settings','empty-settings'])$('#'+id).onclick=()=>show();
  return {show};
}
