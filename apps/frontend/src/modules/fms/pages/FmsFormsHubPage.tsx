import { FmsAttachmentUpload } from "../components/FmsAttachments";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import BuyerCartonOrderFormPage from "../../ordermanagement/pages/BuyerCartonOrderFormPage";
import { fmsApi, FmsManager, CreateFmsManagerDto } from "../api/fmsApi";
import { FmsFormBuilder } from "../components/FmsFormBuilder";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { axiosInstance } from "../../../services/api/axiosInstance";
import "./Fms.css";

export function GenericFmsForm({ fms }: { fms: FmsManager }) {
  const [reference, setReference] = useState("");
  const [formData, setFormData] = useState<any>({});
  const [uploadingFields, setUploadingFields] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleFileUpload = async (fieldName: string, file: File | undefined) => {
    if (!file) return;
    const MAX_FMS_UPLOAD_BYTES = 30 * 1024 * 1024;
    if (file.size > MAX_FMS_UPLOAD_BYTES) {
      alert("File is larger than 30 MB. Maximum allowed upload size is 30 MB.");
      return;
    }
    setUploadingFields((prev) => ({ ...prev, [fieldName]: true }));
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await axiosInstance.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const uploaded = res.data?.data;
      setFormData((prev: any) => ({
        ...prev,
        [fieldName]: {
          fileUrl: uploaded?.fileUrl || "",
          fileName: uploaded?.fileName || file.name,
          mimetype: uploaded?.mimetype || file.type,
        },
      }));
    } catch (err: any) {
      console.error("File upload failed:", err);
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        "Failed to upload file. Please try again.";
      alert(msg);
    } finally {
      setUploadingFields((prev) => ({ ...prev, [fieldName]: false }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reference || Object.values(uploadingFields).some(Boolean)) return;

    // Validate required upload fields
    if (fms.formFields) {
      for (const field of fms.formFields) {
        if (field.required && (field.type === "image" || field.type === "document" || field.type === "file")) {
          const val = formData[field.name];
          if (!val || !val.fileUrl) {
            alert(`Please upload "${field.label}" before submitting.`);
            return;
          }
        }
      }
    }

    try {
      setLoading(true);
      await fmsApi.startInstance(fms.id, reference, formData);
      alert(`FMS Instance started successfully for ${fms.name}!`);
      navigate(`/admin/fms/${fms.id}/grid`);
    } catch (err) {
      console.error(err);
      alert("Failed to start FMS instance");
    } finally {
      setLoading(false);
    }
  };

  const isAnyUploading = Object.values(uploadingFields).some(Boolean);

  return (
    <div style={{ padding: "20px" }}>
      <div style={{ padding: "2rem", maxWidth: "660px", margin: "0 auto", background: "white", borderRadius: "8px", boxShadow: "0 4px 6px rgba(0,0,0,0.1)" }}>
        <h2 style={{ marginBottom: "1.5rem", color: "#333" }}>{fms.name} Form</h2>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "bold" }}>Reference / Order ID <span style={{ color: "red" }}>*</span></label>
            <input
              type="text"
              required
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ced4da", boxSizing: "border-box" }}
              placeholder="Enter Reference or Order ID"
            />
          </div>
          
          <FmsAttachmentUpload formData={formData} setFormData={setFormData} setUploadingFields={setUploadingFields}/>
          {fms.formFields && fms.formFields.map((field: any, index: number) => (
            <div key={index}>
              <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "bold" }}>
                {field.label} {field.required && <span style={{ color: "red" }}>*</span>}
              </label>

              {field.type === "boolean" ? (
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    required={field.required}
                    checked={Boolean(formData[field.name])}
                    onChange={(e) => setFormData({ ...formData, [field.name]: e.target.checked })}
                  />
                  <span>Yes</span>
                </label>
              ) : field.type === "textarea" ? (
                <textarea
                  rows={3}
                  required={field.required}
                  value={formData[field.name] || ""}
                  onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ced4da", boxSizing: "border-box", resize: "vertical" }}
                />
              ) : field.type === "dropdown" ? (
                <select
                  required={field.required}
                  value={formData[field.name] || ""}
                  onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ced4da", background: "#fff" }}
                >
                  <option value="">-- Select {field.label} --</option>
                  {(field.options || []).map((opt: string, oIdx: number) => (
                    <option key={oIdx} value={opt}>{opt}</option>
                  ))}
                </select>
              ) : field.type === "image" || field.type === "document" || field.type === "file" ? (
                <div style={{ border: "1px dashed #cbd5e1", borderRadius: 8, padding: 12, background: "#f8fafc" }}>
                  <input
                    type="file"
                    accept={
                      field.type === "image"
                        ? "image/*,.heic,.heif"
                        : field.type === "document"
                          ? ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.ppt,.pptx,image/*"
                          : undefined
                    }
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      handleFileUpload(field.name, f);
                      e.target.value = "";
                    }}
                  />
                  <div style={{ marginTop: 6, fontSize: 11.5, color: "#64748b" }}>
                    {field.type === "image"
                      ? "Supports Images (JPG, PNG, WEBP, HEIC) — Max 30 MB"
                      : field.type === "document"
                        ? "Supports PDF, Excel (.xlsx/.xls/.csv), Word, Images — Max 30 MB"
                        : "Supports Images, PDF, Excel, Word & all files — Max 30 MB"}
                  </div>
                  {uploadingFields[field.name] && (
                    <div style={{ marginTop: 8, fontSize: 12.5, color: "#2563eb", fontWeight: 600 }}>
                      Uploading...
                    </div>
                  )}
                  {formData[field.name]?.fileUrl && !uploadingFields[field.name] && (
                    <div style={{ marginTop: 10 }}>
                      {field.type === "image" && (
                        <img
                          src={formData[field.name].fileUrl}
                          alt={formData[field.name].fileName}
                          style={{ maxWidth: "100%", maxHeight: 180, borderRadius: 6, border: "1px solid #e2e8f0", display: "block", marginBottom: 6 }}
                        />
                      )}
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <a
                          href={formData[field.name].fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: 13, color: "#2563eb", fontWeight: 600, wordBreak: "break-all" }}
                        >
                          {field.type === "image" ? "📷" : field.type === "document" ? "📄" : "📎"} {formData[field.name].fileName}
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...formData };
                            delete next[field.name];
                            setFormData(next);
                          }}
                          style={{ padding: "3px 8px", borderRadius: 4, border: "none", background: "#fee2e2", color: "#dc2626", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <input
                  type={
                    field.type === "date"
                      ? "date"
                      : field.type === "time"
                        ? "time"
                        : field.type === "number"
                          ? "number"
                          : field.type === "email"
                            ? "email"
                            : field.type === "phone"
                              ? "tel"
                              : field.type === "url"
                                ? "url"
                                : "text"
                  }
                  required={field.required}
                  value={formData[field.name] || ""}
                  onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", border: "1px solid #ced4da", boxSizing: "border-box" }}
                />
              )}
            </div>
          ))}

          <div style={{ marginTop: "1rem", display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button
              type="submit"
              disabled={loading || isAnyUploading}
              style={{ padding: "10px 20px", background: "#007bff", color: "white", border: "none", borderRadius: "6px", cursor: loading || isAnyUploading ? "not-allowed" : "pointer", fontWeight: 600 }}
            >
              {isAnyUploading ? "Uploading file..." : loading ? "Starting..." : "Start FMS"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function FmsFormsHubPage() {
  const navigate = useNavigate();
  const [fmsList, setFmsList] = useState<FmsManager[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const user = useAuthStore((state: any) => state.user);
  const isSystemAdmin = user?.roles?.includes("System Admin");

  const fetchFmsList = async () => {
    try {
      setLoading(true);
      const managers = await fmsApi.getAll();
      setFmsList(Array.isArray(managers) ? managers : []);
    } catch (err) {
      console.error("Failed to load FMS forms:", err);
      setFmsList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFmsList();
  }, []);

  const handleSaveForm = async (data: CreateFmsManagerDto) => {
    if (isAdding) {
      await fmsApi.create(data);
    } else if (activeTabId) {
      await fmsApi.update(activeTabId, data);
    }
    await fetchFmsList();
    setIsEditing(false);
    setIsAdding(false);
    if (isAdding) setActiveTabId(null);
  };

  if (isAdding) {
    return (
      <div className="fms-container" style={{ padding: "20px" }}>
        <button onClick={() => setIsAdding(false)} style={{ marginBottom: "20px", padding: "8px 16px", background: "#6c757d", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}>← Back to List</button>
        <FmsFormBuilder onSave={handleSaveForm} onCancel={() => setIsAdding(false)} />
      </div>
    );
  }

  if (activeTabId) {
    const activeFms = fmsList.find(f => f.id === activeTabId);
    if (!activeFms) return null;

    if (isEditing) {
      return (
        <div className="fms-container" style={{ padding: "20px" }}>
          <button onClick={() => setIsEditing(false)} style={{ marginBottom: "20px", padding: "8px 16px", background: "#6c757d", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}>← Back to Form</button>
          <FmsFormBuilder initialData={activeFms} onSave={handleSaveForm} onCancel={() => setIsEditing(false)} />
        </div>
      );
    }

    return (
      <div className="fms-container" style={{ padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h2 style={{ margin: 0 }}>Fill Form: {activeFms.name}</h2>
          <div style={{ display: "flex", gap: "10px" }}>
            {isSystemAdmin && (
              <button 
                onClick={() => setIsEditing(true)}
                style={{ padding: "8px 16px", background: "#ffc107", border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold" }}
              >
                ✏️ Edit Form Definition
              </button>
            )}
            <button 
              onClick={() => setActiveTabId(null)}
              style={{ padding: "8px 16px", background: "#6c757d", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}
            >
              Back to List
            </button>
          </div>
        </div>
        <div style={{ background: "#fff", borderRadius: "8px", boxShadow: "0 2px 4px rgba(0,0,0,0.1)", overflow: "auto" }}>
          {activeFms.name && activeFms.name.replace(/\s+/g, " ").trim().toLowerCase() === "buyer order to carton order" ? (
            <div style={{ padding: "20px" }}>
              <BuyerCartonOrderFormPage fms={activeFms} />
            </div>
          ) : (
            <GenericFmsForm fms={activeFms} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fms-container" style={{ padding: "20px" }}>
      <div className="fms-card">
        <div className="fms-card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px" }}>
          <h2 className="fms-title" style={{ margin: 0 }}>List of Forms</h2>
          <div style={{ display: "flex", gap: "10px" }}>
            {isSystemAdmin && (
              <button
                onClick={() => setIsAdding(true)}
                style={{ padding: "8px 16px", background: "#28a745", color: "white", border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold" }}
              >
                + Add New Form
              </button>
            )}
          </div>
        </div>
        <div className="fms-card-content" style={{ padding: "2rem" }}>
          {loading ? (
             <div className="fms-empty">Loading forms...</div>
          ) : fmsList.length === 0 ? (
            <div className="fms-empty">No forms available to fill.</div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "20px" }}>
              {fmsList.map(fms => (
                <div 
                  key={fms.id} 
                  style={{ 
                    border: "1px solid #dee2e6", 
                    borderRadius: "8px", 
                    padding: "20px",
                    background: "white",
                    boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px"
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#343a40" }}>{fms.name}</h3>
                  <p style={{ margin: 0, fontSize: "0.9rem", color: "#6c757d", flex: 1 }}>
                    Click below to view or fill this form.
                  </p>
                  <button 
                    onClick={() => setActiveTabId(fms.id)}
                    style={{ 
                      padding: "8px 16px", 
                      background: "#3457d5", 
                      color: "white", 
                      border: "none", 
                      borderRadius: "4px",
                      cursor: "pointer",
                      fontWeight: "bold",
                      marginTop: "10px"
                    }}
                  >
                    View Form
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
