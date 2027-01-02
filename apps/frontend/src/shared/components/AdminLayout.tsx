import { isGalleryLoadingPath } from "./LoadingSkeleton";
import { InitialPageLoad } from "./InitialPageLoad";
import { isModuleCrudConfigured, resolveModuleCrudAccess, expandLegacyMenuRoles } from "../utils/moduleCrud";
import { LoadStatus } from "./LoadStatus";
import { RouteErrorBoundary } from "./RouteErrorBoundary";
import { Suspense, useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../modules/auth/api/authApi";
import { useAuthStore } from "../../modules/auth/hooks/useAuthStore";
import NotificationBell from "../../modules/notifications/components/NotificationBell";
import { env } from "../../config/env";
import { JarvisVoiceOrb } from "../../modules/jarvis/components/JarvisVoiceOrb";
import { getAssetUrl } from "../utils/urlHelper";

export interface NavItem {
  label: string;
  to?: string;
  items?: NavItem[];
  hideChildrenInSidebar?: boolean;
}

export interface NavSection {
  key: string;
  label: string;
  items: NavItem[];
  allowedRoles?: string[];
}
export const SECTIONS: NavSection[] = [
  {
    key: "jarvis",
    label: "Kiki AI",
    allowedRoles: ["System Admin", "HOD", "CEO", "HR Admin", "Merchant", "Supervisor", "Employee"],
    items: [{ label: "Kiki Assistant", to: "/admin/jarvis" }],
  },
  {
    key: "administration",
    label: "Administration",
    allowedRoles: ["System Admin", "HOD", "CEO", "HR Admin"],
    items: [
      { label: "Users", to: "/admin/users" },
      { label: "Permissions", to: "/admin/permissions" },
      {
        label: "Master Data",
        to: "/admin/master-data",
        hideChildrenInSidebar: true,
        items: [
          {
            label: "Administrative Master",
            to: "/admin/master-data/administrative",
            items: [
              { label: "Factories", to: "/admin/factories" },
              { label: "Wood Types", to: "/admin/wood-types" },
              { label: "UOMs", to: "/admin/uoms" },
              { label: "Priorities", to: "/admin/priorities" },
            ]
          },
          {
            label: "Human Resource Master",
            to: "/admin/master-data/human-resource",
            items: [
              { label: "Departments", to: "/admin/departments" },
              { label: "Designations", to: "/admin/designations" },
              { label: "Shifts", to: "/admin/shifts" },
              { label: "Employees", to: "/admin/employees" },
              { label: "HOD Names", to: "/admin/hods" },
              { label: "Merchants", to: "/admin/merchants" },
            ]
          },
          {
            label: "Costing Master",
            to: "/admin/master-data/costing",
            items: [
              { label: "Metal Prices", to: "/admin/metal-prices" },
              { label: "Wood Thickness Prices", to: "/admin/wood-thickness-prices" },
              { label: "Hardware And Accessories", to: "/admin/hardware-accessories" },
              { label: "Wood Part Name", to: "/admin/wood-part-names" },
              { label: "Additional Cost", to: "/admin/additional-costs" },
              { label: "MDF Prices", to: "/admin/mdf-prices" },
              { label: "Currency Conversion Rates", to: "/admin/currency-rates" },
            ]
          },
          {
            label: "Shipping & Dispatch Master",
            to: "/admin/master-data/shipping-dispatch",
            items: [
              { label: "Invoice Formats", to: "/admin/master-data/shipping-dispatch/invoice-formats" },
              { label: "Authorized Signatory", to: "/admin/master-data/shipping-dispatch/authorized-signatory" },
            ]
          },
          {
            label: "Inventory and Procurement",
            to: "/admin/master-data/inventory-procurement",
            items: [
              { label: "Store Creation", to: "/admin/master-data/inventory-procurement/stores" },
              { label: "Group Creation", to: "/admin/master-data/inventory-procurement/groups" },
              { label: "SubGroup", to: "/admin/master-data/inventory-procurement/sub-groups" },
            ]
          },
          { label: "Module Weights", to: "/admin/module-weights" },
          { label: "Machine Targets", to: "/admin/machine-targets" },
          { label: "Machine Names", to: "/admin/machines-products" },
          { label: "Finish Codes", to: "/admin/finish-codes" },
          { label: "QC Names", to: "/admin/qc-names" },
          { label: "Weights", to: "/admin/module-weights" },
          { label: "PPT Themes & Front Pages", to: "/admin/ppt-themes" },
          { label: "Contractor Name", to: "/admin/master-data/contractors" },
          { label: "Company Manpower", to: "/admin/master-data/company-manpower" },
        ]
      }
    ],
  },
  {
    key: "buyer-creation",
    label: "Buyer Creation",
    allowedRoles: ["System Admin", "Merchant", "CEO", "HOD"],
    items: [
      { label: "Add Buyer", to: "/admin/buyer-creation/add" },
      { label: "List of Buyers", to: "/admin/buyer-creation/list" },
    ],
  },
  {
    key: "business-partner-management",
    label: "Business Partner Management",
    allowedRoles: ["System Admin", "Merchant", "CEO", "HOD"],
    items: [
      {
        label: "Supplier Creation",
        to: "/admin/business-partner/suppliers/add",
        items: [
          { label: "Add Supplier", to: "/admin/business-partner/suppliers/add" },
          { label: "List of Suppliers", to: "/admin/business-partner/suppliers/list" },
        ],
      },
      {
        label: "Vendor Creation",
        to: "/admin/business-partner/vendors/add",
        items: [
          { label: "Add Vendor", to: "/admin/business-partner/vendors/add" },
          { label: "List of Vendors", to: "/admin/business-partner/vendors/list" },
        ],
      },
    ],
  },
  {
    key: "resource-center",
    label: "Resource Center",
    allowedRoles: ["System Admin", "HOD", "CEO", "HR Admin", "HR", "Supervisor"],
    items: [
      { label: "Document Library", to: "/admin/resource-center/document-library" },
      { label: "Factory Documents", to: "/admin/resource-center/factory-documents" },
      { label: "Formats Library",  to: "/admin/resource-center/formats-library" },
      { label: "Important URLs",   to: "/admin/resource-center/important-urls" },
      { label: "SOPs",             to: "/admin/resource-center/sops" },
      { label: "Policies",         to: "/admin/resource-center/policies" },
      { label: "Forms",            to: "/admin/resource-center/forms" },
      { label: "Templates",        to: "/admin/resource-center/templates" },
      { label: "Manuals",          to: "/admin/resource-center/manuals" },
    ],
  },
  {
    key: "sourcewiz",
    label: "Laxmi Gallery",
    items: [
      { label: "Add Products", to: "/admin/sourcewiz/product-details/add" },
      { label: "List Products", to: "/admin/sourcewiz/list-products" },
      { label: "Products", to: "/admin/sourcewiz/products" },
      { label: "Manage Products", to: "/admin/sourcewiz/manage-products" },
      { label: "Catalogues", to: "/admin/sourcewiz/catalogue-history" },
      { label: "Create Catalogues", to: "/admin/sourcewiz/create-catalogue" },
      { label: "Invoices & Quotations", to: "/admin/sourcewiz/quotations" },
      { label: "Product Technical Library", to: "/admin/sourcewiz/technical-library" },
    ],
  },
  {
    key: "task-center",
    label: "Task Center",
    allowedRoles: ["System Admin", "HOD", "CEO", "Supervisor"],
    items: [
      {
        label: "Checklist",
        to: "/admin/checklist",
        hideChildrenInSidebar: true,
        items: [
          { label: "My Checklists", to: "/admin/my-checklists" },
          { label: "List Checklist", to: "/admin/standalone-checklist/list" },
          { label: "Add Checklist", to: "/admin/standalone-checklist/add" },
        ]
      },
      {
        label: "Delegation",
        to: "/admin/delegation",
        hideChildrenInSidebar: true,
        items: [
          { label: "List Delegation", to: "/admin/delegation/list" },
          { label: "Add Delegation", to: "/admin/delegation/new" },
          { label: "My Delegation", to: "/admin/delegation/user" },
        ]
      },
      {
        label: "FMS",
        to: "/admin/fms",
        hideChildrenInSidebar: true,
        items: [
          { label: "My FMS", to: "/admin/fms/my-fms" },
          { label: "List FMS Manager", to: "/admin/fms/list" },
          { label: "Add FMS Manager", to: "/admin/fms/add" },
          { label: "FMS Grid View", to: "/admin/fms/manager" },
          {
            label: "Forms",
            items: [
              { label: "Form Builder", to: "/admin/fms/forms" },
              { label: "List Form", to: "/admin/fms/list-forms" },
            ]
          },
        ]
      },
    ],
  },
  {
    key: "procurement-inventory",
    label: "Procurement and Inventory Management",
    allowedRoles: ["System Admin", "CEO", "HOD", "Material Inward Access"],
    items: [
      {
        label: "Purchase",
        to: "/admin/purchase/item-creation",
        items: [
          { label: "Item Creation", to: "/admin/purchase/item-creation" },
          { label: "List of Items", to: "/admin/purchase/list-items" },
          { label: "List of Indent", to: "/admin/purchase/list-indents" },
          { label: "PO Creation", to: "/admin/purchase/po-creation" },
          { label: "List of PO", to: "/admin/purchase/list-po" },
        ],
      },
      {
        label: "Store",
        to: "/admin/material-inward/store/1",
        items: [
          {
            label: "Material Inward",
            to: "/admin/material-inward/store/1",
            items: [
              { label: "Store 1 - Material Inward", to: "/admin/material-inward/store/1" },
              { label: "Store 2 - Material Inward", to: "/admin/material-inward/store/2" },
              { label: "Store 3 - Material Inward", to: "/admin/material-inward/store/3" },
              { label: "Store 4 - Material Inward", to: "/admin/material-inward/store/4" },
              { label: "Store 5 - Material Inward", to: "/admin/material-inward/store/5" },
              { label: "Store 6 - Material Inward", to: "/admin/material-inward/store/6" },
              { label: "Store 7 - Material Inward", to: "/admin/material-inward/store/7" },
              { label: "List of Materials", to: "/admin/material-inward/list" },
            ],
          },
          { label: "Material Issue", to: "/admin/store/material-issue" },
          { label: "Scan Label", to: "/admin/store/scan-label" },
          { label: "Indent Creation", to: "/admin/purchase/indent" },
        ],
      },
      {
        label: "Inventory",
        to: "/admin/inventory/stock-list",
        items: [
          { label: "Stock List (IMS)", to: "/admin/inventory/stock-list" },
          { label: "For Indent", to: "/admin/inventory/for-indent" },
          { label: "Contractor Debit Note", to: "/admin/inventory/debit-note" },
        ],
      },
    ],
  },
  {
    key: "production",
    label: "Production",
    allowedRoles: ["System Admin", "DPR Management Access", "DPR Management"],
    items: [
      {
        label: "Sampling Management",
        to: "/admin/production/sampling-request",
        items: [
          { label: "Sampling Request", to: "/admin/production/sampling-request" },
          { label: "List of Samples", to: "/admin/production/list-samples" },
          { label: "Sampling Tracker", to: "/admin/production/sampling-tracker" },
        ],
      },
      {
        label: "PPIC",
        to: "/admin/production/ppic",
        items: [
          { label: "BOM", to: "/admin/production/ppic/bom" },
          { label: "Material Planning", to: "/admin/production/ppic/material-planning" },
          { label: "Job Order Planning", to: "/admin/production/ppic/job-order-planning" },
          { label: "JOB Order", to: "/admin/production/ppic/job-order" },
        ],
      },
      {
        label: "DPR Management",
        to: "/admin/dpr-entry",
        items: [
          { label: "DPR Entry", to: "/admin/dpr-entry" },
        ],
      },
    ],
  },
  {
    key: "machine-shop",
    label: "Machine Shop",
    allowedRoles: ["System Admin", "Machine Efficiency Access"],
    items: [
      {
        label: "Machine Efficiency",
        to: "/admin/machine-efficiency/hub",
        hideChildrenInSidebar: true,
        items: [
          { label: "Add Efficiency", to: "/admin/machine-efficiency/new" },
          { label: "List Efficiency", to: "/admin/machine-efficiency" },
        ]
      }
    ],
  },
  {
    key: "finishing",
    label: "Finishing",
    allowedRoles: ["System Admin", "Finishing Access"],
    items: [
      { label: "Finishing Recipe Form", to: "/admin/finishing-recipe" },
      { label: "Finishing Recipe List", to: "/admin/finishing-recipe-list" },
      { label: "Finishing Library", to: "/admin/finishing-library" }
    ],
  },
  {
    key: "crm",
    label: "Sales & CRM",
    allowedRoles: ["System Admin", "Merchant", "CEO"],
    items: [
      {
        label: "Lead Management",
        items: [
          { label: "Lead Snap", to: "/admin/crm/leads/snap" },
          { label: "Add Lead", to: "/admin/crm/leads/new" },
          { label: "List Leads", to: "/admin/crm/leads" },
          { label: "Lead Command Center", to: "/admin/crm/command-center" },
        ]
      },
      {
        label: "Quotations",
        to: "/admin/crm/quotations/hub",
        hideChildrenInSidebar: true,
        items: [
          { label: "Add Quotation", to: "/admin/crm/quotations/new" },
          { label: "List Quotations", to: "/admin/crm/quotations" },
        ]
      },
      {
        label: "Complaints",
        to: "/admin/crm/complaints/hub",
        hideChildrenInSidebar: true,
        items: [
          { label: "New Complaint", to: "/admin/crm/complaints/new" },
          { label: "List Complaints", to: "/admin/crm/complaints" },
          { label: "Investigation", to: "/admin/crm/investigation" },
          { label: "CAPA", to: "/admin/crm/capa" },
        ]
      },
      { label: "Create Buyer", to: "/admin/crm/buyers/new" },
      { label: "Buyer Directory", to: "/admin/crm/buyer-directory" },
      { label: "Laxmi CRM", items: [
        { label: "LCRM1", to: "/admin/crm/laxmi-crm/lcrm1" },
        { label: "LCRM2", to: "/admin/crm/laxmi-crm/lcrm2" },
      ] }
    ],
  },
  {
    key: "shipping-dispatch",
    label: "Shipping & Dispatch",
    allowedRoles: ["System Admin", "Shipping & Dispatch Access", "Merchant", "CEO", "HOD"],
    items: [
      { label: "Dashboard", to: "/admin/shipping-dispatch" },
      { label: "Documentation", to: "/admin/shipping-dispatch/documentation" },
    ],
  },
  {
    key: "qms",
    label: "QMS",
    allowedRoles: ["System Admin", "QMS Access", "Quality", "HOD", "CEO", "Supervisor"],
    items: [
      { label: "IQC", to: "/admin/qms/iqc" },
    ],
  },
  {
    key: "costing-estimation",
    label: "Costing & Estimation",
    allowedRoles: ["System Admin", "Merchant", "CEO", "HOD"],
    items: [
      { label: "Dashboard", to: "/admin/costing/dashboard" },
      { label: "Costing Request Center", to: "/admin/costing/request-center" },
      {
        label: "List of Costing",
        to: "/admin/costing/sku-wise",
        items: [
          { label: "SKU Wise Costing", to: "/admin/costing/sku-wise" },
          { label: "Merchant Wise Details", to: "/admin/costing/merchant-wise" },
        ],
      },
      { label: "Costing Tracker", to: "/admin/costing/tracker" },
      { label: "Buyer's Quote History", to: "/admin/costing/buyer-quotes-history" },
      { label: "New Costing Sheet", to: "/admin/costing/new" },
    ],
  },
  {
    key: "manufacturing",
    label: "Manufacturing Insight",
    allowedRoles: ["System Admin", "Manufacturing Access", "HOD", "CEO"],
    items: [
      { label: "Production Tracker", to: "/admin/manufacturing/live-manufacturing" },
      { label: "Production Progress", to: "/admin/manufacturing/production-progress" },
      { label: "Production Planning Sheet", to: "/admin/manufacturing/production-planning-sheet" },
      { label: "Production Insight", to: "/admin/manufacturing/production-insight" }
    ],
  },

  {
    key: "executive-meetings",
    label: "Executive Meetings",
    allowedRoles: ["System Admin", "CEO"],
    items: [
      { label: "Office EM", to: "/admin/reports/office-em" },
      { label: "Production EM", to: "/admin/reports/em-production" },
      { label: "EM List", to: "/admin/reports/office-em-list" },
    ],
  },
  {
    key: "material-inward",
    label: "Material Inward",
    allowedRoles: ["System Admin", "Material Inward Access"],
    items: [
      { label: "Material Inward Form", to: "/admin/material-inward/form" },
      { label: "List of Materials", to: "/admin/material-inward/list" }
    ]
  },

  {
    key: "production-planning",
    label: "Production Planning",
    allowedRoles: ["System Admin", "CEO", "HOD", "Production Manager", "Manager"],
    items: [
      { label: "List of Orders", to: "/admin/production-planning/orders-list" },
      { label: "Production Plan", to: "/admin/production-planning/plan" },
    ],
  },
  {
    key: "hr-module",
    label: "HR",
    allowedRoles: ["System Admin", "HR", "CEO", "HOD", "HR Admin", "Help Ticket Access"],
    items: [
      { label: "Manpower Details", to: "/admin/hr/manpower-details" },
      { label: "Salaries", to: "/admin/hr/salaries" },
      { label: "Attendance Calculator", to: "/admin/hr/attendance-calculator" },
      { label: "Weekly Payroll", to: "/admin/hr/weekly-payroll" },
      { label: "View Salary", to: "/admin/hr/salary-records" },
      { label: "Monthly Salary Sheet", to: "/admin/hr/monthly-salary-sheet" },
      { label: "Notices", to: "/admin/hr/notices" },
      { label: "Annual Training Planner", to: "/admin/hr/annual-training-planner" },
      { label: "KRA", to: "/admin/hr/kra" },
      {
        label: "Security",
        to: "/admin/hr/security/night-form",
        items: [
          { label: "Security Night Form", to: "/admin/hr/security/night-form" },
          { label: "Security Night Log History", to: "/admin/hr/security/night-log-history" },
          { label: "Visitor Entry", to: "/admin/hr/security/visitor-entry" },
          { label: "Visitor Entry History", to: "/admin/hr/security/visitor-entry-history" }
        ]
      },
      {
        label: "Vehicle Request Management",
        to: "/admin/hr/vehicle-request/form",
        items: [
          { label: "Vehicle Requirement Form", to: "/admin/hr/vehicle-request/form" },
          { label: "Vehicle Request History", to: "/admin/hr/vehicle-request/history" },
          { label: "Driver Route Planning", to: "/admin/hr/vehicle-request/route-planning" }
        ]
      },
      {
        label: "Recruitment & Induction",
        to: "/admin/hr/recruitment-induction",
        items: [
          { label: "Job Requisitions", to: "/admin/hr/recruitment-induction/jobs" },
          { label: "Job Requisition List", to: "/admin/hr/recruitment-induction/job-list" },
          { label: "Online Assessment Test", to: "/admin/hr/recruitment-induction/assessment" },
          { label: "Assessment Result", to: "/admin/hr/recruitment-induction/assessment-results" },
          { label: "Employee Induction Completion Form", to: "/admin/hr/recruitment-induction/induction-completion" },
          { label: "Employee Induction Completion Form List", to: "/admin/hr/recruitment-induction/induction-completion-list" },
          { label: "Employee Asset Management", to: "/admin/hr/recruitment-induction/employee-assets" },
          { label: "Employee Separation & F&F Settlement", to: "/admin/hr/recruitment-induction/separation-settlement" },
          { label: "New Hire Induction", to: "/admin/hr/recruitment-induction/onboarding" }
        ]
      },
      {
        label: "Help Ticket",
        to: "/admin/help-tickets/hub",
        hideChildrenInSidebar: true,
        items: [
          { label: "List All Help Ticket", to: "/admin/help-tickets/all" },
          { label: "Add New Ticket", to: "/admin/help-tickets/new" },
          { label: "Assigned to Me", to: "/admin/help-tickets/assigned-to-me" },
          { label: "Assigned by Me", to: "/admin/help-tickets/assigned-by-me" },
        ]
      }
    ],
  },
  {
    key: "maintenance-module",
    label: "Maintenance",
    allowedRoles: ["System Admin", "Maintenance", "Maintenance Access", "CEO", "HOD", "Supervisor"],
    items: [
      { label: "Machine Details", to: "/admin/maintenance/machine-details" },
      { label: "Machine Maintenance Details", to: "/admin/maintenance/machine-maintenance-details" },
      { label: "Machine Breakdown Details", to: "/admin/maintenance/machine-breakdown-details" },
      { label: "AMC Management", to: "/admin/maintenance/amc-management" },
      {
        label: "Preventive Maintenance",
        to: "/admin/maintenance/preventive-maintenance/pmc",
        items: [
          { label: "PMC (Preventive Maintenance Checklist)", to: "/admin/maintenance/preventive-maintenance/pmc" }
        ]
      }
    ],
  },
  {
    key: "order-management",
    label: "Order Management",
    allowedRoles: ["System Admin", "CEO", "HOD"],
    items: [
      { label: "Order Dashboard", to: "/admin/order-management/summary" },
      { label: "Buyer Dashboard", to: "/admin/order-management/buyers" },
      { label: "Add Order", to: "/admin/order-management/new" },
      { label: "List of Orders", to: "/admin/order-management/orders-list" },
      { label: "Order Flow", to: "/admin/order-management/order-flow" },
    ],
  },
  {
    key: "performance-evaluation",
    label: "Performance Evaluation",
    allowedRoles: ["System Admin", "HOD", "HR", "CEO", "Management", "Management Executive"],
    items: [
      { label: "List of Evaluations", to: "/admin/performance-evaluation/list" },
      { label: "HOD Evaluation", to: "/admin/performance-evaluation/hod" },
      { label: "HOD's Score List", to: "/admin/performance-evaluation/hod-score-list" },
      { label: "HR Evaluation", to: "/admin/performance-evaluation/hr" },
      { label: "Employee Score", to: "/admin/performance-evaluation/employee-score" }
    ],
  },
  {
    key: "reports",
    label: "Reports",
    allowedRoles: ["System Admin", "CEO", "HOD", "Supervisor", "HR"],
    items: [
      {
        label: "Sales & CRM Report",
        items: [
          { label: "Lead Report", to: "/admin/reports/lead-report" },
        ]
      },
      {
        label: "Production",
        items: [
          { label: "Daily Report", to: "/admin/reports/daily-report" },
          { label: "Daily Report", to: "/admin/reports/daily-production" },
          { label: "Detailed DPR", to: "/admin/reports/detailed-production" },
        ]
      },
      {
        label: "Performance Management",
        items: [
          { label: "Appraisal Index", to: "/admin/reports/appraisal-index" },
        ]
      }
    ],
  }
];

function SidebarSubGroup({ item, pathname, userRoles, legacyAccess, sectionRolePrefix }: { item: any; pathname: string; userRoles: string[]; legacyAccess: boolean; sectionRolePrefix: string }) {
  const navigate = useNavigate();
  const [isExpanded, setIsExpanded] = useState(() => {
    return item.items.some((sub: any) => pathname === sub.to || pathname.startsWith(sub.to + "/"));
  });

  const visibleSubs = item.items.filter((sub: any) => {
    if (legacyAccess) return true;

    // Check specific sub-item role (and legacy flat role for moved items)
    const subItemRole = `${sectionRolePrefix} -> ${item.label} -> ${sub.label}`;
    const legacyDirectRole = `${sectionRolePrefix} -> ${sub.label}`;
    return userRoles.includes(subItemRole) || userRoles.includes(legacyDirectRole);
  });

  if (visibleSubs.length === 0 && !userRoles.includes(sectionRolePrefix) && !legacyAccess) return null;

  return (
    <div className="sidebar-subgroup">
      <button
        type="button"
        className={"sidebar-subgroup-title" + (isExpanded ? " active" : "")}
        onClick={() => {
          setIsExpanded((e: boolean) => !e);
          if (item.to) {
            navigate(item.to);
          }
        }}
      >
        <span>{item.label}</span>
        <span className={"chevron" + (isExpanded ? " expanded" : "")}>▶</span>
      </button>
      <div className={"sidebar-submenu" + (isExpanded ? " expanded" : "")}>
        <div className="sidebar-submenu-inner" style={{ paddingTop: 4, paddingBottom: 4 }}>
          {visibleSubs.map((sub: any) => (
            <NavLink
              key={sub.to}
              to={sub.to}
              end={visibleSubs.some((s: any) => s.to !== sub.to && s.to?.startsWith(sub.to + "/"))}
              className={({ isActive }) => "sidebar-sublink nested" + (isActive ? " active" : "")}
            >
              {sub.label}
            </NavLink>
          ))}
        </div>
      </div>
    </div>
  );
}

const STORAGE_KEY = "lii-nexus-sidebar-expanded-section";

function matchesNavItemPath(item: NavItem, pathname: string): boolean {
  if (item.to && (pathname === item.to || pathname.startsWith(item.to + "/"))) {
    return true;
  }
  if (item.items) {
    return item.items.some((sub) => matchesNavItemPath(sub, pathname));
  }
  return false;
}

function hasAnyNavItemRole(item: NavItem, parentPrefix: string, sectionPrefix: string, userRoles: string[]): boolean {
  const itemRole = `${parentPrefix} -> ${item.label}`;
  const legacySectionRole = `${sectionPrefix} -> ${item.label}`;
  if (userRoles.includes(itemRole) || userRoles.includes(legacySectionRole)) {
    return true;
  }
  if (item.items) {
    return item.items.some(
      (sub) =>
        hasAnyNavItemRole(sub, itemRole, sectionPrefix, userRoles) ||
        userRoles.includes(`${parentPrefix} -> ${sub.label}`)
    );
  }
  return false;
}

function findActiveSectionKey(pathname: string): string | null {
  for (const section of SECTIONS) {
    if (section.items.some((item) => matchesNavItemPath(item, pathname))) {
      return section.key;
    }
  }
  if (pathname.startsWith("/admin/costing/")) {
    return "costing-estimation";
  }
  if (pathname === "/admin/sourcewiz" || pathname.startsWith("/admin/sourcewiz/")) {
    return "sourcewiz";
  }
  return null;
}

function pageCrudModule(path: string): string | undefined {
  // Store shortcuts must retain the original Material Inward action restrictions.
  if (path === "/admin/material-inward" || path.startsWith("/admin/material-inward/")) return "Material Inward";
  const matches: Array<{path:string; label:string}> = [];
  const walk = (items: NavItem[], label: string) => items.forEach(item => {
    if (item.to && (path === item.to || path.startsWith(item.to + "/"))) matches.push({path:item.to,label});
    if (item.items) walk(item.items,label);
  });
  SECTIONS.forEach(section => walk(section.items,section.label));
  return matches.sort((a,b) => b.path.length-a.path.length)[0]?.label;
}
export default function AdminLayout() {
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const setSession = useAuthStore((s) => s.setSession);
  const accessToken = useAuthStore((s) => s.accessToken);
  const permissions = useAuthStore((s) => s.permissions);
  const navigate = useNavigate();
  const location = useLocation();
  const crudModule = pageCrudModule(location.pathname);
  const deniedModuleRead = !!crudModule && isModuleCrudConfigured(user?.roles || [], crudModule) && !resolveModuleCrudAccess(user,crudModule).canRead;

  useEffect(() => {
    // Refresh user object and roles from server on route change to strictly enforce permissions
    if (accessToken) {
      authApi.getMe().then(({ user: refreshedUser }) => {
        setSession(accessToken, refreshedUser, permissions);
      }).catch((err) => {
        console.error("Failed to refresh user profile:", err);
      });
    }
  }, [location.pathname]);

  const activeSectionKey = useMemo(() => findActiveSectionKey(location.pathname), [location.pathname]);

  const [expandedKey, setExpandedKey] = useState<string | null>(() => {
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
    return stored ?? null;
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("lii_sidebar_collapsed") === "true";
  });
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    try {
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
    } catch {
      // ignore cancelled prompt
    } finally {
      setDeferredInstallPrompt(null);
    }
  };

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("lii_sidebar_collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  // Auto-expand the section containing the active route (e.g. on refresh
  // or direct navigation), without overriding a user's manual choice to
  // collapse a different, non-active section.
  useEffect(() => {
    if (activeSectionKey) {
      setExpandedKey(activeSectionKey);
    }
  }, [activeSectionKey]);

  useEffect(() => {
    if (expandedKey) window.localStorage.setItem(STORAGE_KEY, expandedKey);
    else window.localStorage.removeItem(STORAGE_KEY);
  }, [expandedKey]);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  async function handleLogout() {
    await authApi.logout();
    clear();
    navigate("/login");
  }

  function toggleSection(key: string) {
    setExpandedKey((current) => (current === key ? null : key));
  }

  const sidebarContent = (
    <>
      <div className="sidebar-header" style={{ cursor: "pointer", padding: "16px", display: "flex", justifyContent: "center" }} onClick={() => navigate("/admin")}>
        <img src="/logo.jpg" alt="Laxmi Ideal Interiors" style={{ width: "100%", maxHeight: "80px", objectFit: "contain", borderRadius: "8px" }} />
      </div>

      <nav className="sidebar-nav">
        {SECTIONS.filter(section => {
          if (!user) return false;
          const userRoles = expandLegacyMenuRoles(user.roles || []);

          // System Admin bypasses all checks
          if (userRoles.includes("System Admin")) {
            return true;
          }

          // Granular check: Check if user has "Menu: Section" OR ANY "Menu: Section -> Item"
          const sectionRolePrefix = `Menu: ${section.label}`;
          return userRoles.some(r => r === sectionRolePrefix || r.startsWith(`${sectionRolePrefix} -> `));
        }).map((section) => {
          const isExpanded = expandedKey === section.key;
          const isSectionActive = activeSectionKey === section.key;

          // Filter section.items based on user roles
          const userRoles = expandLegacyMenuRoles(user?.roles || []);
          const isSystemAdmin = userRoles.includes("System Admin");
          const sectionRolePrefix = `Menu: ${section.label}`;

          const visibleItems = section.items.filter((item: any) => {
            if (isSystemAdmin) return true; // System Admin sees all
            return hasAnyNavItemRole(item, sectionRolePrefix, sectionRolePrefix, userRoles);
          });

          if (visibleItems.length === 0 && !userRoles.includes(sectionRolePrefix) && !isSystemAdmin) return null;

          return (
            <div className="sidebar-section" key={section.key}>
              <button
                type="button"
                className={"sidebar-section-header" + (isSectionActive ? " active" : "")}
                style={{ textAlign: "left", lineHeight: 1.35 }}
                onClick={() => {
                  toggleSection(section.key);
                  if (section.key === 'jarvis') {
                    navigate('/admin/jarvis');
                  } else if (section.key === 'task-center') {
                    navigate(`/admin/task-center`);
                  } else if (section.key === 'sourcewiz') {
                    navigate(`/admin/sourcewiz`);
                  } else {
                    navigate(`/admin/modules/${section.key}`);
                  }
                }}
                aria-expanded={isExpanded}
              >
                <span>{section.label}</span>
                <span className={"chevron" + (isExpanded ? " expanded" : "")}>▶</span>
              </button>
              <div className={"sidebar-submenu" + (isExpanded ? " expanded" : "")}>
                <div className="sidebar-submenu-inner">
                  {visibleItems.map((item: any) => {
                    if (item.items && !item.hideChildrenInSidebar) {
                      return (
                        <SidebarSubGroup
                          key={item.label}
                          item={item}
                          pathname={location.pathname}
                          userRoles={userRoles}
                          legacyAccess={isSystemAdmin}
                          sectionRolePrefix={sectionRolePrefix}
                        />
                      );
                    }
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) => "sidebar-sublink" + (isActive ? " active" : "")}
                      >
                        {item.label}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </nav>

    </>
  );

  return (
    <div className="admin-shell">
      <style>{SIDEBAR_STYLES}</style>

      <div className="mobile-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button className="mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open menu">☰</button>
          <span className="mobile-title">LII Nexus Admin</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <NotificationBell />
          {user?.avatarUrl ? (
            <img
              src={getAssetUrl(user.avatarUrl)}
              alt={user?.fullName}
              style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover", border: "1.5px solid #c7d2fe", cursor: "pointer" }}
              onClick={handleLogout}
              title={`${user?.fullName} (Tap to logout)`}
            />
          ) : (
            <div
              onClick={handleLogout}
              title={`${user?.fullName} (Tap to logout)`}
              style={{
                width: 32, height: 32, borderRadius: "50%",
                background: "linear-gradient(135deg, #4338ca, #6366f1)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontWeight: 700, fontSize: 13, color: "#fff", cursor: "pointer",
                border: "1.5px solid #c7d2fe",
              }}
            >
              {user?.fullName?.charAt(0)?.toUpperCase() ?? "?"}
            </div>
          )}
          <button
            onClick={handleLogout}
            style={{
              background: "#f1f5f9",
              color: "#475569",
              border: "1px solid #cbd5e1",
              padding: "4px 8px",
              borderRadius: "4px",
              fontSize: "11px",
              fontWeight: "600",
              cursor: "pointer",
            }}
          >
            Logout
          </button>
        </div>
      </div>

      {mobileOpen && <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />}

      <aside className={"admin-sidebar" + (mobileOpen ? " open" : "") + (sidebarCollapsed ? " collapsed" : "")}>
        <div className="mobile-sidebar-close-row" style={{ display: "flex", justifyContent: "flex-end", padding: "8px 12px 0" }}>
          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
            style={{
              background: "#f1f5f9",
              border: "1px solid #cbd5e1",
              borderRadius: "50%",
              width: "28px",
              height: "28px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: "14px",
              color: "#475569",
            }}
          >
            ✕
          </button>
        </div>
        {sidebarContent}
      </aside>

      <main className="admin-content">
        <div className="content-topbar">
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? "Show Sidebar" : "Hide Sidebar"}
            aria-label={sidebarCollapsed ? "Show Sidebar" : "Hide Sidebar"}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <line x1="9" y1="3" x2="9" y2="21" />
              {sidebarCollapsed ? (
                <polyline points="14 9 17 12 14 15" />
              ) : (
                <polyline points="16 9 13 12 16 15" />
              )}
            </svg>
          </button>
          <button
            type="button"
            className="global-back-btn"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate("/admin");
              }
            }}
            title="Go back to previous page"
            aria-label="Go back to previous page"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Back</span>
          </button>
          <div style={{ flex: 1 }} />
          {deferredInstallPrompt && (
            <button
              type="button"
              onClick={handleInstallPwa}
              title="Install LII Nexus as App"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                height: 34,
                padding: "0 12px",
                marginRight: 10,
                borderRadius: 8,
                border: "1px solid #99f6e4",
                background: "#f0fdfa",
                color: "#0f766e",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <span>📲</span>
              <span>Install App</span>
            </button>
          )}
          <JarvisVoiceOrb />
          <NotificationBell />
          {/* User profile in top-right */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            marginLeft: "16px",
            paddingLeft: "16px",
            borderLeft: "1px solid #e5e7eb",
          }}>
            {/* Avatar circle */}
            {user?.avatarUrl ? (
              <img
                src={getAssetUrl(user.avatarUrl)}
                alt={user?.fullName}
                style={{ width: 38, height: 38, borderRadius: "50%", objectFit: "cover", border: "2px solid #c7d2fe", flexShrink: 0 }}
              />
            ) : (
              <div style={{
                width: 38, height: 38, borderRadius: "50%",
                background: "linear-gradient(135deg, #4338ca, #6366f1)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontWeight: 800, fontSize: 16, color: "#fff", flexShrink: 0,
                border: "2px solid #c7d2fe",
              }}>
                {user?.fullName?.charAt(0)?.toUpperCase() ?? "?"}
              </div>
            )}
            <div style={{ textAlign: "right" }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "13px", color: "#111827", lineHeight: 1.2 }}>{user?.fullName}</p>
              <p style={{ margin: 0, fontSize: "12px", color: "#6b7280", lineHeight: 1.4 }}>{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              style={{
                background: "#fff",
                color: "#374151",
                border: "1px solid #d1d5db",
                padding: "6px 14px",
                borderRadius: "6px",
                fontWeight: "600",
                cursor: "pointer",
                fontSize: "13px",
                whiteSpace: "nowrap",
                transition: "background 0.15s",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "#f3f4f6")}
              onMouseLeave={e => (e.currentTarget.style.background = "#fff")}
            >
              Logout
            </button>
          </div>
        </div>
        <div className="content-inner" data-crud-module={crudModule}>
          {crudModule && !deniedModuleRead && isModuleCrudConfigured(user?.roles || [],crudModule) && !resolveModuleCrudAccess(user,crudModule).canWrite && !resolveModuleCrudAccess(user,crudModule).canEdit && <div role="status" style={{padding:12,marginBottom:12,background:"#eff6ff"}}>Read-only access for {crudModule}.</div>}
          <RouteErrorBoundary key={location.pathname}><Suspense fallback={<LoadStatus loading skeleton={isGalleryLoadingPath(location.pathname)} label="Loading page…" />}>{deniedModuleRead ? <div role="alert">Read permission is required for {crudModule}. Contact your administrator.</div> : <InitialPageLoad key={location.pathname} path={location.pathname}><Outlet /></InitialPageLoad>}</Suspense></RouteErrorBoundary>
        </div>
      </main>
      {/* Kiki assistant is available in the topbar and /admin/jarvis. */}
    </div>
  );
}

const SIDEBAR_STYLES = `
  * { box-sizing: border-box; }

  body, .admin-shell {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    letter-spacing: -0.01em;
  }

  h1, h2, h3, h4, .sidebar-header h2 {
    font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    letter-spacing: -0.02em;
  }

  /* Keep scrolling inside the admin panes instead of the outer document. */
  html:has(.admin-shell),
  body:has(.admin-shell) {
    height: 100%;
    overflow: hidden;
    overscroll-behavior: none;
  }

  #root:has(.admin-shell) {
    height: 100%;
    overflow: hidden;
  }

  .admin-shell {
    display: flex;
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    overscroll-behavior: none;
  }

  .admin-sidebar {
    width: 248px;
    flex-shrink: 0;
    height: 100vh;
    height: 100dvh;
    overflow-y: auto;
    overscroll-behavior-y: none;
    overflow-x: hidden;
    border-right: 1px solid #e5e7eb;
    background: #fafafa;
    display: flex;
    flex-direction: column;
    scrollbar-width: thin;
    scrollbar-color: #cbd5e1 transparent;
    transition: width 0.22s ease, border-color 0.22s ease;
  }
  .admin-sidebar.collapsed {
    width: 0;
    border-right-color: transparent;
    overflow: hidden;
  }
  .sidebar-toggle-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    background: #ffffff;
    color: #334155;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  }
  .sidebar-toggle-btn:hover {
    background: #f1f5f9;
    border-color: #cbd5e1;
    color: #0f172a;
  }
  .global-back-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 12px;
    margin-left: 10px;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    background: #ffffff;
    color: #334155;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  }
  .global-back-btn:hover {
    background: #f1f5f9;
    border-color: #cbd5e1;
    color: #0f172a;
  }
  @media (max-width: 768px) {
    .sidebar-toggle-btn {
      display: none;
    }
    .admin-sidebar.collapsed {
      width: 248px;
    }
  }
  .admin-sidebar::-webkit-scrollbar { width: 6px; }
  .admin-sidebar::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 3px; }
  .admin-sidebar::-webkit-scrollbar-track { background: transparent; }

  .sidebar-header {
    padding: 18px 16px 14px;
    border-bottom: 1px solid #eee;
    flex-shrink: 0;
  }
  .sidebar-header h2 {
    font-size: 15px;
    font-weight: 700;
    margin: 0;
    color: #111827;
    letter-spacing: -0.01em;
  }

  .sidebar-nav {
    flex: 1;
    padding: 10px 8px;
  }

  .sidebar-toplink {
    display: block;
    padding: 9px 12px;
    margin-bottom: 6px;
    border-radius: 6px;
    text-decoration: none;
    font-size: 13.5px;
    font-weight: 600;
    color: #374151;
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  .sidebar-toplink:hover { background: #eef0f3; }
  .sidebar-toplink.active { background: #e8edff; color: #3457d5; }

  .sidebar-section {
    margin-bottom: 2px;
  }

  .sidebar-section-header {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 12px;
    background: transparent;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 11.5px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #6b7280;
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  .sidebar-section-header:hover { background: #eef0f3; color: #374151; }
  .sidebar-section-header.active { color: #3457d5; }

  .chevron {
    display: inline-block;
    font-size: 9px;
    transition: transform 0.25s ease;
    color: inherit;
  }
  .chevron.expanded { transform: rotate(90deg); }

  .sidebar-submenu {
    max-height: 0;
    overflow: hidden;
    transition: max-height 0.25s ease;
  }
  .sidebar-submenu.expanded {
    max-height: 600px;
    transition: max-height 0.3s ease;
  }

  .sidebar-submenu-inner {
    padding: 2px 8px 6px 14px;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .sidebar-sublink {
    display: block;
    padding: 7px 12px;
    border-radius: 6px;
    text-decoration: none;
    font-size: 13px;
    color: #4b5563;
    border-left: 2px solid transparent;
    transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  }
  .sidebar-sublink:hover { background: #f3f4f6; color: #111827; }
  .sidebar-sublink.active { background: #e0e7ff; color: #4338ca; font-weight: 500; }

  .sidebar-subgroup {
    margin: 0;
  }
  .sidebar-subgroup-title {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    background: none;
    padding: 7px 12px;
    border-radius: 6px;
    font-size: 13px;
    color: #4b5563;
    border: none;
    border-left: 2px solid transparent;
    cursor: pointer;
    text-align: left;
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  .sidebar-subgroup-title:hover { background: #f3f4f6; color: #111827; }
  .sidebar-subgroup-title.active { color: #111827; font-weight: 500; }
  .sidebar-subgroup-title .chevron { font-size: 8px; color: #9ca3af; transition: transform 0.2s ease; }
  .sidebar-subgroup-title .chevron.expanded { transform: rotate(90deg); }
  .sidebar-sublink.nested {
    padding-left: 28px;
  }

  .sidebar-footer {
    flex-shrink: 0;
    padding: 14px 16px;
    border-top: 1px solid #eee;
    font-size: 12.5px;
    color: #6b7280;
  }
  .sidebar-user-name { margin: 0; font-weight: 600; color: #111827; }
  .sidebar-user-email { margin: 2px 0 10px; word-break: break-all; }
  .sidebar-logout {
    padding: 6px 12px;
    font-size: 12.5px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    background: #fff;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }
  .sidebar-logout:hover { background: #f3f4f6; }

  .admin-content {
    flex: 1;
    height: 100vh;
    height: 100dvh;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior-y: none;
    overflow-x: hidden;
    background: #fff;
    scrollbar-width: thin;
    scrollbar-color: #cbd5e1 transparent;
  }
  .content-topbar {
    display: flex;
    justify-content: flex-end;
    padding: 16px 24px 0;
  }
  .content-inner {
    padding: 16px 24px 32px;
  }

  .mobile-topbar { display: none; }
  .sidebar-backdrop { display: none; }
  .mobile-sidebar-close-row { display: none; }

  @media (max-width: 860px) {
    .mobile-sidebar-close-row { display: flex; }
    .mobile-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      position: fixed;
      top: 0; left: 0; right: 0;
      height: 52px;
      padding: 0 12px;
      background: #fff;
      border-bottom: 1px solid #e5e7eb;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      z-index: 100;
    }
    .mobile-menu-btn {
      border: none;
      background: transparent;
      font-size: 20px;
      cursor: pointer;
      padding: 4px 8px;
    }
    .mobile-title { font-size: 14px; font-weight: 700; color: #111827; }

    .admin-shell { flex-direction: column; }

    .admin-sidebar {
      position: fixed;
      top: 0;
      left: -280px;
      width: 270px;
      z-index: 150;
      box-shadow: 2px 0 16px rgba(0,0,0,0.15);
      transition: left 0.25s ease;
    }
    .admin-sidebar.open { left: 0; }

    .sidebar-backdrop {
      display: block;
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.4);
      z-index: 140;
    }

    .content-topbar {
      display: none !important;
    }

    .admin-content {
      margin-top: 52px;
      height: calc(100vh - 52px);
      height: calc(100dvh - 52px);
      overflow-x: auto !important;
      -webkit-overflow-scrolling: touch;
    }

    .content-inner {
      padding: 12px 8px 36px !important;
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
  }

  /* Professional Darker Table Styles for default tables */
  table:not(.sw-table):not(.sw-exact-table) {
    border-collapse: collapse !important;
  }
  table:not(.sw-table):not(.sw-exact-table) th, table:not(.sw-table):not(.sw-exact-table) td {
    border: 1px solid #94a3b8 !important; /* Professional Slate border color */
    padding: 12px 14px !important;
  }
  @media (max-width: 860px) {
    table th, table td {
      padding: 8px 10px !important;
      font-size: 13px !important;
    }
  }
  table:not(.sw-table):not(.sw-exact-table) th {
    background-color: #e2e8f0 !important; /* Slightly darker slate header */
    color: #0f172a !important; /* Bold text color */
    font-weight: 700 !important;
  }
  table:not(.sw-table):not(.sw-exact-table) tr:hover td {
    background-color: #f1f5f9 !important; /* Hover highlight row */
  }

  /* Additional UI tweaks for professional look */
  .table-pagination-controls, .table-filter-bar {
    border: 1px solid #94a3b8 !important;
  }
  .table-search-input, .table-column-filter, .table-page-size-select, .table-filter-reset-btn {
    border: 1px solid #94a3b8 !important;
  }

  /* Ultra-Clean Enterprise Styling for sw-table */
  table.sw-table {
    border-collapse: separate !important;
    border-spacing: 0 !important;
    border: none !important;
    width: 100% !important;
  }
  table.sw-table th {
    background-color: #f8fafc !important;
    color: #475569 !important;
    font-size: 0.72rem !important;
    font-weight: 700 !important;
    letter-spacing: 0.05em !important;
    text-transform: uppercase !important;
    border: none !important;
    border-bottom: 1px solid #e2e8f0 !important;
    padding: 12px 16px !important;
  }
  table.sw-table td {
    border: none !important;
    border-bottom: 1px solid #f1f5f9 !important;
    padding: 13px 16px !important;
    color: #1e293b !important;
    background: #ffffff !important;
  }
  table.sw-table tr:hover td {
    background-color: #f8fafc !important;
  }
  table.sw-table tr.sw-row-selected td {
    background-color: #f1f5f9 !important;
  }
`;
