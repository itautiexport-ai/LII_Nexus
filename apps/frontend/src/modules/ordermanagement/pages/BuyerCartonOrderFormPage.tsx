import { FmsAttachmentUpload } from "../../fms/components/FmsAttachments";
import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { cartonOrderApi } from "../api/cartonOrderApi";
import { fmsApi, FmsManager } from "../../fms/api/fmsApi";
import { BuyerOrderDefinitionFields } from "../../fms/components/BuyerOrderDefinitionFields";
import { buyerOrderFields, buyerOrderPayload, buyerOrderDisplayFields } from "../utils/buyerOrderFields";

export default function BuyerCartonOrderFormPage({ fms }: {fms?: FmsManager}) {
 const navigate = useNavigate();
 const [manager,setManager] = useState<FmsManager | null>(fms || null);
 const [error,setError] = useState("");
 const [loading,setLoading] = useState(false);
 const [formData,setFormData] = useState<Record<string,any>>({});
 const [uploadingFields,setUploadingFields] = useState<Record<string,boolean>>({});
 useEffect(() => {
   if (fms) {setManager(fms);return;}
   fmsApi.getAll().then(list => {
     const match=list.find(item => item.name?.replace(/\s+/g," ").trim().toLowerCase()==="buyer order to carton order");
     if (!match) throw new Error("Buyer Order FMS not found.");
     setManager(match);
   }).catch(() => setError("Unable to load Buyer Order form. Please reload."));
 },[fms]);
 const definition=useMemo(() => buyerOrderFields(manager?.formFields),[manager]);
 const handleSubmit=async (event:React.FormEvent) => {
   event.preventDefault();
   if (!manager || Object.values(uploadingFields).some(Boolean)) return;
   const payload=buyerOrderPayload(formData,definition);
   for (const field of definition.fields) {
     if (field.required && ["image","document","file"].includes(field.type) && !payload[field.name]?.fileUrl) {
       setError(`Please upload "${field.label}" before submitting.`);return;
     }
   }
   if (!payload.erpOrderNumber) {setError("ERP Order Number is required.");return;}
   setLoading(true);setError("");
   try {
     await cartonOrderApi.create(payload);
     try {
       await fmsApi.startInstance(manager.id,payload.erpOrderNumber,payload);
     } catch (error) {
       console.error("Failed to start FMS instance:",error);
       setError("Carton order was saved, but FMS could not start. Check the saved order before retrying to avoid duplicates.");return;
     }
     alert("Carton order created and FMS instance started successfully!");navigate("/admin/fms");
   } catch (error) {console.error(error);setError("Failed to create carton order.");}
   finally {setLoading(false);}
 };
 if (!manager) return <div role="status">{error || "Loading Buyer Order form…"}</div>;
 return <div style={{padding:"2rem",maxWidth:660,margin:"0 auto"}}>
   <h2>New Buyer Order to Carton Order</h2>
   {error && <p role="alert" style={{color:"#b91c1c"}}>{error}</p>}
   <form onSubmit={handleSubmit} style={{display:"flex",flexDirection:"column",gap:"1rem"}}>
     <BuyerOrderDefinitionFields fields={buyerOrderDisplayFields(definition)} formData={formData} setFormData={setFormData} uploadingFields={uploadingFields} setUploadingFields={setUploadingFields}/>
     <FmsAttachmentUpload formData={formData} setFormData={setFormData} setUploadingFields={setUploadingFields}/>
     <div style={{display:"flex",gap:12,justifyContent:"flex-end"}}>
       <button type="button" onClick={() => navigate("/admin/fms")}>Cancel</button>
       <button type="submit" disabled={loading || Object.values(uploadingFields).some(Boolean)}>{loading ? "Saving…" : "Save Order"}</button>
     </div>
   </form>
 </div>;
}
