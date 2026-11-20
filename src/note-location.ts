export interface NoteLocation {id:string;folderId:string|null}
interface Options {
  current():NoteLocation|null;
  blocked():boolean;
  version():number;
  save():Promise<void>;
  reveal(note:NoteLocation,owns:()=>boolean):Promise<void>;
  changed():void;
  error(reason:unknown):void;
}
export function createNoteLocator(o:Options){
  let pending=false;
  async function run(){
    const current=o.current();if(pending||o.blocked()||!current)return;
    const note={id:current.id,folderId:current.folderId};
    const version=o.version(),owns=()=>{const current=o.current();return version===o.version()&&!o.blocked()&&current?.id===note.id&&current.folderId===note.folderId;};
    pending=true;o.changed();
    try{await o.save();if(owns())await o.reveal(note,owns);}
    catch(reason){o.error(reason);}
    finally{pending=false;o.changed();}
  }
  return{run,get pending(){return pending;}};
}
