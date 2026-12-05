import type { Editor } from '@tiptap/core';
import { parseTool,templateContent,transformSelection,type ToolPackage } from './tool-packages.ts';
import { openSketch } from './sketch-tool.ts';
import { installComponentDefinition } from './component-runtime.ts';
import { insertInteractive } from './interactive-components.ts';

const bundled=Object.values(import.meta.glob('../noted-tools/tools/*/tool.json',{eager:true,import:'default'})).map(parseTool);
const storageKey='noted-installed-tools-v1';
type Entry={id:string;label:string;category:string};
export type AddOn={id:string;label:string;detail:string;run:()=>void;available:()=>boolean};
export function initializeMarketplace(options:{
  getEditor:()=>Editor|null;saveSketch:(editor:Editor,file:File)=>Promise<void>;report:(reason:unknown)=>void;
  core:Entry[];runCore:(id:string)=>void;canRunCore:(id:string)=>boolean;update:(tools:AddOn[])=>void;openButtons:HTMLElement[];
}){
  const installed=new Map<string,ToolPackage>(), catalog=new Map(bundled.map(p=>[p.id,p]));
  try {const items:unknown=JSON.parse(localStorage.getItem(storageKey)??'[]');if(Array.isArray(items))for(const item of items.slice(0,180)){
    const p=parseTool(item);installed.set(p.id,p);if(!catalog.has(p.id))catalog.set(p.id,p);
  }}catch{ /* damaged preferences leave included commands available */ }
  const dialog=document.createElement('dialog');dialog.className='customization-dialog';dialog.setAttribute('aria-label','Tool marketplace');
  dialog.innerHTML='<header><h2>Tool marketplace</h2><button data-customization-close>Close</button></header><input type="search" aria-label="Search marketplace" placeholder="Search tools"><label>Show <select aria-label="Show"><option>All</option><option>Available</option><option>Installed</option><option>Built-in</option></select></label><div class="market-list"></div><footer><button data-import>Import tool</button><input hidden type="file" accept=".json"><span role="status"></span></footer>';
  const search=dialog.querySelector('input')!,filter=dialog.querySelector('select')!,list=dialog.querySelector('.market-list')!,status=dialog.querySelector('[role=status]')!;
  document.body.append(dialog);
  function use(tool:ToolPackage){
    const editor=options.getEditor();if(!editor?.isEditable)return;
    const a=tool.action;
    try{
      if(a.type==='template')editor.chain().focus().insertContent(templateContent(a)).run();
      else if(a.type==='transform'){transformSelection(editor,a.operation);editor.view.focus();}
      else if(a.type==='date'){const now=new Date();const text=a.format==='date'?now.toLocaleDateString():a.format==='time'?now.toLocaleTimeString():now.toISOString();editor.chain().focus().insertContent({type:'text',text}).run();}
      else if(a.type==='component'){installComponentDefinition(a.definition);insertInteractive(editor,a.definition);editor.view.focus();}
      else if(a.type==='sketch')openSketch(file=>options.saveSketch(editor,file),options.report);
      else if(a.type==='statistics'){
        const {from,to}=editor.state.selection;
        const text=from===to?editor.getText():editor.state.doc.textBetween(from,to,' ');
        const words=text.trim().split(/\s+/u).filter(Boolean).length;
        status.textContent=(from===to?'Note':'Selection')+' · '+words+' words · '+Array.from(text).length+' characters · '+Math.ceil(words/220)+' min read';
        if(!dialog.open)dialog.showModal();
      }
    }catch(e){options.report(e);}
  }
  function refresh(){options.update([...installed.values()].map(p=>({id:'addon-'+p.id,label:p.name,detail:p.description,available:()=>Boolean(options.getEditor()?.isEditable),run:()=>use(p)})));}
  function change(tool:ToolPackage,remove=false){
    const next=new Map(installed);if(remove)next.delete(tool.id);else next.set(tool.id,tool);
    try {if(next.size>180)throw Error('Tool limit reached.');localStorage.setItem(storageKey,JSON.stringify([...next.values()]));}
    catch(e){status.textContent=e instanceof Error?e.message:'Device storage is unavailable.';return;}
    installed.clear();for(const [id,p] of next)installed.set(id,p);refresh();render();
    status.textContent=tool.name+(remove?' removed.':' installed.');
  }
  function button(title:string,fn:()=>void){const el=document.createElement('button');el.type='button';el.textContent=title;el.onclick=fn;return el;}
  function row(name:string,detail:string,kind:string,actions:HTMLElement[]){
    if(filter.value!=='All'&&filter.value!==kind)return;
    if(!(name+' '+detail).toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()))return;
    const row=document.createElement('div'),text=document.createElement('div'),description=document.createElement('small'),buttons=document.createElement('div');
    row.className='market-row';buttons.className='market-actions';text.textContent=name;description.textContent=detail;text.append(description);buttons.append(...actions);
    row.append(text,buttons);list.append(row);
  }
  function render(){list.replaceChildren();
    for(const p of catalog.values()){
      const saved=installed.get(p.id);
      const actions:HTMLElement[]=saved?[button('Use',()=>{dialog.close();use(saved);}),button('Remove',()=>change(saved,true))]:[button('Install',()=>change(p))];
      if(saved){(actions[0] as HTMLButtonElement).disabled=!options.getEditor()?.isEditable;if(p.version>saved.version)actions.push(button('Update',()=>change(p)));}
      row(p.name,p.description,saved?'Installed':'Available',actions);
    }
    for(const entry of options.core){const tag=document.createElement('small');tag.textContent='Included';const run=button('Use',()=>{dialog.close();options.runCore(entry.id);});run.disabled=!options.canRunCore(entry.id);row(entry.label,entry.category,'Built-in',[tag,run]);}
    if(!list.childElementCount)list.textContent='No matching tools.';
  }
  for(const el of options.openButtons)el.onclick=()=>{if(el.closest('#appearance-popover'))document.getElementById('appearance-toggle')?.click();const previous=el.closest('dialog');if(previous?.open)previous.close();render();dialog.showModal();search.focus();};
  dialog.querySelector<HTMLButtonElement>('[data-customization-close]')!.onclick=()=>dialog.close();search.oninput=render;filter.onchange=render;
  const file=dialog.querySelector<HTMLInputElement>('input[type=file]')!;
  dialog.querySelector<HTMLButtonElement>('[data-import]')!.onclick=()=>file.click();
  file.onchange=async()=>{try{const item=file.files?.[0];if(!item||item.size>500000)throw Error('Choose a tool manifest under 500 KB.');
    const p=parseTool(JSON.parse(await item.text()));const previous=catalog.get(p.id);
    if(previous && p.version<=previous.version && JSON.stringify(previous)!==JSON.stringify(p))throw Error('This tool ID and version already exist. Use a new version.');
    catalog.set(p.id,p);search.value=p.name;filter.value='All';render();status.textContent='Review the tool and select Install or Update.';
    }catch(e){status.textContent=e instanceof Error?e.message:'Could not read tool.';}file.value='';};
  refresh();
}
