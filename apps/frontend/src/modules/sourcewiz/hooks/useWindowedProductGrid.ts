import {useLayoutEffect,useRef,useState} from "react";
export const PRODUCT_CARD_HEIGHT=340;
const GAP=20,STRIDE=PRODUCT_CARD_HEIGHT+GAP,OVERSCAN=3;
export function productGridWindow(count:number,columns:number,offset:number,height:number) {
 const totalRows=Math.ceil(count/columns);
 const firstRow=Math.min(Math.max(0,totalRows-1),Math.max(0,Math.floor(offset/STRIDE)-OVERSCAN));
 const lastRow=Math.min(totalRows,Math.max(firstRow+1,Math.ceil((offset+height)/STRIDE)+OVERSCAN));
 return {start:firstRow*columns,end:Math.min(count,lastRow*columns),top:firstRow?firstRow*STRIDE-GAP:0,bottom:lastRow<totalRows?(totalRows-lastRow)*STRIDE-GAP:0};
}
export function useWindowedProductGrid(count:number,resetKey:string) {
 const grid=useRef<HTMLDivElement>(null),previousKey=useRef(resetKey);
 const [window,setWindow]=useState({key:resetKey,count,start:0,end:50,top:0,bottom:0});
 useLayoutEffect(()=>{
  const element=grid.current;if(!element)return;let frame:number|null=null;
  const measure=()=>{
   frame=null;const rect=element.getBoundingClientRect();
   const tracks=getComputedStyle(element).gridTemplateColumns.split(/\s+/).filter(Boolean);
   const columns=Math.max(1,tracks.length);
   let parent=element.parentElement;
   while(parent&&!/(auto|scroll)/.test(getComputedStyle(parent).overflowY))parent=parent.parentElement;
   const viewportTop=parent?parent.getBoundingClientRect().top:0;
   const height=parent?parent.clientHeight:globalThis.innerHeight;
   const next={key:resetKey,count,...productGridWindow(count,columns,Math.max(0,viewportTop-rect.top),height)};
   setWindow(previous=>Object.keys(next).every(key=>(previous as any)[key]===(next as any)[key])?previous:next);
  };
  const schedule=()=>{if(frame===null)frame=requestAnimationFrame(measure)};
  if(previousKey.current!==resetKey && element.getBoundingClientRect().top<0)element.scrollIntoView({block:"start"});
  previousKey.current=resetKey;
  measure();globalThis.addEventListener("scroll",schedule,true);globalThis.addEventListener("resize",schedule);
  const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(schedule):null;observer?.observe(element);
  return()=>{if(frame!==null)cancelAnimationFrame(frame);observer?.disconnect();globalThis.removeEventListener("scroll",schedule,true);globalThis.removeEventListener("resize",schedule);};
 },[count,resetKey]);
 return {grid,...(window.key===resetKey&&window.count===count?window:{start:0,end:Math.min(50,count),top:0,bottom:0})};
}
