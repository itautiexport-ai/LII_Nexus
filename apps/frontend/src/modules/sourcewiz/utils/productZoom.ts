type ImageBox = {left:number;top:number;width:number;height:number;naturalWidth:number;naturalHeight:number};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
// Match object-fit:contain, including the white letterbox around wide/tall photos.
export function productZoomGeometry(box:ImageBox,x:number,y:number,viewportWidth:number,viewportHeight:number) {
 if(!box.width||!box.height||!box.naturalWidth||!box.naturalHeight)return null;
 const scale=Math.min(box.width/box.naturalWidth,box.height/box.naturalHeight);
 const width=box.naturalWidth*scale,height=box.naturalHeight*scale;
 const left=box.left+(box.width-width)/2,top=box.top+(box.height-height)/2;
 if(x<left||x>left+width||y<top||y>top+height)return null;
 const size=Math.min(300,viewportWidth-24,viewportHeight-24);
 if(size<80)return null;
 const zoom=2.5;
 return {size,left:clamp(x-size/2,12,viewportWidth-size-12),top:clamp(y-size/2,12,viewportHeight-size-12),
  backgroundWidth:width*zoom,backgroundHeight:height*zoom,
  backgroundX:size/2-(x-left)*zoom,backgroundY:size/2-(y-top)*zoom};
}
