import {ImgHTMLAttributes,PointerEvent,useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {CatalogueCardImage} from "./CatalogueCardImage";
import {productZoomGeometry} from "../utils/productZoom";
import "./productZoom.css";

type Lens=NonNullable<ReturnType<typeof productZoomGeometry>>&{url:string;previewUrl:string};
type Props=ImgHTMLAttributes<HTMLImageElement>&{zoomSrc?:string;fallbackSrc?:string;priority?:boolean;shimmer?:boolean};

// The original image is requested only while hovering; cards retain lazy thumbnails.
export function ProductImageZoom({zoomSrc,...props}:Props) {
 const [lens,setLens]=useState<Lens|null>(null);
 const frame=useRef<number|null>(null);
 const close=()=>{if(frame.current!==null)cancelAnimationFrame(frame.current);frame.current=null;setLens(null);};
 useEffect(()=>{
  close();
  window.addEventListener("scroll",close,true);window.addEventListener("resize",close);
  return()=>{if(frame.current!==null)cancelAnimationFrame(frame.current);window.removeEventListener("scroll",close,true);window.removeEventListener("resize",close);};
 },[props.src,zoomSrc]);
 const move=(event:PointerEvent<HTMLSpanElement>)=>{
  if(event.pointerType!=="mouse"||!window.matchMedia("(hover: hover) and (pointer: fine)").matches){close();return;}
  const image=event.currentTarget.querySelector("img");
  if(!image?.complete||!image.naturalWidth){close();return;}
  const rect=image.getBoundingClientRect();
  const geometry=productZoomGeometry({left:rect.left,top:rect.top,width:rect.width,height:rect.height,naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight},event.clientX,event.clientY,window.innerWidth,window.innerHeight);
  if(!geometry){close();return;}
  // If the card fell back after a load error, magnify that actual image instead.
  const displayed=image.getAttribute("src")||"";
  const url=displayed===props.src ? zoomSrc||displayed : displayed;
  if(!url){close();return;}
  if(frame.current!==null)cancelAnimationFrame(frame.current);
  frame.current=requestAnimationFrame(()=>{frame.current=null;setLens({...geometry,url,previewUrl:displayed});});
 };
 return <span className="nexus-product-zoom" onPointerEnter={move} onPointerMove={move} onPointerLeave={close} onPointerCancel={close}>
  <CatalogueCardImage {...props}/>
  {lens&&createPortal(<div aria-hidden="true" data-product-zoom-lens className="nexus-product-zoom-lens" style={{
   width:lens.size,height:lens.size,left:lens.left,top:lens.top,
   backgroundImage:`url(${JSON.stringify(lens.previewUrl)})`,backgroundSize:`${lens.backgroundWidth}px ${lens.backgroundHeight}px`,backgroundPosition:`${lens.backgroundX}px ${lens.backgroundY}px`
  }}><img src={lens.url} alt="" decoding="async" onError={event=>{event.currentTarget.style.visibility="hidden";}} style={{position:"absolute",maxWidth:"none",width:lens.backgroundWidth,height:lens.backgroundHeight,left:lens.backgroundX,top:lens.backgroundY}}/></div>,document.body)}
 </span>;
}
