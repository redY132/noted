import type { Editor, JSONContent } from '@tiptap/core';
import { validateComponentDefinition, type ComponentDefinition } from './component-runtime-types.ts';
export type ToolAction =
 | {type:'template';blocks: {kind:'paragraph'|'heading'|'task'|'bullet'|'quote'|'code';text:string}[]}
 | {type:'transform';operation:'upper'|'lower'|'title'|'sort'|'unique'}
 | {type:'date';format:'date'|'time'|'timestamp'}
 | {type:'component';definition:ComponentDefinition}
 | {type:'sketch'|'statistics'};
export interface ToolPackage {formatVersion:1;id:string;version:number;name:string;description:string;action:ToolAction}
function record(value:unknown):value is Record<string,unknown> {return !!value && typeof value==='object' && !Array.isArray(value);}
function member<T extends string>(value:unknown,choices:readonly T[]):value is T {return typeof value==='string' && choices.includes(value as T);}
export function parseTool(value:unknown):ToolPackage {
  if(!record(value)||value.formatVersion!==1||typeof value.id!=='string'||!/^[a-z][a-z0-9-]{0,55}$/.test(value.id)||
     typeof value.version!=='number'||!Number.isSafeInteger(value.version)||value.version<1||
     typeof value.name!=='string'||!value.name.trim()||value.name.length>80||typeof value.description!=='string'||value.description.length>300||!record(value.action)) throw Error('Invalid Noted tool manifest.');
  const a=value.action;
  let action:ToolAction;
  if(a.type==='template' && Array.isArray(a.blocks) && a.blocks.length>0 && a.blocks.length<=60){
    const blocks=a.blocks.map(b=>{if(!record(b)||!member(b.kind,['paragraph','heading','task','bullet','quote','code'] as const)||typeof b.text!=='string'||b.text.length>4000)throw Error('Invalid template block.');return {kind:b.kind,text:b.text};});
    action={type:'template',blocks};
  }else if(a.type==='transform' && member(a.operation,['upper','lower','title','sort','unique'] as const)) action={type:'transform',operation:a.operation};
  else if(a.type==='date' && member(a.format,['date','time','timestamp'] as const)) action={type:'date',format:a.format};
  else if(a.type==='sketch'||a.type==='statistics') action={type:a.type};
  else if(a.type==='component') action={type:'component',definition:validateComponentDefinition(a.definition)};
  else throw Error('Unsupported tool action.');
  return {formatVersion:1,id:value.id,version:value.version,name:value.name,description:value.description,action};
}
export function templateContent(action:Extract<ToolAction,{type:'template'}>):JSONContent[]{
  return action.blocks.map(({kind,text})=>{
    const content:JSONContent[]=text?[{type:'text',text}]:[];
    const p={type:'paragraph',content};
    if(kind==='heading')return {type:'heading',attrs:{level:2},content};
    if(kind==='code')return {type:'codeBlock',content};
    if(kind==='quote')return {type:'blockquote',content:[p]};
    if(kind==='task')return {type:'taskList',content:[{type:'taskItem',attrs:{checked:false},content:[p]}]};
    if(kind==='bullet')return {type:'bulletList',content:[{type:'listItem',content:[p]}]};
    return p;
  });
}
export function transformSelection(editor:Editor,operation:Extract<ToolAction,{type:'transform'}>['operation']){
  const {from,to,$from,$to,empty}=editor.state.selection;
  if(empty||!$from.sameParent($to)||!$from.parent.isTextblock)throw Error('Select text within a single block.');
  const tr=editor.state.tr;
  if(operation==='sort'||operation==='unique'){
    const content=$from.parent.content.cut($from.parentOffset,$to.parentOffset);
    const lines:typeof content[]=[];
    let start=0;
    content.forEach((node,offset)=>{
      if(node.type.name==='hardBreak'){lines.push(content.cut(start,offset));start=offset+node.nodeSize;}
    });
    // Code blocks store line breaks inside a single unmarked text node.
    if($from.parent.type.name==='codeBlock'){
      const rows=content.textBetween(0,content.size).split('\n');
      const next=operation==='sort'?rows.sort((a,b)=>a.localeCompare(b)):[...new Set(rows)];
      tr.insertText(next.join('\n'),from,to);
    }else{
      lines.push(content.cut(start));
      const label=(line:typeof content)=>line.textBetween(0,line.size);
      const result=operation==='sort'?lines.sort((a,b)=>label(a).localeCompare(label(b))):
        lines.filter((line,index)=>!lines.slice(0,index).some(earlier=>earlier.eq(line)));
      let replacement=content.cut(0,0);
      for(const [index,line] of result.entries()){
        if(index)replacement=replacement.addToEnd(editor.schema.nodes.hardBreak.create());
        replacement=replacement.append(line);
      }
      tr.replaceWith(from,to,replacement);
    }
  }else{
    editor.state.doc.nodesBetween(from,to,(node,pos)=>{
      if(!node.isText || !node.text)return;
      const a=Math.max(from,pos),b=Math.min(to,pos+node.nodeSize);
      const text=node.text.slice(a-pos,b-pos);
      const value=operation==='upper'?text.toLocaleUpperCase():operation==='lower'?text.toLocaleLowerCase():
        text.replace(/\p{L}[\p{L}\p{M}'’-]*/gu,word=>word[0].toLocaleUpperCase()+word.slice(1).toLocaleLowerCase());
      if(text!==value)tr.replaceWith(tr.mapping.map(a),tr.mapping.map(b),editor.schema.text(value,node.marks));
    });
  }
  if(tr.docChanged)editor.view.dispatch(tr);
}
