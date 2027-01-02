import {pool} from "../../infrastructure/database/mysql/connection";
import {apiCrudRule} from "../utils/moduleCrudRoutes";
import {CRUD_ACTIONS, CrudAction, ModuleAccessBaseline, isCrudSystemAdmin, isModuleCrudConfigured, resolveModuleCrudAccess, expandLegacyMenuRoles} from "../utils/moduleCrud";

export const MODULE_LABELS = ["Kiki AI","Administration","Buyer Creation","Business Partner Management","Procurement and Inventory Management","Resource Center","Task Center","Laxmi Gallery","Production","Machine Shop","Finishing","Sales & CRM","Shipping & Dispatch","QMS","Costing & Estimation","Manufacturing Insight","Material Inward","Executive Meetings","HR","Maintenance","Order Management","Production Planning","Performance Evaluation","Reports"];
interface Guard {kind:"permission"|"admin"|"system"; key?:string}
export interface AccessRoute {module:string; actions:CrudAction[]; guards:Guard[]}
export interface LegacyUser {id:string;email:string;roles:string[];permissions:string[];designations:string[]}
export function collectAccessRoutes(router:any, parent="", inherited:Guard[]=[]):AccessRoute[] {
 const result:AccessRoute[]=[];let shared=[...inherited];
 for(const layer of router.stack || []) {
  if(layer.route) {
   const guards=[...shared,...layer.route.stack.flatMap((item:any)=>item.handle.nexusRbac?[item.handle.nexusRbac]:[])];
   for(const method of Object.keys(layer.route.methods)) {
    const rule=apiCrudRule(parent+layer.route.path,method);
    if(rule)result.push({module:rule.module,actions:rule.actions,guards});
   }
  } else if(layer.handle?.stack) {
   const prefix=layer.regexp.fast_slash?"":layer.regexp.source.replace(/^\^/,"").replace(/\\\/\?\(\?=\\\/\|\$\)\$$/,"").replace(/\\\/\?\(\?=\\\/\|\$\)/,"").replace(/\\\//g,"/");
   result.push(...collectAccessRoutes(layer.handle,parent+prefix,shared));
  } else if(layer.handle?.nexusRbac) shared.push(layer.handle.nexusRbac);
 }
 return result;
}
export function deriveExistingAccess(user:LegacyUser,routes:AccessRoute[]):ModuleAccessBaseline {
 const system=isCrudSystemAdmin(user);
 const admin=system||user.roles.some(r=>["admin","management","management executive"].includes(r.trim().toLowerCase()))||user.designations.some(d=>["admin","management","management executive"].includes(d.trim().toLowerCase()));
 const canPass=(g:Guard,action:CrudAction)=>g.kind==="system"?system:g.kind==="admin"?(action==="Delete"?system:admin):(action==="Delete"||/delete|deactivate/i.test(g.key||""))?system:admin||user.permissions.includes(g.key||"");
 return Object.fromEntries(MODULE_LABELS.map(label=>{
  if(system||isModuleCrudConfigured(user.roles,label))return[label,resolveModuleCrudAccess(user,label)];
  const menuLabels=label==="Laxmi Gallery"?[label,"Product Catalogue 2.0"]:[label];
  const visible=menuLabels.some(name=>expandLegacyMenuRoles(user.roles).some(r=>r===`Menu: ${name}`||r.startsWith(`Menu: ${name} -> `)));
  const access={canRead:false,canWrite:false,canEdit:false,canDelete:false};
  if(visible)for(const action of CRUD_ACTIONS) {
    access[`can${action}` as keyof typeof access]=action==="Delete"?false:routes.some(route=>route.module===label&&route.actions.includes(action)&&route.guards.every(guard=>canPass(guard,action)));
  }
  // QMS currently saves inspection records in the browser; no edit/delete handlers exist there.
  if(visible&&label==="QMS"){access.canRead=true;access.canWrite=true;}
  if (label === "Buyer Creation" && isModuleCrudConfigured(user.roles,"Administration")) {
    const legacy = resolveModuleCrudAccess(user,"Administration");
    for (const key of Object.keys(access) as Array<keyof typeof access>) access[key] = access[key] && legacy[key];
  }
  return[label,access];
 }));
}
export async function readLegacyInputs(connection:any=pool,lock=false):Promise<{users:LegacyUser[];bindings:any[];roles:any[];rolePermissions:any[]}> {
 const [users]=await connection.query("SELECT id,email FROM users ORDER BY id"+(lock?" FOR UPDATE":""));
 const [roles]=await connection.query("SELECT * FROM roles ORDER BY id"+(lock?" FOR UPDATE":""));
 const [bindings]=await connection.query("SELECT user_id,role_id FROM user_roles ORDER BY user_id,role_id"+(lock?" FOR UPDATE":""));
 const [rolePermissions]=await connection.query("SELECT rp.role_id,rp.permission_id,p.`key` AS permission_key FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id ORDER BY rp.role_id,rp.permission_id"+(lock?" FOR UPDATE":""));
 const [designations]=await connection.query("SELECT e.user_id,d.title FROM employees e JOIN designations d ON d.id=e.designation_id WHERE e.deleted_at IS NULL ORDER BY e.user_id,d.id");
 return {users:users.map((user:any)=>({...user,roles:bindings.filter((b:any)=>b.user_id===user.id).map((b:any)=>roles.find((r:any)=>r.id===b.role_id)?.name).filter(Boolean),permissions:[...new Set(bindings.filter((b:any)=>b.user_id===user.id).flatMap((b:any)=>rolePermissions.filter((rp:any)=>rp.role_id===b.role_id).map((rp:any)=>rp.permission_key)))],designations:designations.filter((d:any)=>d.user_id===user.id).map((d:any)=>d.title)})),bindings,roles,rolePermissions};
}
export async function currentModuleAccess() {
 const {users}=await readLegacyInputs();
 const router=require("../../api/v1/router").default;
 const routes=collectAccessRoutes(router);
 return Object.fromEntries(users.map(user=>[user.id,deriveExistingAccess(user,routes)]));
}
