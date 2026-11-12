import type { Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';

const presentationMarks=['bold','italic','underline','strike','highlight','code','subscript','superscript','textStyle'];

export function canClearTextFormatting(editor:Editor){
 if(editor.isDestroyed||!editor.isEditable)return false;
 const {selection,storedMarks,doc}=editor.state,types=presentationMarks.map(name=>editor.schema.marks[name]).filter(Boolean);
 return selection.empty
  ? (storedMarks??selection.$from.marks()).some(mark=>types.includes(mark.type))
  : selection.ranges.some(range=>types.some(type=>doc.rangeHasMark(range.$from.pos,range.$to.pos,type)));
}

/** Clear presentation only. Removing a destination belongs to the Unlink action. */
export function clearTextFormatting(editor:Editor){
 if(!canClearTextFormatting(editor))return false;
 const {selection}=editor.state,tr=closeHistory(editor.state.tr);
 for(const name of presentationMarks){
  const type=editor.schema.marks[name];if(!type)continue;
  if(selection.empty)tr.removeStoredMark(type);
  else for(const range of selection.ranges)tr.removeMark(range.$from.pos,range.$to.pos,type);
 }
 editor.view.dispatch(tr);editor.view.dispatch(closeHistory(editor.state.tr));
 return true;
}
