import { useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { SECTIONS } from "../../shared/components/AdminLayout";
import { useAuthStore } from "../../modules/auth/hooks/useAuthStore";
import SourcewizHubPage from "../../modules/sourcewiz/pages/SourcewizHubPage";

export default function ModuleLandingPage() {
  const { moduleKey } = useParams();
  const user = useAuthStore((s) => s.user);

  if (moduleKey === "sourcewiz") {
    return <SourcewizHubPage />;
  }

  const section = useMemo(() => {
    return SECTIONS.find((s) => s.key === moduleKey);
  }, [moduleKey]);

  const visibleItems = useMemo(() => {
    if (!section || !user) return [];
    const userRoles = user.roles || [];
    const isSystemAdmin = userRoles.includes("System Admin");
    const sectionRolePrefix = `Menu: ${section.label}`;

    return section.items.filter((item: any) => {
      if (isSystemAdmin) return true;
      const itemRole = `${sectionRolePrefix} -> ${item.label}`;
      if (userRoles.includes(itemRole)) return true;
      if (item.items) {
        return item.items.some((sub: any) => {
          if (
            userRoles.includes(`${itemRole} -> ${sub.label}`) ||
            userRoles.includes(`${sectionRolePrefix} -> ${sub.label}`)
          ) {
            return true;
          }
          if (sub.items) {
            return sub.items.some(
              (child: any) =>
                userRoles.includes(`${itemRole} -> ${sub.label} -> ${child.label}`) ||
                userRoles.includes(`${itemRole} -> ${child.label}`) ||
                userRoles.includes(`${sectionRolePrefix} -> ${child.label}`)
            );
          }
          return false;
        });
      }
      return false;
    });
  }, [section, user]);

  if (!section) {
    return (
      <div style={{ padding: 40, textAlign: "center" }}>
        <h2 style={{ color: "#4b5563" }}>Module not found</h2>
      </div>
    );
  }

  return (
    <div style={{ padding: "32px 40px", maxWidth: 1200, margin: "0 auto" }}>
      <div style={{ marginBottom: 40 }}>
        <h1 style={{ 
          fontSize: 32, 
          fontWeight: 800, 
          color: "#0f172a", 
          margin: "0 0 12px 0",
          letterSpacing: "-0.02em"
        }}>
          Welcome to {section.label} Module
        </h1>
        {section.key !== "business-partner-management" && (
          <p style={{ color: "#64748b", fontSize: 16, maxWidth: 600, lineHeight: 1.5 }}>
            Access all {section.label.toLowerCase()} module tools and features below.
          </p>
        )}
      </div>

      {visibleItems.length === 0 ? (
        <div style={{ 
          background: "#fff", 
          padding: 40, 
          borderRadius: 16, 
          textAlign: "center",
          border: "1px dashed #cbd5e1"
        }}>
          <p style={{ color: "#94a3b8", fontSize: 16 }}>
            You don't have any sub-modules assigned within {section.label}.
          </p>
        </div>
      ) : (
        <div style={{ 
          display: "grid", 
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", 
          gap: 24 
        }}>
          {visibleItems.map((item: any) => {
            // If a group has its own dedicated hub page (hideChildrenInSidebar + to), render it as a clean Sub-Module card
            if (item.hideChildrenInSidebar && item.to) {
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    background: "#fff",
                    border: "1px solid #bfdbfe",
                    borderRadius: 16,
                    padding: 24,
                    textDecoration: "none",
                    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05)",
                    transition: "transform 0.2s, box-shadow 0.2s",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = "translateY(-4px)";
                    e.currentTarget.style.boxShadow =
                      "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "translateY(0)";
                    e.currentTarget.style.boxShadow =
                      "0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05)";
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
                    <h3 style={{ fontSize: 18, fontWeight: 700, color: "#1e293b", margin: 0 }}>
                      {item.label}
                    </h3>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "3px 8px",
                        borderRadius: 999,
                        background: "#eff6ff",
                        color: "#2563eb",
                        whiteSpace: "nowrap",
                      }}
                    >
                      Sub-Module
                    </span>
                  </div>
                  <p style={{ color: "#64748b", fontSize: 14, margin: "0 0 16px 0", flex: 1 }}>
                    Manage Administrative Master, Human Resource Master, Costing Master, Shipping &amp; Dispatch Master, and all master configurations
                  </p>
                  <div style={{ color: "#3b82f6", fontWeight: 600, fontSize: 14, display: "flex", alignItems: "center", gap: 4 }}>
                    Open Sub-Module <span>&rarr;</span>
                  </div>
                </Link>
              );
            }

            const isGroup = !!item.items;
            // If it's a group, clicking the card navigates to the first sub-item, 
            // or we just render sub-items as nested links.
            if (isGroup) {
              return (
                <div 
                  key={item.label}
                  style={{
                    background: "#fff",
                    border: "1px solid #e2e8f0",
                    borderRadius: 16,
                    padding: 24,
                    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05)",
                  }}
                >
                  <h3 style={{ fontSize: 18, fontWeight: 700, color: "#1e293b", margin: "0 0 16px 0" }}>
                    {item.label}
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {item.items.map((sub: any) => {
                      // Need to check if sub is visible too
                      const userRoles = user?.roles || [];
                      const isSysAdmin = userRoles.includes("System Admin");
                      const secRolePrefix = `Menu: ${section.label}`;
                      const subItemRole = `${secRolePrefix} -> ${item.label} -> ${sub.label}`;
                      const legacyDirectRole = `${secRolePrefix} -> ${sub.label}`;
                      
                      const hasChildRole = sub.items
                        ? sub.items.some(
                            (child: any) =>
                              userRoles.includes(`${subItemRole} -> ${child.label}`) ||
                              userRoles.includes(`${secRolePrefix} -> ${item.label} -> ${child.label}`) ||
                              userRoles.includes(`${secRolePrefix} -> ${child.label}`)
                          )
                        : false;

                      const isSubVisible =
                        isSysAdmin ||
                        userRoles.includes(subItemRole) ||
                        userRoles.includes(legacyDirectRole) ||
                        hasChildRole;
                      
                      if (!isSubVisible) return null;
                      const targetTo = sub.to || sub.items?.[0]?.to;
                      if (!targetTo) return null;

                      return (
                        <Link 
                          key={`${sub.label}-${targetTo}`}
                          to={targetTo}
                          style={{
                            display: "block",
                            padding: "10px 16px",
                            background: "#f8fafc",
                            borderRadius: 8,
                            color: "#3b82f6",
                            fontWeight: 500,
                            textDecoration: "none",
                            transition: "background-color 0.2s"
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "#eff6ff"}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "#f8fafc"}
                        >
                          {sub.label} &rarr;
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            }

            // Normal Item Card
            return (
              <Link 
                key={item.to}
                to={item.to}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  background: "#fff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 16,
                  padding: 24,
                  textDecoration: "none",
                  boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05)",
                  transition: "transform 0.2s, box-shadow 0.2s",
                  cursor: "pointer",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-4px)";
                  e.currentTarget.style.boxShadow = "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05)";
                }}
              >
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "#1e293b", margin: "0 0 8px 0" }}>
                  {item.label}
                </h3>
                <p style={{ color: "#64748b", fontSize: 14, margin: "0 0 16px 0", flex: 1 }}>
                  Access {item.label.toLowerCase()} tools
                </p>
                <div style={{ color: "#3b82f6", fontWeight: 600, fontSize: 14, display: "flex", alignItems: "center", gap: 4 }}>
                  Open Module <span>&rarr;</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
