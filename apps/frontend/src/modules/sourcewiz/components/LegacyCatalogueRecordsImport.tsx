import React, { useState } from "react";
import { catalogueRecordsApi } from "../api/catalogueRecordsApi";
import { catalogueError } from "../api/catalogueProductsApi";
import type { CatalogueRecord } from "../pages/SourcewizCatalogueHistoryPage";

// Transition only: read existing legacy drafts. New business data is never written to browser storage.
export default function LegacyCatalogueRecordsImport({onComplete}:{onComplete:()=>void}) {
  const [legacy,setLegacy]=useState<CatalogueRecord[]>(()=>{
    try { const value=JSON.parse(localStorage.getItem('lii_created_catalogues')||'[]');return Array.isArray(value)?value:[]; }
    catch { return []; }
  });
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  if(!legacy.length)return null;
  const migrate=async()=>{
    setBusy(true);setMessage('Copying existing browser drafts to the shared database…');
    try {
      for(const record of legacy){
        let existing:CatalogueRecord|undefined;
        try{existing=await catalogueRecordsApi.get(record.id);}catch(error:any){if(error.response?.status!==404)throw error;}
        if(existing){
          if(existing.catalogueName!==record.catalogueName||JSON.stringify(existing.productIds||[])!==JSON.stringify(record.productIds||[]))throw new Error('A different database catalogue has the same ID. Browser drafts were retained for review.');
          continue;
        }
        const {createdBy,createdByEmail,createdAt,...data}=record;
        await catalogueRecordsApi.save({...data,version:undefined,createdAt,sourceCreatedAt:createdAt,sourceCreatedBy:createdBy,sourceCreatedByEmail:createdByEmail} as CatalogueRecord);
      }
      // Verify every record before removing the old browser copy.
      for(const record of legacy)await catalogueRecordsApi.get(record.id);
      localStorage.removeItem('lii_created_catalogues');setLegacy([]);onComplete();
    } catch(error){setMessage(catalogueError(error));}finally{setBusy(false);}
  };
  return <div role="status" style={{padding:16,background:'#fff7ed',marginBottom:16}}>
    <p>{legacy.length} previous browser drafts found. Copy them to the shared database; the browser copy is removed only after successful verification.</p>
    <button disabled={busy} onClick={migrate}>{busy?'Importing…':'Import previous drafts into database'}</button>
    {message&&<p>{message}</p>}
  </div>;
}
