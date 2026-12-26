export type CrudAction = "Read" | "Write" | "Edit" | "Delete";
export const CRUD_ACTIONS: CrudAction[] = ["Read", "Write", "Edit", "Delete"];
export const NON_DATA_MODULE_KEYS = new Set(["jarvis", "dashboard", "reports"]);
export interface ModuleCrudAccess { canRead: boolean; canWrite: boolean; canEdit: boolean; canDelete: boolean; }
export interface CrudUser { email?: string | null; roles?: string[]; }
export function getModuleCrudRoleName(moduleLabel: string, action: CrudAction | "Configured"): string {
  return `CRUD: ${moduleLabel} -> ${action}`;
}
function labels(moduleLabel: string): string[] {
  return moduleLabel === "Laxmi Gallery" ? [moduleLabel, "Product Catalogue 2.0"] : (moduleLabel === "Production" || moduleLabel === "DPR Management") ? ["Production","DPR Management"] : [moduleLabel];
}
export function isCrudSystemAdmin(user?: CrudUser | null): boolean {
  const email = (user?.email || "").trim().toLowerCase();
  return email === "admin" || email === "admin@liinexus.com" || (user?.roles || []).some(role =>
    ["system admin", "system administrator", "system_admin", "super admin", "super_admin"].includes(role.trim().toLowerCase()));
}
export function hasModuleCrudRole(roles: string[], label: string, action: CrudAction | "Configured"): boolean {
  return labels(label).some(name => roles.some(role => role.trim().toLowerCase() === getModuleCrudRoleName(name, action).toLowerCase()));
}
export function isModuleCrudConfigured(roles: string[], label: string): boolean {
  return ["Configured", ...CRUD_ACTIONS].some(action => hasModuleCrudRole(roles, label, action as CrudAction | "Configured"));
}
export function resolveModuleCrudAccess(user: CrudUser | null | undefined, label: string): ModuleCrudAccess {
  if (!user) return {canRead:false, canWrite:false, canEdit:false, canDelete:false};
  if (isCrudSystemAdmin(user)) return {canRead:true, canWrite:true, canEdit:true, canDelete:true};
  const roles = user.roles || [];
  if (!isModuleCrudConfigured(roles, label)) return {canRead:true, canWrite:true, canEdit:true, canDelete:false};
  const has = (action: CrudAction) => hasModuleCrudRole(roles, label, action);
  return {canRead:has("Read") || has("Write") || has("Edit"), canWrite:has("Write"), canEdit:has("Edit"), canDelete:false};
}
export function setModuleCrudCustom(roles: string[], label: string, enabled: boolean): string[] {
  const clean = roles.filter(role => !["Configured", ...CRUD_ACTIONS].some(action =>
    labels(label).some(name => role.trim().toLowerCase() === getModuleCrudRoleName(name, action as CrudAction | "Configured").toLowerCase())));
  return enabled ? [...clean, ...["Configured", "Read", "Write", "Edit"].map(action => getModuleCrudRoleName(label, action as CrudAction | "Configured"))] : clean;
}
export function toggleModuleCrudAction(roles: string[], label: string, action: CrudAction, assigned: boolean): string[] {
  let next = roles.filter(role => !labels(label).some(name =>
    (assigned && action === "Read" ? CRUD_ACTIONS : [action]).some(value => role.trim().toLowerCase() === getModuleCrudRoleName(name, value).toLowerCase())));
  next.push(getModuleCrudRoleName(label, "Configured"));
  if (!assigned) { next.push(getModuleCrudRoleName(label, "Read")); next.push(getModuleCrudRoleName(label, action)); }
  return [...new Set(next)];
}

export type ModuleAccessBaseline = Record<string, ModuleCrudAccess>;
export function displayModuleCrudAccess(user: CrudUser | null | undefined, label: string, baseline?: ModuleAccessBaseline): ModuleCrudAccess {
  if (isCrudSystemAdmin(user) || isModuleCrudConfigured(user?.roles || [],label)) return resolveModuleCrudAccess(user,label);
  return baseline?.[label] || {canRead:false,canWrite:false,canEdit:false,canDelete:false};
}
export function toggleRecordedModuleAction(roles: string[], label: string, action: CrudAction, assigned: boolean, current: ModuleCrudAccess): string[] {
  let next = roles;
  if (!isModuleCrudConfigured(roles,label)) {
    next = [...roles, getModuleCrudRoleName(label,"Configured"), ...CRUD_ACTIONS.filter(key => current[`can${key}` as keyof ModuleCrudAccess]).map(key => getModuleCrudRoleName(label,key))];
  }
  return toggleModuleCrudAction(next,label,action,assigned);
}

// Navigation aliases are computed, never assigned to users or saved as new roles.
export function expandLegacyMenuRoles(roles: string[]): string[] {
  const result = new Set(roles);
  for (const role of roles) {
    if (role === "Menu: DPR Management" || role === "Menu: DPR Management -> DPR Entry") {
      result.add("Menu: Production -> DPR Management");
      result.add("Menu: Production -> DPR Management -> DPR Entry");
    }
    if (["Menu: Administration","Menu: Administration -> Master Data","Menu: Administration -> Master Data -> Buyers"].includes(role)) {
      result.add("Menu: Buyer Creation -> List of Buyers");
      result.add("Menu: Buyer Creation -> Add Buyer");
    }
  }
  return [...result];
}
