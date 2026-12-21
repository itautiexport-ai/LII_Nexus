const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
export function buyerOrderFields(configured: any[] = []) {
 const remaining = [...configured];
 const take = (names: string[], fallback: any) => {
   const index = remaining.findIndex(field => names.includes(normalize(field.name || "")) || names.includes(normalize(field.label || "")));
   const field = index >= 0 ? remaining.splice(index,1)[0] : fallback;
   return {...field, type: fallback.type === "text" ? "text" : field.type, required: fallback.required || field.required};
 };
 const erp = take(["erpordernumber", "erporderno"], {name:"erpOrderNumber",label:"ERP Order Number",type:"text",required:true});
 const company = take(["companyname"], {name:"companyName",label:"Company Name",type:"dropdown",options:["LII","LIE"]});
 const alias = take(["aliasname"], {name:"aliasName",label:"Alias Name",type:"text"});
 const fields = [erp,company,alias,...remaining];
 if (!fields.some(field => field.type === "image")) fields.push({name:"item_drawing",label:"Item Drawing",type:"image",required:false});
 return {fields,erp,company,alias};
}
export function buyerOrderPayload(values: Record<string,any>, definition: ReturnType<typeof buyerOrderFields>) {
 const payload: Record<string,any> & {erpOrderNumber:string} = {...values,erpOrderNumber:String(values[definition.erp.name] || "").trim(),companyName:values[definition.company.name] || "",aliasName:values[definition.alias.name] || ""};
 const uploads = Array.isArray(values.fms_attachments) ? values.fms_attachments : [];
 // Keep configured/legacy upload keys compatible while presenting a single picker.
 for (const field of definition.fields.filter(field => ["image","document","file"].includes(field.type))) {
   if (payload[field.name]?.fileUrl) continue;
   const match = uploads.find(file => field.type !== "image" || String(file.mimetype || "").startsWith("image/") || /\.(png|jpe?g|webp|gif|heic|heif)(?:[?#]|$)/i.test(file.fileName || file.fileUrl || ""));
   if (match) payload[field.name] = match;
 }
 return payload;
}

export function buyerOrderDisplayFields(definition: ReturnType<typeof buyerOrderFields>) {
 return definition.fields.filter(field => !["image","document","file"].includes(field.type));
}
