import React, { useEffect, useState } from "react";
import { SecurityVisitorEntryRecord } from "../api/securityCustomApi";
import { formatIndianDateTime } from "../../../shared/utils/dateUtils";
import { visitorTimeInputValue, visitorTimeInputToIso } from "../utils/visitorTimes";

export function VisitorTimeDialog({ record, mode, onClose, onSave }: {
 record: SecurityVisitorEntryRecord; mode: "checkout" | "edit";
 onClose: () => void; onSave: (times: {inTime?: string; outTime?: string}) => Promise<void>;
}) {
 const [now,setNow] = useState(() => new Date());
 const [manual,setManual] = useState(mode === "edit");
 const [entry,setEntry] = useState(() => visitorTimeInputValue(record.in_time));
 const [exit,setExit] = useState(() => visitorTimeInputValue(record.out_time || new Date()));
 const [saving,setSaving] = useState(false), [error,setError] = useState("");
 useEffect(() => {const timer=setInterval(()=>setNow(new Date()),1000);return ()=>clearInterval(timer);},[]);
 useEffect(() => {const escape=(event: KeyboardEvent)=>{if(event.key==='Escape'&&!saving)onClose();};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[saving,onClose]);
 const inputStyle: React.CSSProperties={width:"100%",boxSizing:"border-box",padding:10,border:"1px solid #cbd5e1",borderRadius:6,marginTop:6};
 const submit=async(event:React.FormEvent)=>{
   event.preventDefault();setError("");
   try {
     const times=mode==='edit'?{inTime:visitorTimeInputToIso(entry),...(record.out_time?{outTime:visitorTimeInputToIso(exit)}:{})}:manual?{outTime:visitorTimeInputToIso(exit)}:{};
     setSaving(true);await onSave(times);onClose();
   }catch(caught:any){setError(caught.response?.data?.error?.message || caught.response?.data?.error || caught.message || 'Unable to save visit time.');}
   finally{setSaving(false);}
 };
 return <div style={{position:"fixed",inset:0,zIndex:10000,background:"rgba(15,23,42,.55)",display:"flex",alignItems:"center",justifyContent:"center",padding:12}}>
  <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="visitor-time-title" style={{width:500,maxWidth:"100%",maxHeight:"calc(100dvh - 24px)",display:"flex",flexDirection:"column",background:"white",borderRadius:12,overflow:"hidden",boxSizing:"border-box"}}>
   <header style={{padding:16,borderBottom:"1px solid #e2e8f0",display:"flex",justifyContent:"space-between",gap:12,flexShrink:0}}>
    <h2 id="visitor-time-title" style={{fontSize:18,margin:0}}>{mode==='checkout'?'Check Out Visitor':'Edit visit times'}</h2>
    <button type="button" onClick={onClose} disabled={saving} aria-label="Close time dialog">✕</button>
   </header>
   <div style={{padding:16,overflowY:"auto",minHeight:0,overflowWrap:"anywhere"}}>
    <p style={{marginTop:0}}><strong>{record.visitor_name}</strong></p>
    {mode==='checkout'&&<><p>Entry (IST): {formatIndianDateTime(record.in_time)}</p>
     <label><input type="checkbox" checked={manual} onChange={event=>{setManual(event.target.checked);setExit(visitorTimeInputValue(new Date()));}} disabled={saving}/> Set exit date/time manually (IST)</label>
     {!manual&&<p role="status">Current exit time (IST): {formatIndianDateTime(now)}</p>}
    </>}
    {mode==='edit'&&<label style={{display:"block",marginBottom:14}}>Entry date/time (IST)
     <input type="datetime-local" step="1" required value={entry} max={visitorTimeInputValue(now)} onChange={event=>setEntry(event.target.value)} disabled={saving} style={inputStyle}/>
    </label>}
    {((mode==='checkout'&&manual)||(mode==='edit'&&record.out_time))&&<label style={{display:"block",marginTop:14}}>Exit date/time (IST)
     <input type="datetime-local" step="1" required value={exit} min={mode==='edit'?entry:visitorTimeInputValue(record.in_time)} max={visitorTimeInputValue(now)} onChange={event=>setExit(event.target.value)} disabled={saving} style={inputStyle}/>
    </label>}
    {error&&<p role="alert" style={{color:"#b91c1c"}}>{error}</p>}
   </div>
   <footer style={{padding:16,borderTop:"1px solid #e2e8f0",display:"flex",justifyContent:"flex-end",gap:10,flexWrap:"wrap",flexShrink:0}}>
    <button type="button" onClick={onClose} disabled={saving}>Cancel</button>
    <button type="submit" disabled={saving}>{saving?'Saving…':mode==='checkout'?'Confirm Check Out':'Save visit times'}</button>
   </footer>
  </form>
 </div>;
}
