import React, { useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import "./FmsDialogs.css";

type Attachment = { fileUrl: string; fileName: string; mimetype?: string };
export function collectFmsAttachments(data: unknown): Attachment[] {
  const files: Attachment[] = [], seen = new Set<string>();
  const visit = (value: any, depth: number) => {
    if (!value || typeof value !== "object" || depth > 8) return;
    if (typeof value.fileUrl === "string") {
      const url = value.fileUrl.trim();
      if ((/^https?:\/\//i.test(url) || /^\/?uploads\//.test(url)) && !seen.has(url)) {
        seen.add(url);
        files.push({fileUrl: url, fileName: value.fileName || url.split("/").pop() || "Attachment", mimetype: value.mimetype});
      }
      return;
    }
    Object.values(value).forEach(item => visit(item, depth + 1));
  };
  visit(data, 0);
  return files;
}
export function FmsAttachments({ data }: {data: unknown}) {
  const files = collectFmsAttachments(data);
  if (!files.length) return null;
  return <section className="fms-attachments" aria-label="Order attachments">
    <h4>Order attachments</h4>
    <div className="fms-attachment-list">{files.map(file => <a key={file.fileUrl} href={getAssetUrl(file.fileUrl)} target="_blank" rel="noopener noreferrer">
      {(/\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.test(file.fileUrl)) && <img src={getAssetUrl(file.fileUrl)} alt="" loading="lazy" />}
      <span>{file.fileName}</span><small>Open / Download ↗</small>
    </a>)}</div>
  </section>;
}
export function validateFmsFile(file: Pick<File, "name" | "size">): string {
  if (!/\.(png|jpe?g|webp|gif|heic|heif|pdf|xlsx?|csv)$/i.test(file.name)) return "Select an image, PDF, Excel or CSV file.";
  return file.size > 10 * 1024 * 1024 ? "Each file must be 10 MB or smaller." : "";
}
export function FmsAttachmentUpload({formData, setFormData, setUploadingFields}: {
 formData: Record<string, any>; setFormData: React.Dispatch<React.SetStateAction<Record<string, any>>>;
 setUploadingFields: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}) {
 const [busy,setBusy] = useState(false), [error,setError] = useState("");
 const key = "fms_attachments";
 const files = Array.isArray(formData[key]) ? formData[key] : [];
 const upload = async (selected: File[]) => {
   const invalid = selected.map(validateFmsFile).find(Boolean);
   if (invalid) {setError(invalid); return;}
   setBusy(true); setError(""); setUploadingFields(previous => ({...previous,[key]:true}));
   try {
     for (const file of selected) {
       const body = new FormData(); body.append("file",file);
       const response = await axiosInstance.post("/upload", body, {headers:{"Content-Type":"multipart/form-data"}});
       const saved = response.data?.data;
       if (!saved?.fileUrl) throw new Error("Upload failed");
       setFormData(previous => ({...previous,[key]:[...(Array.isArray(previous[key]) ? previous[key] : []),{fileUrl:saved.fileUrl,fileName:saved.fileName || file.name,mimetype:saved.mimetype || file.type}]}));
     }
   } catch (error: any) {const status = error.response?.status; setError(`Upload failed${status ? ` (HTTP ${status})` : " — backend connection unavailable"}. Uploaded files are listed below; retry the remaining files.`);}
   finally {setBusy(false);setUploadingFields(previous => ({...previous,[key]:false}));}
 };
 return <section className="fms-attachments">
   <label>Additional attachments — images, PDF, Excel / CSV (10 MB each)
     <input type="file" multiple accept=".png,.jpg,.jpeg,.webp,.gif,.heic,.heif,.pdf,.xls,.xlsx,.csv" disabled={busy} onChange={event => {const selected=Array.from(event.target.files || []);event.target.value="";void upload(selected);}} />
   </label>
   {busy && <p role="status">Uploading… Please wait before saving.</p>}
   {error && <p role="alert">{error}</p>}
   {files.map((file: Attachment,index: number) => <div className="fms-upload-row" key={index}><span>{file.fileName}</span><button type="button" disabled={busy} onClick={() => setFormData(previous => ({...previous,[key]:previous[key].filter((_:unknown,i:number) => i !== index)}))}>Remove</button></div>)}
 </section>;
}
