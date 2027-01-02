import type { CurrentUser } from "../../modules/auth/hooks/useAuthStore";
import type { NavItem, NavSection } from "../components/AdminLayout";

export function isSystemAdminUser(user: CurrentUser | null | undefined): boolean {
  if (!user) return false;
  const roles = user.roles || [];
  return (
    roles.some((r) => r.toLowerCase() === "system admin") ||
    (user.email || "").toLowerCase() === "admin@liinexus.com"
  );
}

export function hasSectionAccess(section: NavSection, userRoles: string[]): boolean {
  const prefix = `Menu: ${section.label}`;
  return userRoles.some((r) => r === prefix || r.startsWith(`${prefix} -> `));
}

function hasAnyDescendantRole(
  item: NavItem,
  parentPrefix: string,
  sectionPrefix: string,
  userRoles: string[]
): boolean {
  const itemRole = `${parentPrefix} -> ${item.label}`;
  const legacyRole = `${sectionPrefix} -> ${item.label}`;
  if (userRoles.includes(itemRole) || userRoles.includes(legacyRole)) {
    return true;
  }
  if (item.items && item.items.length > 0) {
    return item.items.some(
      (sub) =>
        hasAnyDescendantRole(sub, itemRole, sectionPrefix, userRoles) ||
        userRoles.includes(`${parentPrefix} -> ${sub.label}`)
    );
  }
  return false;
}

interface FlatRouteEntry {
  section: NavSection;
  item: NavItem;
  to: string;
  parentPrefix: string;
  sectionPrefix: string;
}

function collectRouteEntries(sections: NavSection[]): FlatRouteEntry[] {
  const entries: FlatRouteEntry[] = [];

  const walk = (section: NavSection, items: NavItem[], parentPrefix: string, sectionPrefix: string) => {
    for (const item of items) {
      if (item.to) {
        entries.push({
          section,
          item,
          to: item.to.replace(/\/+$/, ""),
          parentPrefix,
          sectionPrefix,
        });
      }
      if (item.items && item.items.length > 0) {
        walk(section, item.items, `${parentPrefix} -> ${item.label}`, sectionPrefix);
      }
    }
  };

  for (const section of sections) {
    const sectionPrefix = `Menu: ${section.label}`;
    walk(section, section.items || [], sectionPrefix, sectionPrefix);
  }

  return entries;
}

// Secondary / dynamic URL prefixes that may not appear verbatim in SECTIONS
const FALLBACK_PREFIX_TO_SECTION_KEY: Array<[string, string]> = [
  ["/admin/jarvis", "jarvis"],
  ["/admin/dashboard", "dashboard"],
  ["/admin/users", "administration"],
  ["/admin/roles", "administration"],
  ["/admin/permissions", "administration"],
  ["/admin/whatsapp", "administration"],
  ["/admin/master-data", "administration"],
  ["/admin/departments", "administration"],
  ["/admin/designations", "administration"],
  ["/admin/employees", "administration"],
  ["/admin/factories", "administration"],
  ["/admin/shifts", "administration"],
  ["/admin/wood-types", "administration"],
  ["/admin/wood-thickness-prices", "administration"],
  ["/admin/metal-prices", "administration"],
  ["/admin/hardware-accessories", "administration"],
  ["/admin/wood-part-names", "administration"],
  ["/admin/additional-costs", "administration"],
  ["/admin/mdf-prices", "administration"],
  ["/admin/currency-rates", "administration"],
  ["/admin/priorities", "administration"],
  ["/admin/buyers", "administration"],
  ["/admin/uoms", "administration"],
  ["/admin/finish-codes", "administration"],
  ["/admin/hods", "administration"],
  ["/admin/qc-names", "administration"],
  ["/admin/merchants", "administration"],
  ["/admin/ppt-themes", "administration"],
  ["/admin/module-weights", "administration"],
  ["/admin/machine-targets", "administration"],
  ["/admin/machines-products", "administration"],
  ["/admin/resource-center", "resource-center"],
  ["/admin/formats-library", "resource-center"],
  ["/admin/task-center", "task-center"],
  ["/admin/delegation", "task-center"],
  ["/admin/checklist", "task-center"],
  ["/admin/standalone-checklist", "task-center"],
  ["/admin/my-checklists", "task-center"],
  ["/admin/checklist-templates", "task-center"],
  ["/admin/fms", "task-center"],
  ["/admin/workflows", "task-center"],
  ["/admin/flowchart", "task-center"],
  ["/admin/sourcewiz", "sourcewiz"],
  ["/admin/products", "sourcewiz"],
  ["/admin/product-form", "sourcewiz"],
  ["/admin/create-catalogue", "sourcewiz"],
  ["/admin/dpr-entry", "dpr-management"],
  ["/admin/factory-entries", "dpr-management"],
  ["/admin/contractors", "dpr-management"],
  ["/admin/production-entry", "dpr-management"],
  ["/admin/production-lines", "dpr-management"],
  ["/admin/machine-efficiency", "machine-shop"],
  ["/admin/finishing-recipe", "finishing"],
  ["/admin/finishing-library", "finishing"],
  ["/admin/crm", "crm"],
  ["/admin/shipping-dispatch", "shipping-dispatch"],
  ["/admin/qms", "qms"],
  ["/admin/costing", "costing-estimation"],
  ["/admin/manufacturing", "manufacturing"],
  ["/admin/material-inward", "material-inward"],
  ["/admin/purchase", "procurement-inventory"],
  ["/admin/store", "procurement-inventory"],
  ["/admin/inventory", "procurement-inventory"],
  ["/admin/meetings", "executive-meetings"],
  ["/admin/reports/office-em", "executive-meetings"],
  ["/admin/reports/production-em", "executive-meetings"],
  ["/admin/hr", "hr-module"],
  ["/admin/help-tickets", "hr-module"],
  ["/admin/maintenance", "maintenance-module"],
  ["/admin/order-management", "order-management"],
  ["/admin/orders-in-hand", "order-management"],
  ["/admin/production-planning", "production-planning"],
  ["/admin/performance-evaluation", "performance-evaluation"],
  ["/admin/kpi-definitions", "performance-evaluation"],
  ["/admin/kpi-engine", "performance-evaluation"],
  ["/admin/reports", "reports"],
];

