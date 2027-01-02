import { CrudAction, CrudUser, isCrudSystemAdmin, isModuleCrudConfigured, resolveModuleCrudAccess } from "./moduleCrud";

// This is an additional, opt-in restriction. Existing ownership and department checks still apply.
export const MODULE_API_PREFIXES: Array<[string, string]> = [
 ["purchase/boms", "Production"],
 ["purchase/job-orders", "Production"],
 ["purchase/lookups", "Business Partner Management"],
 ["catalogue/sampling-requests", "Production"],
 ["catalogue/manpower-logs", "HR"],
 ["catalogue/live-manufacturing", "Manufacturing Insight"],
 ...["invoice-formats", "shipping-invoices", "authorized-signatories", "stuffing-sheets", "shipping-instructions", "vgms"].map(p => [`catalogue/${p}`, "Shipping & Dispatch"] as [string,string]),
 ...["orders-in-hand/assign-planning-month", "manufacturing/production-planning"].map(p => [p,"Production Planning"] as [string,string]),
 ...Object.entries({
 "Procurement and Inventory Management":["purchase"],
 "Laxmi Gallery":["catalogue"],
 "Administration":["module-access","users","roles","permissions","departments","designations","employees","factories","shifts","uoms","priorities","hods","merchants","qc-names","finish-codes","module-weights","ppt-front-pages","ppt-themes","machines","products","whatsapp","notification-templates","escalation-rules"],
 "Resource Center":["documents","factory-documents","important-urls"],
 "Task Center":["fms","fms-global-steps","fms-tasks","standalone-checklists","checklists","delegation","flowchart","task-center","workflows"],
 "Buyer Creation":["buyers"],
 "Production":["dpr-entries","production-entries","production-lines","factory-entries"],
 "Machine Shop":["machine-targets","machine-efficiency"],
 "Finishing":["finishing-library","finishing-recipes"],
 "Sales & CRM":["crm"],
 "Costing & Estimation":["costing","additional-costs","hardware-accessories","mdf-prices","metal-prices","wood-part-names","wood-thickness-prices","wood-types"],
 "Manufacturing Insight":["manufacturing"],
 "Material Inward":["material-inwards"],
 "Executive Meetings":["meetings","reports/office-em","reports/production-em"],
 "HR":["hr","training","notices","help-tickets","contractors"],
 "Maintenance":["maintenance"],
 "Order Management":["orders-in-hand","carton-orders"],
 "Performance Evaluation":["performance-evaluation","goals","reviews"],
 "Reports":["reports","scores","behaviour","kpi-definitions","kpi-engine","command-center","dashboard","insight-rules"],
 "Kiki AI":["jarvis","ai-helper"]
 }).flatMap(([label, prefixes]) => prefixes.map(p => [p,label] as [string,string]))
];
export function apiCrudRule(url: string, method = "GET", body?: unknown): {module: string; actions: CrudAction[]; all?: boolean} | null {
 const path = url.split("?")[0].replace(/^https?:\/\/[^/]+/, "").replace(/^\/(?:api\/v1\/)?/i, "").replace(/\/$/, "").toLowerCase();
 if (/^(auth|me|notifications|table-freeze-settings)(\/|$)/.test(path)) return null;
 const match = MODULE_API_PREFIXES.find(([prefix]) => path === prefix || path.startsWith(prefix + "/"));
 if (!match) return null;
 const verb = method.toUpperCase();
 if ((verb === "PUT" || verb === "PATCH") && /^orders-in-hand\/[^/]+$/.test(path) && body && typeof body === "object") {
   const keys = Object.keys(body);
   if (keys.length && keys.every(key => ["plannedMonth","planned_month","planningMonth","planning_month"].includes(key))) return {module:"Production Planning",actions:["Edit"]};
 }
 let actions: CrudAction[] = [verb === "GET" || verb === "HEAD" || verb === "OPTIONS" ? "Read" : verb === "DELETE" ? "Delete" : verb === "PUT" || verb === "PATCH" ? "Edit" : "Write"];
 if (verb === "POST" && /^(reports\/(run|export)(\/|$)|costing\/calculate-cft$|kpi-engine\/validate-formula$|catalogue\/export-photo-offer-excel$)/.test(path)) actions = ["Read"];
 if (verb === "POST" && /\/(complete|approve|reject|authorize|respond|assign|reassign|status|extend|cancel|close|reopen|submit|request-extension|extension|extension-response|progress|activate|assign-planning-month)(?:\/|$)/.test(path)) actions = ["Edit"];
 if (verb === "POST" && path === "catalogue/products/bulk-delete") actions = ["Delete"];
 if (verb === "POST" && path === "catalogue/images") actions = ["Write", "Edit"];
 if (/^users\/[^/]+\/roles(?:\/|$)/.test(path) && verb !== "GET") actions = ["Edit"];
 if (/^reports\/favourites\//.test(path) && verb === "DELETE") actions = ["Edit"];
 if (verb === "PUT" && /^catalogue\/records\//.test(path)) actions = ["Write", "Edit"];
 if (verb === "POST" && /^purchase\/(boms|job-orders|indents|purchase-orders)$/.test(path) && (body as any)?.id) actions = ["Edit"];
 if (verb === "POST" && path === "catalogue/sampling-requests" && (body as any)?.id) actions = ["Edit"];
 if (verb === "POST" && path === "hr/weekly-salaries" && body && typeof body === "object" && (body as any).id) actions = ["Edit"];
 if (verb === "POST" && path === "hr/weekly-salaries/bulk" && Array.isArray((body as any)?.rows) && (body as any).rows.some((row:any)=>row?.id)) return {module:"HR",actions:["Write","Edit"],all:true};
 if (verb === "POST" && path === "hr/attendance/bulk") return {module:match[1], actions:["Write","Edit"], all:true};
 return {module:match[1], actions};
}
// Shared dropdowns retain access through an explicitly visible consuming module.
const SHARED_READ_CONSUMERS: Array<[RegExp,string[]]> = [
 [/^\/?(?:api\/v1\/)?purchase\/(items|lookups)(\/|$)/,["Administration","Production","Material Inward","Procurement and Inventory Management","Business Partner Management"]],
 [/^\/?(?:api\/v1\/)?(employees|departments|designations|factories|shifts|priorities|hods|merchants)(\/|$)/, ["HR","Task Center","Performance Evaluation","Production","DPR Management","Machine Shop","Manufacturing Insight","Executive Meetings"]],
 [/^\/?(?:api\/v1\/)?(uoms|buyers|finish-codes|qc-names|machines|products|metal-prices|wood-types|hardware-accessories|wood-thickness-prices|wood-part-names|additional-costs|mdf-prices)(\/|$)/,["Administration","Costing & Estimation","Laxmi Gallery","QMS","Resource Center","Machine Shop","Sales & CRM"]]
];
export function moduleCrudDenial(user: CrudUser | null | undefined, url: string, method = "GET", body?: unknown): string | null {
 if (!user || isCrudSystemAdmin(user)) return null;
 const rule = apiCrudRule(url, method, body);
 if (!rule) return null;
 const configured = isModuleCrudConfigured(user.roles || [],rule.module);
 const legacyBuyer = rule.module === "Buyer Creation" && isModuleCrudConfigured(user.roles || [],"Administration");
 if (!configured && !legacyBuyer) return null;
 if (method.toUpperCase() === "GET") {
   const path = url.split("?")[0];
   const consumers = SHARED_READ_CONSUMERS.find(([pattern]) => pattern.test(path))?.[1] || [];
   if (consumers.some(label => (user.roles || []).some(role => role.toLowerCase() === `menu: ${label}`.toLowerCase() || role.toLowerCase().startsWith(`menu: ${label} -> `.toLowerCase())) && resolveModuleCrudAccess(user,label).canRead)) return null;
 }
 // Preserve previously saved Administration restrictions on the moved Buyer screens.
 if (rule?.module === "Buyer Creation" && isModuleCrudConfigured(user.roles || [],"Administration")) {
   const legacy = resolveModuleCrudAccess(user,"Administration");
   if (!rule.actions.some(action => legacy[`can${action}` as keyof typeof legacy])) return "Administration: existing buyer access restriction still applies.";
 }
 if (!configured) return null;
 const access = resolveModuleCrudAccess(user, rule.module);
 const allowed = (action: CrudAction) => access[`can${action}` as keyof typeof access];
 return (rule.all ? rule.actions.every(allowed) : rule.actions.some(allowed)) ? null : `${rule.module}: ${rule.actions.join(" or ")} permission is required.`;
}
