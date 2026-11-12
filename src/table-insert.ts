import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { createTable } from '@tiptap/extension-table';
import { paragraphTargets } from './paragraph-typography.ts';

export const MAX_STARTING_TABLE_ROWS=20,MAX_STARTING_TABLE_COLUMNS=12;
export interface StartingTable {rows:number;columns:number;header:boolean}
export function validStartingTable(value:StartingTable){
 return Number.isInteger(value.rows)&&value.rows>=1&&value.rows<=MAX_STARTING_TABLE_ROWS&&Number.isInteger(value.columns)&&value.columns>=1&&value.columns<=MAX_STARTING_TABLE_COLUMNS&&typeof value.header==='boolean';
}
export function tableInsertionTarget(editor:Editor){
 if(editor.isDestroyed||!editor.isEditable)return null;
 const {targets,unsupported}=paragraphTargets(editor),last=targets.at(-1);
 if(unsupported||!last||!editor.schema.nodes.table)return null;
 const position=last.position+last.node.nodeSize,$position=editor.state.doc.resolve(position);
 return $position.parent.canReplaceWith($position.index(),$position.index(),editor.schema.nodes.table)?position:null;
}
/** Insert after selected prose; never replace the words used to choose a location. */
export function insertStartingTable(editor:Editor,options:StartingTable,expectedDoc?:PMNode){
 if(!validStartingTable(options))throw Error('Start with 1–20 rows and 1–12 columns.');
 if(expectedDoc&&!editor.state.doc.eq(expectedDoc))throw Error('The note changed. Choose the paragraph and reopen Insert table.');
 const position=tableInsertionTarget(editor);
 if(position===null)throw Error('Choose an editable paragraph or heading outside tables and code blocks.');
 const table=createTable(editor.schema,options.rows,options.columns,options.header);
 const tr=closeHistory(editor.state.tr).insert(position,table);
 tr.setSelection(TextSelection.near(tr.doc.resolve(position+4))).scrollIntoView();
 editor.view.dispatch(tr);editor.view.dispatch(closeHistory(editor.state.tr));
 return true;
}
