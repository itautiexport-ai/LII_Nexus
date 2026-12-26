// Read all authorized pages; repeated pages are an error rather than a silent partial report.
export async function loadPagedRecords<T extends {id?:string}>(load:(page:number)=>Promise<{items:T[];totalItems:number}>):Promise<T[]> {
 const result:T[]=[]; const seen=new Set<string>();
 for(let page=1;;page++) {
  const response=await load(page); let added=0;
  for(const row of response.items){const key=row.id;if(key&&seen.has(key))continue;if(key)seen.add(key);result.push(row);added++;}
  if(result.length>=response.totalItems)return result;
  if(!response.items.length||!added)throw new Error("Unable to load all report rows. Retry the report.");
 }
}
