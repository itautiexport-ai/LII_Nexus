import { axiosInstance } from "../../../../services/api/axiosInstance";
import { isCrudSystemAdmin, displayModuleCrudAccess, toggleRecordedModuleAction, ModuleAccessBaseline } from "../../../../shared/utils/moduleCrud";
import { useEffect, useState } from "react";
import { rolesApi, RoleRecord } from "../../roles/api/rolesApi";
import { usersApi, UserRecord } from "../../users/api/usersApi";
import { SECTIONS } from "../../../../shared/components/AdminLayout";
import {
  CRUD_ACTIONS,
  CrudAction,
} from "../../../auth/hooks/usePermissions";

export default function PermissionsPage() {
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [stagedRoles, setStagedRoles] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [baselines, setBaselines] = useState<Record<string, ModuleAccessBaseline>>({});
  const [accessLoaded, setAccessLoaded] = useState(false);
  const [accessError, setAccessError] = useState("");

  useEffect(() => {
    let active = true;
    axiosInstance.get("/module-access").then(response => {
      if (active) { setBaselines(response.data.data); setAccessLoaded(true); }
    }).catch(() => { if (active) setAccessError("Unable to load existing access. Reload before changing permissions."); });
    rolesApi.list().then(list => { if (active) setRoles(list); }).catch(console.error);
    (async () => {
      const all = new Map<string, UserRecord>();
      for (let page = 1; ; page++) {
        const result = await usersApi.list("", page, 500);
        const before = all.size;
        result.items.forEach(user => all.set(user.id, user));
        if (all.size >= result.totalItems || !result.items.length) break;
        if (all.size === before) throw new Error("Unable to load remaining users.");
      }
      if (active) setUsers([...all.values()]);
    })().catch(console.error);
    return () => { active = false; };
  }, []);

  const selectedUser = users.find(u => u.id === selectedUserId);

  useEffect(() => {
    if (selectedUser) {
      setStagedRoles(selectedUser.roles || []);
    } else {
      setStagedRoles([]);
    }
  }, [selectedUserId, selectedUser]); // It's fine if this resets when selectedUser updates after save

  const getOrCreateRole = async (roleName: string) => {
    const existingRole = roles.find(r => r.name === roleName);
    if (existingRole) return existingRole;

    // Create it dynamically if it doesn't exist
    const newRole = await rolesApi.create(roleName, `Navigation access to ${roleName}`);
    setRoles(prev => [...prev, newRole]);
    return newRole;
  };

  const handleToggleMenuRole = (roleName: string, isAssigned: boolean) => {
    if (isAssigned) {
      setStagedRoles(prev => prev.filter(r => r !== roleName));
    } else {
      setStagedRoles(prev => [...prev, roleName]);
    }
  };

  const handleToggleCrudAction = (label: string, action: CrudAction, assigned: boolean) => {
    setStagedRoles(previous => toggleRecordedModuleAction(previous, label, action, assigned, displayModuleCrudAccess({...selectedUser,roles:previous},label,baselines[selectedUserId])));
  };

  const handleSave = async () => {
    if (!selectedUserId || !selectedUser || !accessLoaded) return;
    setIsSaving(true);
    try {
      const originalRoles = selectedUser.roles || [];
      const rolesToAdd = stagedRoles.filter(r => !originalRoles.includes(r));
      const rolesToRemove = originalRoles.filter(r => !stagedRoles.includes(r));

      for (const roleName of rolesToAdd) {
        const role = await getOrCreateRole(roleName);
        await rolesApi.assignToUser(selectedUserId, role.id);
      }

      for (const roleName of rolesToRemove) {
        const role = roles.find(r => r.name === roleName);
        if (role) {
          await rolesApi.removeFromUser(selectedUserId, role.id);
        }
      }

      const refreshed = await axiosInstance.get("/module-access");
      setBaselines(refreshed.data.data);

      // Update local users array
      setUsers(prevUsers => prevUsers.map(u =>
        u.id === selectedUserId
          ? { ...u, roles: stagedRoles }
          : u
      ));

      alert("Permissions saved successfully. Sign in again to refresh visible controls.");
    } catch (err) {
      console.error("Failed to save roles", err);
      alert("Failed to save user permissions.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 16, color: "#111827", fontWeight: 700 }}>User Permissions Assignment</h1>
      <p style={{ color: "#6b7280", fontSize: 14, marginBottom: 32 }}>
        Existing menu and role access is shown below. Changes apply after Save Permissions. Creator, department and record-specific restrictions still apply. Delete remains System Admin only.
      </p>

      {accessError && <p role="alert">{accessError}</p>}
      {!accessLoaded && !accessError && <p role="status">Loading existing access…</p>}
      <div style={{ background: "#f9fafb", padding: 24, borderRadius: 12, border: "1px solid #e5e7eb", marginBottom: 48 }}>
        <div style={{ marginBottom: 24 }}>
          <label style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#374151", marginBottom: 8 }}>
            Select User
          </label>
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            style={{ width: "100%", maxWidth: 400, padding: "10px 14px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 15 }}
          >
            <option value="">-- Select a User --</option>
            {users.map(u => (
              <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>
            ))}
          </select>
        </div>

        {selectedUser && (
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: "#111827", marginBottom: 16 }}>
              Navigation Permissions
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {SECTIONS.map(section => {
                const sectionRoleName = `Menu: ${section.label}`;
                const isSectionAssigned = stagedRoles.includes(sectionRoleName);
                const supportsCrud = true;
                const effectiveCrud = displayModuleCrudAccess({...selectedUser, roles: stagedRoles}, section.label,baselines[selectedUserId]);
                const selectedIsSystemAdmin = isCrudSystemAdmin(selectedUser);
                const hasAnySubModuleAssigned = stagedRoles.some(
                  (r) => r === sectionRoleName || r.startsWith(`${sectionRoleName} -> `)
                );

                return (
                  <div key={section.key} style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, overflow: "hidden" }}>
                    {/* Main Module Checkbox + Granular Read / Write / Edit / Delete Controls */}
                    <div style={{
                      padding: "12px 16px", background: isSectionAssigned ? "#f0fdf4" : "#f9fafb",
                      borderBottom: "1px solid #e5e7eb", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <input
                          type="checkbox"
                          checked={isSectionAssigned}
                          onChange={() => {
                            const allRolesForSection = [sectionRoleName];
                            const collectRoles = (items: any[], prefix: string) => {
                              items.forEach((entry: any) => {
                                const role = `${prefix} -> ${entry.label}`;
                                if (entry.items && entry.items.length > 0) {
                                  allRolesForSection.push(role);
                                  collectRoles(entry.items, role);
                                } else {
                                  allRolesForSection.push(role);
                                }
                              });
                            };
                            collectRoles(section.items, sectionRoleName);

                            if (isSectionAssigned) {
                              // Deselect main module, all its sub-modules, and its CRUD roles
                              setStagedRoles(prev =>
                                prev.filter(
                                  r => !allRolesForSection.includes(r)
                                )
                              );
                            } else {
                              // Select main module & sub-modules + default Read permission for data modules
                              setStagedRoles(prev =>
                                Array.from(
                                  new Set([
                                    ...prev,
                                    ...allRolesForSection,

                                  ])
                                )
                              );
                            }
                          }}
                          style={{ width: 16, height: 16, cursor: "pointer" }}
                        />
                        <span style={{ fontWeight: 700, fontSize: 15, color: "#111827", textTransform: "uppercase" }}>{section.label} (Main Module)</span>
                      </div>

                      {supportsCrud && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            flexWrap: "wrap",
                            opacity: hasAnySubModuleAssigned ? 1 : 0.6,
                          }}
                        >
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#64748b", marginRight: 2 }}>
                            Access Rights:
                          </span>
                          {CRUD_ACTIONS.map((action) => {
                            const accessKey = ({Read:"canRead", Write:"canWrite", Edit:"canEdit", Delete:"canDelete"} as const)[action];
                            const isChecked = effectiveCrud[accessKey];
                            const badgeColors: Record<CrudAction, { bg: string; border: string; text: string }> = {
                              Read: { bg: "#ecfdf5", border: "#6ee7b7", text: "#047857" },
                              Write: { bg: "#eff6ff", border: "#93c5fd", text: "#1d4ed8" },
                              Edit: { bg: "#fffbeb", border: "#fcd34d", text: "#b45309" },
                              Delete: { bg: "#fef2f2", border: "#fca5a5", text: "#b91c1c" },
                            };
                            const palette = badgeColors[action];
                            return (
                              <label
                                key={action}
                                title={
                                  action === "Read"
                                    ? `Allow viewing ${section.label}`
                                    : action === "Write"
                                      ? `Allow adding / creating / uploading in ${section.label}`
                                      : action === "Edit"
                                        ? `Allow editing records in ${section.label}`
                                        : "Delete remains restricted to System Admin"
                                }
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 5,
                                  padding: "4px 10px",
                                  borderRadius: 999,
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  userSelect: "none",
                                  background: isChecked ? palette.bg : "#ffffff",
                                  border: `1px solid ${isChecked ? palette.border : "#d1d5db"}`,
                                  color: isChecked ? palette.text : "#4b5563",
                                  transition: "all 0.15s ease",
                                }}
                              >
                                <input
                                  type="checkbox"
                                  aria-label={`${action} access for ${section.label}`}
                                  checked={isChecked}
                                  disabled={!accessLoaded || selectedIsSystemAdmin || (action === "Delete" && !selectedIsSystemAdmin)}
                                  onChange={() =>
                                    handleToggleCrudAction(section.label, action, isChecked)
                                  }
                                  style={{ width: 13, height: 13, cursor: "pointer", margin: 0 }}
                                />
                                <span>{action}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Sub Modules Checkboxes */}
                    <div style={{ padding: "12px 16px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
                      {section.items.map((item: any) => {
                        const isSubGroup = !!item.items;

                        if (isSubGroup) {
                          const collectGroupRoles = (entries: any[], prefix: string): string[] => {
                            const list: string[] = [];
                            entries.forEach((entry: any) => {
                              const r = `${prefix} -> ${entry.label}`;
                              list.push(r);
                              if (entry.items && entry.items.length > 0) {
                                list.push(...collectGroupRoles(entry.items, r));
                              }
                            });
                            return list;
                          };
                          const groupPrefix = `${sectionRoleName} -> ${item.label}`;
                          const allRolesForGroup = collectGroupRoles(item.items, groupPrefix);

                          return (
                            <div key={item.label} style={{ borderLeft: "2px solid #e5e7eb", paddingLeft: 12 }}>
                              <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, cursor: "pointer" }}>
                                <input
                                  type="checkbox"
                                  checked={allRolesForGroup.length > 0 && allRolesForGroup.every((r) => stagedRoles.includes(r))}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setStagedRoles(prev => Array.from(new Set([...prev, ...allRolesForGroup])));
                                    } else {
                                      setStagedRoles(prev => prev.filter(r => !allRolesForGroup.includes(r)));
                                    }
                                  }}
                                />
                                <strong style={{ fontSize: 13, color: "#4b5563" }}>{item.label} (Group)</strong>
                              </label>
                              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                {item.items.map((sub: any) => {
                                  const subRoleName = `${sectionRoleName} -> ${item.label} -> ${sub.label}`;
                                  if (sub.items && sub.items.length > 0) {
                                    const nestedRoles = [
                                      subRoleName,
                                      ...sub.items.map((child: any) => `${subRoleName} -> ${child.label}`),
                                    ];
                                    const isNestedAllAssigned = nestedRoles.every((r) => stagedRoles.includes(r));
                                    return (
                                      <div key={sub.label} style={{ borderLeft: "2px solid #dbeafe", paddingLeft: 10, marginTop: 2, marginBottom: 2 }}>
                                        <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, cursor: "pointer" }}>
                                          <input
                                            type="checkbox"
                                            checked={isNestedAllAssigned}
                                            onChange={(e) => {
                                              if (e.target.checked) {
                                                setStagedRoles(prev => Array.from(new Set([...prev, ...nestedRoles])));
                                              } else {
                                                setStagedRoles(prev => prev.filter(r => !nestedRoles.includes(r)));
                                              }
                                            }}
                                          />
                                          <strong style={{ fontSize: 13, color: "#1d4ed8" }}>{sub.label} (Sub-Module)</strong>
                                        </label>
                                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                          {sub.items.map((child: any) => {
                                            const childRoleName = `${subRoleName} -> ${child.label}`;
                                            const isChildAssigned = stagedRoles.includes(childRoleName);
                                            return (
                                              <label key={child.label} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                                <input
                                                  type="checkbox"
                                                  checked={isChildAssigned}
                                                  onChange={() => handleToggleMenuRole(childRoleName, isChildAssigned)}
                                                />
                                                <span style={{ fontSize: 13, color: "#374151" }}>{child.label}</span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  }

                                  const isSubAssigned = stagedRoles.includes(subRoleName);
                                  return (
                                    <label key={sub.label} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                      <input
                                        type="checkbox"
                                        checked={isSubAssigned}
                                        onChange={() => handleToggleMenuRole(subRoleName, isSubAssigned)}
                                      />
                                      <span style={{ fontSize: 14, color: "#374151" }}>{sub.label}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }

                        // Normal Item
                        const itemRoleName = `${sectionRoleName} -> ${item.label}`;
                        const isItemAssigned = stagedRoles.includes(itemRoleName);
                        return (
                          <label key={item.label} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={isItemAssigned}
                              onChange={() => handleToggleMenuRole(itemRoleName, isItemAssigned)}
                            />
                            <span style={{ fontSize: 14, color: "#374151" }}>{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 24, display: "flex", justifyContent: "flex-end" }}>
              <button
                onClick={handleSave}
                disabled={isSaving || !accessLoaded}
                style={{
                  background: isSaving ? "#9ca3af" : "#1a7f37",
                  color: "#fff",
                  padding: "10px 24px",
                  fontSize: 15,
                  fontWeight: 600,
                  borderRadius: 6,
                  border: "none",
                  cursor: isSaving ? "not-allowed" : "pointer",
                  transition: "background-color 0.2s"
                }}
              >
                {isSaving ? "Saving..." : "Save Permissions"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
