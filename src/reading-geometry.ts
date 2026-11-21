export interface TextRun{start:number;end:number;text:string}
export function pdfTextRuns(items:{str:string;hasEOL?:boolean}[]){let offset=0;return items.map(item=>{const run={start:offset,end:offset+item.str.length,text:item.str};offset=run.end+1;return run;});}
export function intersectRuns(runs:TextRun[],start:number,end:number,quote:string,text:string){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||text.slice(start,end)!==quote)return [];
 return runs.flatMap((run,index)=>{const from=Math.max(start,run.start),to=Math.min(end,run.end);return to>from?[{index,from:from-run.start,to:to-run.start}]:[];});
}
