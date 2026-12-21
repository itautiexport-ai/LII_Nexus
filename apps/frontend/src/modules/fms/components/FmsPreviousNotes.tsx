import React from "react";
export function FmsPreviousNotes({notes}: {notes?: any[]}) {
 if (!notes?.length) return null;
 return <section style={{margin:"12px 0",padding:12,background:"#fffbeb",border:"1px solid #fde68a",borderRadius:8,overflowWrap:"anywhere"}} aria-label="Previous step notes">
   <h4 style={{margin:"0 0 8px"}}>Previous step notes (read-only)</h4>
   {notes.map(note => <article key={note.id} style={{marginTop:8}}>
     <strong>Step {note.sequenceOrder}: {note.stepName}</strong>
     {note.authorName && <div>By {note.authorName}</div>}
     <p style={{whiteSpace:"pre-wrap",margin:"4px 0"}}>{note.text}</p>
   </article>)}
 </section>;
}
