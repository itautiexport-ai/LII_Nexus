import {useCallback,useEffect,useRef,useState,useTransition} from "react";
import {LoadingSpinner} from "../../../shared/components/LoadingSkeleton";
export const GALLERY_BATCH_SIZE=50;
export function useInfiniteProductBatch<T>(products:T[],resetKey:string) {
 const [state,setState]=useState({key:resetKey,limit:GALLERY_BATCH_SIZE});
 const [pending,startTransition]=useTransition();
 const [scheduled,setScheduled]=useState(false);
 const frame=useRef<number|null>(null),locked=useRef(false),generation=useRef(resetKey);
 const effectiveLimit=state.key===resetKey?state.limit:GALLERY_BATCH_SIZE;
 const remaining=Math.max(0,products.length-effectiveLimit);
 useEffect(()=>{
  generation.current=resetKey;locked.current=false;setScheduled(false);
  setState({key:resetKey,limit:GALLERY_BATCH_SIZE});
  return()=>{if(frame.current!==null)cancelAnimationFrame(frame.current);frame.current=null;locked.current=false;};
 },[resetKey]);
 useEffect(()=>{if(!pending && frame.current===null){locked.current=false;setScheduled(false);}},[state,pending]);
 const more=useCallback(()=>{
  if(locked.current || !remaining || pending)return;
  locked.current=true;setScheduled(true);const key=resetKey;
  frame.current=requestAnimationFrame(()=>{
   frame.current=null;if(generation.current!==key)return;
   startTransition(()=>setState(previous=>({key,limit:(previous.key===key?previous.limit:GALLERY_BATCH_SIZE)+GALLERY_BATCH_SIZE})));
  });
 },[remaining,pending,resetKey]);
 return {visible:products.slice(0,effectiveLimit),remaining,more,loadingMore:scheduled||pending};
}
export function AutoProductBatch({remaining,more,loading}:{remaining:number;more:()=>void;loading:boolean}) {
 const sentinel=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const element=sentinel.current;if(!element||remaining<=0||loading)return;
  if(typeof IntersectionObserver!=="undefined") {
   const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))more();},{rootMargin:"500px 0px"});
   observer.observe(element);return()=>observer.disconnect();
  }
  // Accessible auto-scroll fallback for older browsers; no permanent load button.
  const check=()=>{const box=element.getBoundingClientRect();if(box.top<innerHeight+500&&box.bottom>0)more();};
  window.addEventListener("scroll",check,true);window.addEventListener("resize",check);check();
  return()=>{window.removeEventListener("scroll",check,true);window.removeEventListener("resize",check);};
 },[remaining,more,loading]);
 return <div ref={sentinel} className="nexus-batch-sentinel" data-remaining={remaining}>{loading&&<LoadingSpinner/>}{remaining===0&&<p style={{textAlign:"center",color:"#64748b",fontSize:13}}>All matching products shown.</p>}</div>;
}
