import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { closeHistory } from '@tiptap/pm/history';
import { validSchemaStyle, validSchemaPolicy, type SchemaStyle } from './document-schema.ts';

export const TYPOGRAPHY_KEYS=['fontFamily','fontSize','lineHeight','spacing'] as const;
export type TypographyKey=typeof TYPOGRAPHY_KEYS[number];
export type TypographyChange={fontFamily?:SchemaStyle['fontFamily']|null;fontSize?:number|null;lineHeight?:number|null;spacing?:number|null};

export function paragraphTargets(editor:Editor){
 const targets:{node:PMNode;position:number}[]=[];let unsupported=false;
 const selection=editor.state.selection;
 if(selection.empty){
  for(let depth=selection.$from.depth;depth>0;depth--){
   const node=selection.$from.node(depth);
   if(['table','codeBlock'].includes(node.type.name))unsupported=true;
   if(['paragraph','heading'].includes(node.type.name))targets.push({node,position:selection.$from.before(depth)});
  }
 }else{
  for(let depth=selection.$from.depth;depth>0;depth--)if(['table','codeBlock'].includes(selection.$from.node(depth).type.name))unsupported=true;
  editor.state.doc.nodesBetween(selection.from,selection.to,(node,position)=>{
   if(['table','codeBlock'].includes(node.type.name)){unsupported=true;return false;}
   if(['paragraph','heading'].includes(node.type.name)){targets.push({node,position});return false;}
   return true;
  });
 }
 return{targets,unsupported};
}
export function controlledTypography(editor:Editor):TypographyKey[]{
 const policy=editor.state.doc.attrs.schemaPolicy;
 return validSchemaPolicy(policy)&&policy.mode==='automatic'?TYPOGRAPHY_KEYS.filter(key=>policy.enabledRules.includes(key)):[];
}

/** Manual typography shares the existing document schema attributes and history. */
export function applyParagraphTypography(editor:Editor,change:TypographyChange|null,expectedDoc?:PMNode){
 if(!editor.isEditable)throw Error('The note is no longer editable.');
 if(expectedDoc&&!editor.state.doc.eq(expectedDoc))throw Error('The note changed. Select the paragraphs and reopen Paragraph appearance.');
 const properties=change===null?Object.fromEntries(TYPOGRAPHY_KEYS.map(key=>[key,null])):change;
 if(!properties||typeof properties!=='object'||Array.isArray(properties)||Object.keys(properties).some(key=>!TYPOGRAPHY_KEYS.includes(key as TypographyKey))||!validSchemaStyle(Object.fromEntries(Object.entries(properties).filter(([,value])=>value!==null))))throw Error('Use supported typefaces, size 10–96, line height 1–3 and spacing 0–96.');
 if(controlledTypography(editor).some(key=>Object.hasOwn(properties,key)))throw Error('Automatic schema rules control this typography. Change those rules in Schemas & layout first.');
 const {targets,unsupported}=paragraphTargets(editor);
 if(unsupported||!targets.length)throw Error('Choose paragraphs or headings outside tables and code blocks.');
 const tr=closeHistory(editor.state.tr);let changed=0;
 for(const {node,position}of targets){
  if(node.attrs.schemaStyle!=null&&!validSchemaStyle(node.attrs.schemaStyle))throw Error('This paragraph has unsupported styling. It was left unchanged.');
  const original=validSchemaStyle(node.attrs.schemaStyle)?node.attrs.schemaStyle:{};
  const style:SchemaStyle={...original};
  for(const [key,value]of Object.entries(properties)){
   if(value===null)delete style[key as TypographyKey];else Object.assign(style,{[key]:value});
  }
  if(JSON.stringify(style)===JSON.stringify(original))continue;
  tr.setNodeMarkup(position,undefined,{...node.attrs,schemaStyle:Object.keys(style).length?style:null});changed++;
 }
 if(changed){editor.view.dispatch(tr);editor.view.dispatch(closeHistory(editor.state.tr));}
 return changed;
}