// Always-allowed neutral paths for any authenticated user
const ALWAYS_ALLOWED_PATHS = new Set([
  "/admin",
  "/admin/notifications",
]);

export interface RouteAccessResult {
  allowed: boolean;
  sectionLabel?: string;
}

export function canAccessAdminRoute(
  rawPathname: string,
  user: CurrentUser | null | undefined,
  sections: NavSection[]
): RouteAccessResult {
  if (!user) return { allowed: false };
  // System Admin ALWAYS has full access to every URL across the entire application
  if (isSystemAdminUser(user)) return { allowed: true };

  const pathname = (rawPathname || "/admin").replace(/\/+$/, "") || "/admin";
  if (ALWAYS_ALLOWED_PATHS.has(pathname)) {
    return { allowed: true };
  }

  const userRoles = user.roles || [];

  // 1. Direct module landing page: /admin/modules/:moduleKey
  const moduleMatch = pathname.match(/^\/admin\/modules\/([^/]+)$/i);
  if (moduleMatch) {
    const moduleKey = moduleMatch[1];
    const section = sections.find((s) => s.key === moduleKey);
    if (!section) return { allowed: false, sectionLabel: moduleKey };
    return {
      allowed: hasSectionAccess(section, userRoles),
      sectionLabel: section.label,
    };
  }

  // 2. Match against all registered nav items in SECTIONS (pick longest / most specific match)
  const entries = collectRouteEntries(sections);
  const matchingEntries = entries.filter(
    (entry) => pathname === entry.to || pathname.startsWith(entry.to + "/")
  );

  if (matchingEntries.length > 0) {
    matchingEntries.sort((a, b) => b.to.length - a.to.length);
    const best = matchingEntries[0];

    // Section-level role grants access to everything inside that section
    if (userRoles.includes(best.sectionPrefix)) {
      return { allowed: true, sectionLabel: best.section.label };
    }

    // Check exact item role or descendant roles (for parent/hub links)
    const allowed = hasAnyDescendantRole(
      best.item,
      best.parentPrefix,
      best.sectionPrefix,
      userRoles
    );
    return { allowed, sectionLabel: best.section.label };
  }

  // 3. Fallback prefix mapping for dynamic/detail pages (e.g. /admin/costing/123, /admin/qms/ncr)
  const sortedFallbacks = [...FALLBACK_PREFIX_TO_SECTION_KEY].sort(
    (a, b) => b[0].length - a[0].length
  );
  for (const [prefix, sectionKey] of sortedFallbacks) {
    if (pathname === prefix || pathname.startsWith(prefix + "/")) {
      const section = sections.find((s) => s.key === sectionKey);
      if (!section) return { allowed: false };
      return {
        allowed: hasSectionAccess(section, userRoles),
        sectionLabel: section.label,
      };
    }
  }

  // 4. Default deny for any unrecognized /admin/* route for non-System-Admin users
  return { allowed: false };
}

export function getFirstAllowedAdminPath(
  user: CurrentUser | null | undefined,
  sections: NavSection[]
): string {
  if (!user || isSystemAdminUser(user)) return "/admin";
  const userRoles = user.roles || [];

  for (const section of sections) {
    if (!hasSectionAccess(section, userRoles)) continue;
    if (section.key === "task-center") return "/admin/task-center";
    if (section.key === "jarvis") return "/admin/jarvis";
    if (section.key === "sourcewiz") return "/admin/sourcewiz";

    const sectionPrefix = `Menu: ${section.label}`;
    const findFirstLeaf = (items: NavItem[], parentPrefix: string): string | null => {
      for (const item of items) {
        if (item.items && item.items.length > 0) {
          const nested = findFirstLeaf(item.items, `${parentPrefix} -> ${item.label}`);
          if (nested) return nested;
        }
        if (
          item.to &&
          (userRoles.includes(sectionPrefix) ||
            hasAnyDescendantRole(item, parentPrefix, sectionPrefix, userRoles))
        ) {
          return item.to;
        }
      }
      return null;
    };

    const leaf = findFirstLeaf(section.items || [], sectionPrefix);
    if (leaf) return leaf;
    return `/admin/modules/${section.key}`;
  }

  return "/admin";
}

