import React from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
export function BuyerOrderDefinitionFields({ fields, formData, setFormData, uploadingFields, setUploadingFields }: {
 fields: any[]; formData: Record<string,any>; setFormData: React.Dispatch<React.SetStateAction<Record<string,any>>>;
 uploadingFields: Record<string,boolean>; setUploadingFields: React.Dispatch<React.SetStateAction<Record<string,boolean>>>;
}) {
  const handleFileUpload = async (fieldName: string, file: File | undefined) => {
    if (!file) return;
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
    } catch (err) {
      console.error("File upload failed:", err);
      alert("Failed to upload file. Please try again.");
    } finally {
      setUploadingFields((prev) => ({ ...prev, [fieldName]: false }));
    }
  };

 return <>
          {fields.map((field: any, index: number) => (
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
                        ? "image/*"
                        : field.type === "document"
                          ? ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.ppt,.pptx"
                          : undefined
                    }
                    onChange={(e) => handleFileUpload(field.name, e.target.files?.[0])}
                  />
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
 </>;
}
