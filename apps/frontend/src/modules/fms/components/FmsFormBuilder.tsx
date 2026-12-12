import React, { useState } from "react";
import { CreateFmsManagerDto, FmsManager } from "../api/fmsApi";

export type FmsFieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "time"
  | "email"
  | "phone"
  | "url"
  | "dropdown"
  | "boolean"
  | "image"
  | "document"
  | "file";

export interface FormField {
  name: string;
  label: string;
  type: FmsFieldType;
  required: boolean;
  options?: string[]; // For dropdown fields
  placeholder?: string;
}

const FIELD_TYPE_OPTIONS: Array<{ value: FmsFieldType; label: string }> = [
  { value: "text", label: "Short Text" },
  { value: "textarea", label: "Long Text / Paragraph" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "time", label: "Time" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone Number" },
  { value: "url", label: "Website / URL" },
  { value: "dropdown", label: "Dropdown (Select)" },
  { value: "boolean", label: "Yes / No (Checkbox)" },
  { value: "image", label: "📷 Image Upload" },
  { value: "document", label: "📄 Document Upload (PDF / Word / Excel)" },
  { value: "file", label: "📎 Any File Upload" },
];

interface FmsFormBuilderProps {
  initialData?: FmsManager;
  onSave: (data: CreateFmsManagerDto) => Promise<void>;
  onCancel: () => void;
}

export function FmsFormBuilder({ initialData, onSave, onCancel }: FmsFormBuilderProps) {
  const [name, setName] = useState(initialData?.name || "");
  const [description, setDescription] = useState(initialData?.description || "");
  const [fields, setFields] = useState<FormField[]>(initialData?.formFields || []);
  const [loading, setLoading] = useState(false);

  const addField = (defaultType: FmsFieldType = "text") => {
    setFields([...fields, { name: "", label: "", type: defaultType, required: false, options: [] }]);
  };

  const updateField = (index: number, key: keyof FormField, value: any) => {
    const newFields = [...fields];
    const prev = newFields[index];
    newFields[index] = { ...prev, [key]: value };
    // Auto-generate variable name from label if name was empty or matched previous auto-slug
    if (key === "label") {
      const prevSlug = (prev.label || "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").toLowerCase();
      if (!prev.name || prev.name === prevSlug) {
        newFields[index].name = String(value || "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").toLowerCase();
      }
    }
    setFields(newFields);
  };

  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    const copy = [...fields];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    setFields(copy);
  };

  const removeField = (index: number) => {
    setFields(fields.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      alert("Form Name and Description are required.");
      return;
    }

    const sanitizedFields = fields.map((f, idx) => ({
      ...f,
      label: f.label.trim(),
      name: (f.name || f.label || `field_${idx + 1}`).trim().replace(/\s+/g, "_").toLowerCase(),
      options:
        f.type === "dropdown"
          ? (f.options || []).map((o) => o.trim()).filter(Boolean)
          : undefined,
    }));

    try {
      setLoading(true);
      await onSave({
        name: name.trim(),
        description: description.trim(),
        formFields: sanitizedFields,
      });
    } catch (err) {
      console.error(err);
      alert("Failed to save form definition");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: "24px", background: "white", borderRadius: "10px", boxShadow: "0 2px 8px rgba(0,0,0,0.08)" }}>
      <h2 style={{ marginBottom: "20px", color: "#0f172a" }}>
        {initialData ? "Edit Form Definition" : "Create New Form Definition"}
      </h2>
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {/* Basic Info */}
        <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: 700, fontSize: 13.5, color: "#334155" }}>
              Form Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. Sample Approval Form"
              style={{ width: "100%", padding: "10px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
            />
          </div>
          <div style={{ flex: 1, minWidth: 240 }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: 700, fontSize: 13.5, color: "#334155" }}>
              Description *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              placeholder="Brief description of what this form collects"
              style={{ width: "100%", padding: "10px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
            />
          </div>
        </div>

        {/* Dynamic Fields */}
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: "12px" }}>
            <h3 style={{ margin: 0, color: "#0f172a", fontSize: 16 }}>Custom Form Fields</h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => addField("image")}
                style={{ padding: "6px 12px", background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", borderRadius: "6px", cursor: "pointer", fontSize: "13px", fontWeight: 600 }}
              >
                📷 + Image Field
              </button>
              <button
                type="button"
                onClick={() => addField("document")}
                style={{ padding: "6px 12px", background: "#fef3c7", color: "#92400e", border: "1px solid #fcd34d", borderRadius: "6px", cursor: "pointer", fontSize: "13px", fontWeight: 600 }}
              >
                📄 + Document Field
              </button>
              <button
                type="button"
                onClick={() => addField("text")}
                style={{ padding: "6px 14px", background: "#16a34a", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "13.5px", fontWeight: 700 }}
              >
                + Add Field
              </button>
            </div>
          </div>

          {fields.length === 0 ? (
            <div style={{ padding: "24px", textAlign: "center", background: "#f8fafc", borderRadius: "8px", border: "1px dashed #cbd5e1", color: "#64748b", fontSize: 14 }}>
              No custom fields added yet. Click <strong>+ Add Field</strong>, <strong>📷 + Image Field</strong>, or <strong>📄 + Document Field</strong> to design your form.
              <div style={{ fontSize: 12.5, marginTop: 6, color: "#94a3b8" }}>
                Note: "Reference / Order ID" is automatically included for all forms.
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {fields.map((field, index) => (
                <div
                  key={index}
                  style={{
                    background: "#f8fafc",
                    padding: "12px 14px",
                    borderRadius: "8px",
                    border: "1px solid #e2e8f0",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveField(index, -1)}
                        title="Move up"
                        style={{ padding: "2px 6px", fontSize: 10, border: "1px solid #cbd5e1", background: "#fff", borderRadius: 4, cursor: index === 0 ? "not-allowed" : "pointer", opacity: index === 0 ? 0.4 : 1 }}
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={index === fields.length - 1}
                        onClick={() => moveField(index, 1)}
                        title="Move down"
                        style={{ padding: "2px 6px", fontSize: 10, border: "1px solid #cbd5e1", background: "#fff", borderRadius: 4, cursor: index === fields.length - 1 ? "not-allowed" : "pointer", opacity: index === fields.length - 1 ? 0.4 : 1 }}
                      >
                        ▼
                      </button>
                    </div>

                    <div style={{ flex: 1.2, minWidth: 180 }}>
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => updateField(index, "label", e.target.value)}
                        placeholder="Field Label (e.g. Product Photo, PO Document)"
                        required
                        style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: 150 }}>
                      <input
                        type="text"
                        value={field.name}
                        onChange={(e) => updateField(index, "name", e.target.value)}
                        placeholder="Variable Name (e.g. product_photo)"
                        required
                        style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
                      />
                    </div>

                    <div style={{ width: "220px" }}>
                      <select
                        value={field.type}
                        onChange={(e) => updateField(index, "type", e.target.value)}
                        style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff" }}
                      >
                        {FIELD_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) => updateField(index, "required", e.target.checked)}
                        id={`req-${index}`}
                      />
                      <label htmlFor={`req-${index}`} style={{ fontSize: "13.5px", cursor: "pointer", fontWeight: 600, color: "#334155" }}>
                        Required
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeField(index)}
                      style={{ padding: "8px 12px", background: "#ef4444", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: 600, fontSize: 13 }}
                    >
                      Delete
                    </button>
                  </div>

                  {/* Extra config row for Dropdown options */}
                  {field.type === "dropdown" && (
                    <div style={{ paddingLeft: 32 }}>
                      <input
                        type="text"
                        value={(field.options || []).join(", ")}
                        onChange={(e) =>
                          updateField(
                            index,
                            "options",
                            e.target.value.split(",").map((s) => s.trim())
                          )
                        }
                        placeholder="Dropdown options separated by comma (e.g. Option 1, Option 2, Option 3)"
                        style={{ width: "100%", padding: "7px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: 13, boxSizing: "border-box", background: "#ffffff" }}
                      />
                    </div>
                  )}

                  {/* Helpful badge for upload field types */}
                  {(field.type === "image" || field.type === "document" || field.type === "file") && (
                    <div style={{ paddingLeft: 32, fontSize: 12, color: "#475569" }}>
                      {field.type === "image"
                        ? "📷 Users will be able to upload an image (JPG, PNG, WEBP, HEIC) with live preview."
                        : field.type === "document"
                          ? "📄 Users will be able to upload documents (PDF, DOC, DOCX, XLS, XLSX, CSV, TXT)."
                          : "📎 Users will be able to upload any file attachment (up to 50 MB)."}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px", borderTop: "1px solid #e2e8f0", paddingTop: "18px" }}>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            style={{ padding: "10px 20px", background: "#64748b", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: 600 }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            style={{ padding: "10px 22px", background: "#2563eb", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: 700 }}
          >
            {loading ? "Saving..." : "Save Form Definition"}
          </button>
        </div>
      </form>
    </div>
  );
}
