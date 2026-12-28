import {ReactNode,useCallback,useEffect,useRef,useState,useSyncExternalStore} from "react";
import {getLastRequestId,getPendingDataRequestsSince,subscribeActivity} from "../performance/requestActivity";
import {LoadingSkeleton,skeletonForPath,isGalleryLoadingPath} from "./LoadingSkeleton";

// Only the first read cycle of this route can cover the page. Refreshes/saves keep content visible.
export function InitialPageLoad({children,path,disabled=false}:{children:ReactNode;path:string;disabled?:boolean}) {
 disabled = disabled || !isGalleryLoadingPath(path);
 const [since]=useState(getLastRequestId);
 const read=useCallback(()=>disabled?0:getPendingDataRequestsSince(since),[since,disabled]);
 const pending=useSyncExternalStore(subscribeActivity,read,()=>0);
 const [finished,setFinished]=useState(false),[show,setShow]=useState(false);
 const seen=useRef(false);
 useEffect(()=>{
  if(finished||disabled)return;
  if(pending){seen.current=true;const timer=setTimeout(()=>setShow(true),120);return()=>clearTimeout(timer);}
  const timer=setTimeout(()=>{setFinished(true);setShow(false);},seen.current?80:300);
  return()=>clearTimeout(timer);
 },[pending,finished,disabled]);
 const covered=!disabled&&!finished&&show;
 return <div className="nexus-initial-load" aria-busy={!disabled&&!finished&&pending>0}>
  {covered&&<LoadingSkeleton variant={skeletonForPath(path)}/>}
  <div className={covered?"nexus-initial-content--hidden":undefined} {...(covered ? {inert:""} : {})} aria-hidden={covered||undefined}>{children}</div>
 </div>;
}
