import {icon} from './dashboard-model.ts';
import {defaultPins,matchingTools,readToolbox,toolboxKey} from './toolbox-state.ts';
import {initializeHotbarFocus} from './hotbar-focus.ts';

type Panel='formatting'|'components'|'details';
type Tool={id:string;label:string;detail:string;category:string;keywords?:string;source?:HTMLButtonElement;stateSource?:HTMLButtonElement;run():void;available():boolean;glyph:string};
type Options={setPanel(panel:Panel,open:boolean):void;beforeChange():void;afterChange():void};
const svg=(body:string)=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const symbols:Record<string,string>={url:svg('<path d="m9 15 6-6M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 0 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"/>'),'new-panel':svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 12h8m-4-4v8"/>'),'paragraph-appearance':'¶','custom-color':svg('<path d="M5 17 12 3l7 14M8 12h8M4 21h16"/>'),'ai-formatting':svg('<path d="M4 5h16M4 10h9M4 15h16M4 20h9M17 8l3 3-3 3"/>')};
Object.assign(symbols,{undo:svg('<path d="M9 4 3 10l6 6M3 10h10a7 7 0 0 1 7 7v3"/>'),redo:svg('<path d="m15 4 6 6-6 6m6-6H11a7 7 0 0 0-7 7v3"/>'),find:svg('<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>'),bulletList:svg('<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3" cy="6" r="1"/><circle cx="3" cy="12" r="1"/><circle cx="3" cy="18" r="1"/>'),orderedList:svg('<path d="M9 6h12M9 12h12M9 18h12M3 4v4m-1 3h3l-3 4h3m-3 3h3v3H2"/>'),taskList:svg('<path d="m2 5 2 2 3-4m2 3h12M9 12h12M9 18h12"/><rect x="2" y="10" width="4" height="4"/><rect x="2" y="17" width="4" height="4"/>'),indent:svg('<path d="M3 4h18M3 20h18M11 9h10M11 15h10m-18-7 4 4-4 4"/>'),outdent:svg('<path d="M3 4h18M3 20h18M11 9h10M11 15h10m-14-7-4 4 4 4"/>'),rule:svg('<path d="M3 12h18"/>'),blockquote:'“ ”',unlink:svg('<path d="m9 15 6-6M5 13l-2 2a4 4 0 0 0 6 6l2-2m2-14 2-2a4 4 0 0 1 6 6l-2 2M3 3l18 18"/>')});
export function initializeToolbox(o:Options){
 const doc=document,$=<T extends HTMLElement>(s:string)=>doc.querySelector<T>(s)!;
 const pane=$('#note-pane'),bar=doc.createElement('div');bar.id='writing-hotbar';bar.className='writing-hotbar';bar.setAttribute('aria-label','Writing hotbar');
 bar.innerHTML='<div class="hotbar-undo" role="group" aria-label="Edit history"></div><div class="hotbar-pins" role="group" aria-label="Pinned writing tools"></div><div class="hotbar-note-actions" role="group" aria-label="Note actions"></div><button type="button" id="hotbar-tools" aria-haspopup="dialog" aria-controls="toolbox-dialog" aria-label="Writing tools" title="Writing tools (Ctrl+Shift+P)">'+icon('tools')+'</button><span id="hotbar-status" class="sr-only" role="status"></span>';
 pane.prepend(bar);
 const rack=doc.createElement('div');rack.hidden=true;rack.id='toolbox-sources';pane.append(rack);
 const host=doc.createElement('div');doc.body.append(host);
 host.innerHTML='<dialog id="toolbox-dialog" class="toolbox-dialog" aria-labelledby="toolbox-title"><header><div><h2 id="toolbox-title">Writing tools</h2><p>Keep favorites within reach. Search commands, not your notes.</p></div><button type="button" data-tool-close>Close</button></header><div class="toolbox-search"><label>Search tools<input type="search" id="toolbox-search" autocomplete="off" placeholder="Try: heading, table, schema, backup"></label><label>Category<select id="toolbox-category"><option>Recommended</option><option>All</option><option>Text</option><option>Layout</option><option>Notes</option><option>Settings</option><option>Advanced</option></select></label><button type="button" id="toolbox-customize" aria-expanded="false">Customize hotbar</button></div><p id="toolbox-status" role="status" aria-live="polite"></p><div id="toolbox-results" role="region" aria-label="Available tools" tabindex="0"></div><section id="toolbox-customization" aria-label="Customize hotbar" hidden><p>Pinned tools stay in your chosen order on this device. Use Move earlier or Move later to reorder them.</p><label class="toolbox-checkbox"><input type="checkbox" id="toolbox-visible"> Show writing hotbar</label><ol id="toolbox-pinned-list"></ol><button type="button" id="toolbox-reset">Reset hotbar and usage order</button></section></dialog>';
 const dialog=$<HTMLDialogElement>('#toolbox-dialog'),input=$<HTMLInputElement>('#toolbox-search'),category=$<HTMLSelectElement>('#toolbox-category'),results=$('#toolbox-results');
 const tools:Tool[]=[],homes=new Map<HTMLButtonElement,{marker:Comment;html:string}>(),fixedHomes=new Map<HTMLButtonElement,{marker:Comment;html:string}>(),advancedHomes=new Map<HTMLButtonElement,Comment>();
 const editable=()=>!pane.hidden&&!pane.inert&&Boolean($('#editor .tiptap')?.getAttribute('contenteditable')==='true');
 function button(id:string,selector:string,label:string,detail:string,group:string,glyph?:string,advanced=false){
  const source=doc.querySelector<HTMLButtonElement>(selector);if(!source)return;
  if(advanced){const marker=doc.createComment(`advanced:${id}`);source.before(marker);rack.append(source);advancedHomes.set(source,marker);}
  tools.push({id,label,detail,category:group,source:source.id==='motion-control'?undefined:source,stateSource:source,glyph:glyph??symbols[id]??source.innerHTML,available:()=>editable()&&!source.disabled,run:()=>source.click()});
 }
 for(const source of doc.querySelectorAll<HTMLButtonElement>('[data-edit]')){
  const id=source.dataset.edit!,label=source.getAttribute('aria-label')!;
  button(id,`[data-edit="${id}"]`,label,id==='find'?'Search this note and replace text.':id==='undo'||id==='redo'?'Use this note’s editing history.':`Apply ${label.toLowerCase()} to the current selection.`,'Text');
 }
 button('paragraph-appearance','#paragraph-typography-open','Paragraph appearance','Typeface, size, spacing and indentation for selected paragraphs.','Text');
 button('custom-color','#custom-color-open','Text color','Choose an exact color for selected text.','Text');
 button('note-link','#insert-link','Link another note','Insert a local link to a saved note.','Text','↗');
 button('new-panel','#new-panel','New text panel','Add an editable panel. Drag its handle to position it freely.','Layout');
 button('make-panel','#make-panel','Wrap selection in a panel','Keep selected paragraphs together in one editable panel.','Layout','¶');
 button('group-layout','#group-layout','Group in box','Group selected blocks in a vertical, horizontal or grid container.','Layout','▤');
 button('image','#insert-image','Image or GIF','Import an image into this note; it stays in the workspace.','Layout','▧');
 button('ai-formatting','#open-ai-formatting','AI formatting','Describe a change, review a proposal, then Apply or Reject. Sending requires your approval.','Notes',undefined,true);
 button('presets','#open-presets','Note presets','Ready-made Lecture, Project and Journal layouts. Preview this note before Apply; Undo restores it.','Layout','▤',true);
 button('schemas','#edit-schema','Schemas and layout','Reusable, versioned typography and free-placement rules, with sample documents and optional guide snapshots.','Layout','¶',true);
 button('document-api','#document-operations','Document API','Advanced JSON operations for structured edits. Choose scope, preview and Apply with Undo. No account is needed for local JSON.','Advanced','{ }',true);
 button('interactive','#interactive-library','Interactive components','Local counters, checklists and other scripted blocks. Each code version stays disabled until you enable it in a restricted worker.','Advanced','▣',true);
 button('motion','#motion-control','Note motion','Pause or resume note animations and GIFs on this device. Reduced-motion settings take priority. This does not pause AI jobs.','Settings','Ⅱ',true);
 for(const [id,selector,label,detail,glyph]of [['copy-link','#copy-block-link','Copy block link','Save and copy a local link to the selected block. Nothing is uploaded.',symbols.url],['trash-note','#trash-current','Move note to Trash','Ask for confirmation before moving this note. Restore is available in Trash.',svg('<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15"/>')]]){const source=$<HTMLButtonElement>(selector);tools.push({id,label,detail,category:'Notes',glyph,available:editable,run:()=>source.click()});}
 const fields=[['#block-type','Text style','Text','formatting'],['#text-align','Text alignment','Text','formatting'],['#text-color','Text color palette','Text','formatting'],['#table-action','Table actions','Text','formatting'],['#schema','Base typography','Layout','details'],['#note-folder','Move note to folder','Notes','details'],['#note-tags','Note tags','Notes','details'],...['placement','x','y','z','width','align','tone','alt','link','animation'].map(k=>[`#component-${k}`,`Component ${k}`,'Layout','components']),...['kind','padding','gap','gridColumns'].map(k=>[`#container-${k}`,`Container ${k}`,'Layout','components'])];
 for(const [selector,label,group,panel] of fields){const source=doc.querySelector<HTMLInputElement|HTMLSelectElement>(selector);if(!source)continue;
  const keywords:Record<string,string>={'#block-type':'Heading 1 2 3 4 5 6 paragraph code block','#text-align':'left center right justify','#schema':'Paper Compact Outline','#container-kind':'vertical horizontal column row grid free','#component-placement':'guided flow free placement','#text-color':'green blue red purple amber default'};
  tools.push({id:selector.slice(1),label,keywords:keywords[selector],detail:selector==='#table-action'?'Insert custom tables, add or delete rows and columns, toggle header, merge or split cells.':`Open ${label.toLowerCase()} in the full inspector. Select the relevant text or component first.`,category:group,glyph:group==='Text'?'¶':'▤',available:()=>editable()&&!source.disabled&&![...source.parentElement!.closest('#component-properties')?.querySelectorAll<HTMLElement>('[hidden]')??[]].some(el=>el.contains(source))&&!(source.closest<HTMLElement>('#component-properties')?.hidden),run(){o.setPanel(panel as Panel,true);source.scrollIntoView({block:'nearest'});source.focus();}});
 }
 for(const id of ['component-backward','component-forward','component-up','component-down','unwrap-panel'])button(id,`#${id}`,doc.querySelector(`#${id}`)?.getAttribute('aria-label')??doc.querySelector(`#${id}`)?.textContent??id,'Change the selected component; Undo restores it.','Layout');
 const routes=[['#shell-new-note','New note','Create a blank note.','Notes'],['#daily-note','Daily note','Open or create today’s note.','Notes'],['#shell-quick-open','Open note','Search saved titles, text and tags locally.','Notes'],['#shell-go-heading','Document outline','Navigate headings in the current note.','Notes'],['#shell-previous-save','Previous saved version','Review or recover an earlier saved version.','Notes'],['#open-trash','Trash','Restore notes moved to Trash.','Notes'],['#manage-folders','Manage folders','Rename, move and customize folders and icons.','Notes'],['#open-review','Daily review','Resurface original notes; snooze or dismiss items.','Notes'],['#open-study','Study notes','Schedule refreshers and generate offline practice tests.','Notes'],['#open-agent','Agent connections','Review selected-folder sharing, requests and revocation. No access is enabled by opening this dialog.','Settings'],['#shell-workspace','Workspace, backup and import','Workspace path, complete backups, restore and staged migration. A draft JSON export is not a complete backup with assets.','Settings'],['#appearance-toggle','Appearance and writing width','Light, Dark or System, accent color and reading width.','Settings'],['#view-toggle','View and focus mode','Optional full inspectors, note details, history, outline and focus mode.','Settings'],['#shell-help','Help and shortcuts','Keyboard reference and explanations for existing workflows.','Settings']];
 routes.push(['#open-reading','Reading and annotations','Read local PDF or EPUB, highlight passages, comment and insert citations into notes.','Notes']);
 routes.splice(3,0,['#shell-show-note-folder','Show note in folder','Locate the open note: save its draft and reveal its folder path in Browse.','Notes']);
 for(const [selector,label,detail,group] of routes){const source=doc.querySelector<HTMLButtonElement>(selector);if(!source)continue;tools.push({id:selector.slice(1),label,detail,category:group,glyph:'≡',stateSource:selector==='#shell-show-note-folder'?source:undefined,available:()=>!source.disabled,run(){source.click();}});}
 let storage:Storage|undefined;try{storage=localStorage;}catch{}
 const fixed = new Set(['undo','redo','mind-map']);
 if(doc.querySelector('#insert-mind-map'))button('mind-map','#insert-mind-map','Mind map','Draw a diagram, add branches or edit a saved map.','Layout',icon('map'));
 const included=tools.slice();
 const ids=tools.map(t=>t.id);let firstRun=true;try{firstRun=!storage?.getItem(toolboxKey);}catch{}
 let state=readToolbox(storage,ids),opener:HTMLElement|null=null,customizing=false,restoreOnClose=true;
 for(const t of tools)if(t.source){const marker=doc.createComment(`tool:${t.id}`);t.source.before(marker);homes.set(t.source,{marker,html:t.source.innerHTML});}
 function persist(){try{storage?.setItem(toolboxKey,JSON.stringify(state));}catch{$('#toolbox-status').textContent='Preferences work for this session. Device storage is unavailable.';}}
 function decorate(source:HTMLButtonElement,t:Tool){source.classList.add('hotbar-tool');source.dataset.toolId=t.id;source.setAttribute('aria-label',t.label);source.title=t.label;source.innerHTML=`<span class="hotbar-glyph" aria-hidden="true">${t.glyph}</span><span class="hotbar-label" aria-hidden="true"></span>`;source.querySelector('.hotbar-label')!.textContent=t.label;}
 function layout(){
  state.pins=state.pins.filter(id=>!fixed.has(id));
  o.beforeChange();for(const [source,home] of homes){if(source.classList.contains('hotbar-tool')){source.classList.remove('hotbar-tool');delete source.dataset.toolId;source.innerHTML=home.html;home.marker.after(source);}}
  const pins=$('.hotbar-pins');pins.replaceChildren();for(const id of state.pins){const t=tools.find(t=>t.id===id)!;const b=t.source??doc.createElement('button');if(!t.source){b.type='button';b.onclick=()=>execute(t);}decorate(b,t);pins.append(b);}
  for(const t of tools)if(fixed.has(t.id)&&t.source){
   decorate(t.source,t);(t.id==='mind-map'?$('.hotbar-note-actions'):$('.hotbar-undo')).append(t.source);
  }
  bar.hidden=!state.visible;syncPins();o.afterChange();
 }
 function syncPins(){for(const t of tools){if(t.source)continue;const b=bar.querySelector<HTMLButtonElement>(`[data-tool-id="${t.id}"]`);if(!b)continue;b.disabled=!t.available();if(t.stateSource){b.setAttribute('aria-label',t.stateSource.getAttribute('aria-label')??t.label);b.title=t.stateSource.title;const pressed=t.stateSource.getAttribute('aria-pressed');if(pressed!==null)b.setAttribute('aria-pressed',pressed);}}}
 function close(restore=true){restoreOnClose=restore;dialog.close();dialog.inert=true;if(restore&&opener?.isConnected)opener.focus({preventScroll:true});}
 function execute(t:Tool){if(!t.available())return;if(!t.source){state.uses[t.id]=Math.min(1000000,(state.uses[t.id]??0)+1);persist();}close(false);t.run();}
 function render(focusId?:string){
  results.hidden=customizing;$('#toolbox-customization').hidden=!customizing;$('#toolbox-customize').setAttribute('aria-expanded',String(customizing));
  if(customizing){const list=$('#toolbox-pinned-list');list.replaceChildren();$<HTMLInputElement>('#toolbox-visible').checked=state.visible;
   state.pins.forEach((id,i)=>{const t=tools.find(t=>t.id===id)!,li=doc.createElement('li'),name=doc.createElement('span');name.textContent=t.label;li.append(name);
    for(const [action,label,disabled] of [['earlier','Move earlier',i===0],['later','Move later',i===state.pins.length-1],['unpin','Unpin',false]] as const){const b=doc.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',`${label}: ${t.label}`);b.dataset.customAction=`${id}:${action}`;b.disabled=disabled;b.onclick=()=>{if(action==='unpin')state.pins.splice(i,1);else{const j=i+(action==='earlier'?-1:1);[state.pins[i],state.pins[j]]=[state.pins[j],state.pins[i]];}persist();layout();const adjacent=state.pins[Math.min(i,state.pins.length-1)];render(action==='unpin'?adjacent?`${adjacent}:unpin`:'empty':`${id}:${action}`);$('#toolbox-status').textContent=`Hotbar updated: ${t.label}.`;};li.append(b);}list.append(li);
   });if(!state.pins.length)list.textContent='No tools pinned. Search for a tool and choose Pin.';
  }else{
   const matches=matchingTools(tools,input.value,category.value,state.uses);results.replaceChildren();
   for(const t of matches){const row=doc.createElement('div');row.className='toolbox-row';row.dataset.tool=t.id;const run=doc.createElement('button');run.type='button';run.className='toolbox-run';run.disabled=!t.available();run.innerHTML='<strong></strong><span></span>';run.querySelector('strong')!.textContent=t.label;run.querySelector('span')!.textContent=t.detail+(run.disabled?' Open an editable note or select the required content.':'');run.onclick=()=>execute(t);
    if(run.disabled&&t.id==='motion')run.querySelector('span')!.textContent=t.stateSource?.title??t.detail;
    const pin=doc.createElement('button');pin.type='button';const pinned=state.pins.includes(t.id);pin.textContent=pinned?'Unpin':'Pin';pin.setAttribute('aria-label',`${pinned?'Unpin':'Pin'}: ${t.label}`);pin.setAttribute('aria-pressed',String(pinned));pin.dataset.pin=t.id;pin.disabled=!pinned&&state.pins.length>=24;pin.onclick=()=>{state.pins=pinned?state.pins.filter(id=>id!==t.id):[...state.pins,t.id];persist();layout();render();results.querySelector<HTMLButtonElement>(`[data-pin="${t.id}"]`)?.focus();};row.append(run);if(!fixed.has(t.id))row.append(pin);results.append(row);
   }if(!matches.length)results.textContent='No matching tools. Try another word or choose All categories.';
   $('#toolbox-status').textContent=`${matches.length} tools. Recommended orders commands by your use on this device. Shortcuts and context menus remain available.`;
  }
  if(focusId){const buttons=[...dialog.querySelectorAll<HTMLButtonElement>('[data-custom-action]')],target=buttons.find(b=>b.dataset.customAction===focusId&&!b.disabled)??buttons.find(b=>b.dataset.customAction?.startsWith(focusId.split(':')[0]+':')&&!b.disabled);(target??$('#toolbox-customize')).focus();}
 }
 function show(){if(doc.querySelector('dialog[open]'))return;opener=doc.activeElement as HTMLElement;restoreOnClose=true;customizing=false;input.value='';category.value='Recommended';render();dialog.inert=false;dialog.showModal();input.focus();}
 $('#hotbar-tools').onclick=show;$('#toolbox-toggle').onclick=show;host.querySelector<HTMLElement>('[data-tool-close]')!.onclick=()=>close();dialog.inert=true;
 dialog.addEventListener('cancel',()=>{restoreOnClose=true;dialog.inert=true;});dialog.addEventListener('close',()=>{if(restoreOnClose&&opener?.isConnected&&!doc.querySelector('dialog[open]'))opener.focus({preventScroll:true});});
 input.oninput=()=>{customizing=false;render();};category.onchange=()=>{customizing=false;render();};$('#toolbox-customize').onclick=()=>{customizing=!customizing;render();};
 dialog.addEventListener('keydown',event=>{
  if(event.isComposing||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||customizing)return;
  const rows=[...results.querySelectorAll<HTMLButtonElement>('.toolbox-run')];
  for(const row of rows){const tool=tools.find(t=>t.id===row.closest<HTMLElement>('[data-tool]')?.dataset.tool);row.disabled=!tool?.available();}
  const commands=rows.filter(row=>!row.disabled),target=event.target;
  if(target===input){
   if(event.key==='ArrowDown'&&commands.length){event.preventDefault();commands[0].focus();}
   else if(event.key==='Enter'&&input.value.trim()&&commands.length===1){event.preventDefault();commands[0].click();}
  }else if(target instanceof HTMLButtonElement&&target.matches('.toolbox-run')){
   const index=commands.indexOf(target);if(index<0)return;
   if(event.key==='ArrowUp'){event.preventDefault();(commands[index-1]??input).focus();}
   else if(event.key==='ArrowDown'){event.preventDefault();(commands[index+1]??target).focus();}
  }
 });
 $<HTMLInputElement>('#toolbox-visible').onchange=e=>{state.visible=(e.target as HTMLInputElement).checked;persist();layout();};
 $('#toolbox-reset').onclick=()=>{state={version:1,pins:defaultPins.filter(id=>ids.includes(id)),visible:true,uses:{}};persist();layout();render();$('#toolbox-status').textContent='Default hotbar restored. Note content and other preferences are unchanged.';};
 const shortcut=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='p'&&!e.isComposing){e.preventDefault();if(!e.repeat)show();}};doc.addEventListener('keydown',shortcut);
 bar.addEventListener('mousedown',e=>{if((e.target as Element).closest('button'))e.preventDefault();});
 const usageListeners=tools.flatMap(t=>{if(!t.source)return[];const listener=()=>{state.uses[t.id]=Math.min(1000000,(state.uses[t.id]??0)+1);persist();};t.source.addEventListener('click',listener);return[{source:t.source,listener}];});
 const changes=new MutationObserver(syncPins);changes.observe(pane,{attributes:true,attributeFilter:['hidden','inert']});const properties=doc.querySelector('#component-properties');if(properties)changes.observe(properties,{attributes:true,subtree:true,attributeFilter:['hidden','disabled']});for(const t of tools)if(t.stateSource)changes.observe(t.stateSource,{attributes:true,attributeFilter:['disabled','aria-pressed','aria-label']});
 for(const [selector,label,icon] of [['#copy-block-link','Copy block link',symbols.url],['#trash-current','Move note to Trash',svg('<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>')]]){const b=$<HTMLButtonElement>(selector),marker=doc.createComment(`note-action:${b.id}`);b.before(marker);fixedHomes.set(b,{marker,html:b.innerHTML});b.classList.add('hotbar-note-action');b.setAttribute('aria-label',label);b.title=label;b.innerHTML=icon;$('.hotbar-note-actions').append(b);}
 if(firstRun){o.setPanel('formatting',false);o.setPanel('components',false);persist();}layout();const stopFocus=initializeHotbarFocus($('.hotbar-pins'));
 function setAddons(addons:{id:string;label:string;detail:string;run:()=>void;available:()=>boolean}[]){
   tools.splice(included.length,tools.length-included.length,...addons.map(t=>({...t,category:'Advanced',glyph:'+'})));
   ids.splice(0,ids.length,...tools.map(t=>t.id));
   const stored=readToolbox(storage,ids);state.pins=stored.pins;persist();layout();if(dialog.open)render();
 }
 function runIncluded(id:string){const tool=included.find(t=>t.id===id);if(tool?.available())execute(tool);}
 return{show,setAddons,runIncluded,canRun:(id:string)=>Boolean(included.find(t=>t.id===id)?.available()),tools:()=>tools.map(t=>({id:t.id,label:t.label,category:t.category})),destroy(){stopFocus();if(dialog.open)close(false);changes.disconnect();doc.removeEventListener('keydown',shortcut);if($('#toolbox-toggle').onclick===show)$('#toolbox-toggle').onclick=null;for(const {source,listener} of usageListeners)source.removeEventListener('click',listener);for(const [source,home] of [...homes,...fixedHomes]){source.classList.remove('hotbar-tool','hotbar-note-action');delete source.dataset.toolId;source.innerHTML=home.html;home.marker.replaceWith(source);}for(const [source,marker]of advancedHomes)marker.replaceWith(source);rack.remove();bar.remove();host.remove();}};
}
