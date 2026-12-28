import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { masterDataApi } from "../../admin/masterdata/api/masterDataApi";

interface BuyerOption {
  id: string;
  name: string;
  aliasName: string;
}

interface SampleDraftRow {
  rowKey: string;
  imageUrl: string;
  extraImages: string[];
  buyerId: string;
  buyerName: string;
  aliasName: string;
  sampleName: string;
  sampleSize: string;
  material: string;
  quantity: string;
  completionDate: string;
  woodFinish: string;
  metalFinish: string;
  notes: string;
  status: "Not Started" | "Planned" | "Under Production" | "Completed" | "Approved" | "Not Approved";
}

function createEmptyRow(defaults?: Partial<SampleDraftRow>): SampleDraftRow {
  return {
    rowKey: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    imageUrl: "",
    extraImages: [],
    buyerId: "",
    buyerName: "",
    aliasName: "",
    sampleName: "",
    sampleSize: "",
    material: "",
    quantity: "",
    completionDate: "",
    woodFinish: "",
    metalFinish: "",
    notes: "",
    status: "Not Started",
    ...defaults,
  };
}

function cleanFileNameToSampleName(fileName: string): string {
  return fileName
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

export default function SamplingRequestPage() {
  const navigate = useNavigate();
  const { id: editId } = useParams<{ id?: string }>();
  const isEditMode = Boolean(editId);

  const [buyers, setBuyers] = useState<BuyerOption[]>([]);
  const [rows, setRows] = useState<SampleDraftRow[]>([createEmptyRow()]);
  const [sampleNo, setSampleNo] = useState("");

  // Optional quick defaults for bulk-uploaded rows
  const [defaultBuyerName, setDefaultBuyerName] = useState("");
  const [defaultCompletionDate, setDefaultCompletionDate] = useState("");

  const [uploadingImages, setUploadingImages] = useState(false);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  useEffect(() => {
    masterDataApi
      .getBuyers()
      .then((list: any[]) => {
        const mapped = (Array.isArray(list) ? list : [])
          .map((b: any) => ({
            id: String(b.id || b.name || ""),
            name: String(b.name || b.buyer_name || b.buyerName || "").trim(),
            aliasName: String(b.alias_name || b.aliasName || "").trim(),
          }))
          .filter((b) => b.name)
          .sort((a, b) => a.name.localeCompare(b.name));
        setBuyers(mapped);
      })
      .catch(() => setBuyers([]));
  }, []);

  useEffect(() => {
    if (!editId) return;
    setLoadingRecord(true);
    axiosInstance
      .get(`/catalogue/sampling-requests/${encodeURIComponent(editId)}`)
      .then((res) => {
        const d = res.data?.data;
        if (!d) return;
        const imgs: string[] = Array.isArray(d.images) ? d.images : [];
        setSampleNo(String(d.sampleNo || ""));
        setRows([
          createEmptyRow({
            imageUrl: imgs[0] || "",
            extraImages: imgs.slice(1),
            buyerId: String(d.buyerId || ""),
            buyerName: String(d.buyerName || ""),
            aliasName: String(d.aliasName || ""),
            sampleName: String(d.sampleName || ""),
            sampleSize: String(d.sampleSize || ""),
            material: String(d.material || ""),
            quantity: d.quantity !== undefined && d.quantity !== null ? String(d.quantity) : "",
            completionDate: String(d.completionDate || ""),
            woodFinish: String(d.woodFinish || ""),
            metalFinish: String(d.metalFinish || ""),
            notes: String(d.notes || ""),
            status: d.status || "Not Started",
          }),
        ]);
      })
      .catch(() => alert("Failed to load sample record."))
      .finally(() => setLoadingRecord(false));
  }, [editId]);

  const updateRow = (rowKey: string, patch: Partial<SampleDraftRow>) => {
    setRows((prev) => prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)));
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowKey !== rowKey) : [createEmptyRow()]));
  };

  const handleBulkImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadingImages(true);
    try {
      const uploaded: Array<{ url: string; fileName: string }> = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await axiosInstance.post("/upload", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        const url = res.data?.data?.fileUrl;
        if (url) uploaded.push({ url: String(url), fileName: file.name });
      }

      if (uploaded.length === 0) return;

      if (isEditMode) {
        // In Edit mode, attach uploaded images to the single sample being edited
        setRows((prev) => {
          const first = prev[0] || createEmptyRow();
          const allImgs = [
            ...(first.imageUrl ? [first.imageUrl] : []),
            ...first.extraImages,
            ...uploaded.map((u) => u.url),
          ];
          return [
            {
              ...first,
              imageUrl: allImgs[0] || "",
              extraImages: allImgs.slice(1),
            },
          ];
        });
      } else {
        // Create 1 sample row per uploaded image in the list below!
        const defBuyer = buyers.find((b) => b.name === defaultBuyerName);
        const newRows = uploaded.map((u) =>
          createEmptyRow({
            imageUrl: u.url,
            buyerId: defBuyer ? defBuyer.id : "",
            buyerName: defaultBuyerName || "",
            aliasName: defBuyer ? defBuyer.aliasName : "",
            sampleName: cleanFileNameToSampleName(u.fileName),
            completionDate: defaultCompletionDate || "",
          })
        );

        setRows((prev) => {
          // If there's only 1 untouched empty row, replace it with the newly uploaded rows
          const isSingleEmpty =
            prev.length === 1 &&
            !prev[0].imageUrl &&
            !prev[0].sampleName.trim() &&
            !prev[0].buyerName.trim() &&
            !prev[0].sampleSize.trim() &&
            !prev[0].notes.trim();
          return isSingleEmpty ? newRows : [...prev, ...newRows];
        });
      }

      showToast(
        isEditMode
          ? `Added ${uploaded.length} image${uploaded.length > 1 ? "s" : ""}`
          : `Created ${uploaded.length} sample row${uploaded.length > 1 ? "s" : ""} from uploaded images`
      );
    } catch {
      alert("Failed to upload one or more images.");
    } finally {
      setUploadingImages(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const applyBuyerToAll = (buyerVal: string) => {
    setDefaultBuyerName(buyerVal);
    if (!buyerVal) return;
    const found = buyers.find((b) => b.name === buyerVal);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        buyerName: buyerVal,
        buyerId: found ? found.id : "",
        aliasName: found ? found.aliasName : "",
      }))
    );
  };

  const applyDateToAll = (dateVal: string) => {
    setDefaultCompletionDate(dateVal);
    if (!dateVal) return;
    setRows((prev) => prev.map((r) => ({ ...r, completionDate: dateVal })));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.buyerName.trim()) {
        alert(`Row #${i + 1}: Please select Buyer Name.`);
        return;
      }
      if (!r.sampleName.trim()) {
        alert(`Row #${i + 1}: Please enter Sample Name.`);
        return;
      }
      if (!r.quantity || Number(r.quantity) <= 0) {
        alert(`Row #${i + 1}: Please enter a valid Quantity.`);
        return;
      }
      if (!r.completionDate) {
        alert(`Row #${i + 1}: Please select Sample Completion Date.`);
        return;
      }
    }

    setSaving(true);
    try {
      if (isEditMode && editId) {
        const r = rows[0];
        const allImgs = [
          ...(r.imageUrl ? [r.imageUrl] : []),
          ...r.extraImages,
        ].filter(Boolean);
        await axiosInstance.put(`/catalogue/sampling-requests/${encodeURIComponent(editId)}`, {
          buyerId: r.buyerId || null,
          buyerName: r.buyerName.trim(),
          aliasName: r.aliasName.trim(),
          sampleName: r.sampleName.trim(),
          sampleSize: r.sampleSize.trim(),
          material: r.material.trim(),
          quantity: Number(r.quantity) || 1,
          completionDate: r.completionDate,
          woodFinish: r.woodFinish.trim(),
          metalFinish: r.metalFinish.trim(),
          notes: r.notes.trim(),
          images: allImgs,
          status: r.status,
        });
        showToast("Sample updated successfully!");
      } else {
        for (const r of rows) {
          const allImgs = [
            ...(r.imageUrl ? [r.imageUrl] : []),
            ...r.extraImages,
          ].filter(Boolean);
          await axiosInstance.post("/catalogue/sampling-requests", {
            buyerId: r.buyerId || null,
            buyerName: r.buyerName.trim(),
            aliasName: r.aliasName.trim(),
            sampleName: r.sampleName.trim(),
            sampleSize: r.sampleSize.trim(),
            material: r.material.trim(),
            quantity: Number(r.quantity) || 1,
            completionDate: r.completionDate,
            woodFinish: r.woodFinish.trim(),
            metalFinish: r.metalFinish.trim(),
            notes: r.notes.trim(),
            images: allImgs,
            status: "Not Started",
          });
        }
        showToast(`Saved ${rows.length} sampling request${rows.length > 1 ? "s" : ""}!`);
      }
      setTimeout(() => navigate("/admin/production/list-samples"), 450);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save sampling request.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 64px",
        maxWidth: 1360,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      <style>{`
        input.no-spin::-webkit-outer-spin-button,
        input.no-spin::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input.no-spin[type=number] {
          -moz-appearance: textfield;
        }
      `}</style>

      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 1200,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "11px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.2)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 22,
        }}
      >
        <div>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 4 }}>
            Production <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            Sampling Management <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 600 }}>
              {isEditMode ? `Edit Sample ${sampleNo}` : "Sampling Request"}
            </span>
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>
            {isEditMode ? `Edit Sampling Request${sampleNo ? ` (${sampleNo})` : ""}` : "Sampling Request"}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => navigate("/admin/production/list-samples")}
          style={{
            height: 38,
            padding: "0 16px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            background: "#FFFFFF",
            color: "#334155",
            fontSize: 13.5,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          List of Samples →
        </button>
      </div>

      {loadingRecord ? (
        <div style={{ padding: 48, textAlign: "center", color: "#64748B" }}>
          Loading sample details...
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Top Bulk Image Upload Card */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 14,
              padding: "20px 24px",
              boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: "none" }}
              onChange={handleBulkImageUpload}
            />
            <div
              onClick={() => !uploadingImages && fileInputRef.current?.click()}
              style={{
                border: "2px dashed #99F6E4",
                background: "#F0FDFA",
                borderRadius: 12,
                padding: "24px 16px",
                textAlign: "center",
                cursor: uploadingImages ? "wait" : "pointer",
              }}
            >
              <div style={{ fontSize: 15.5, fontWeight: 700, color: "#0F766E" }}>
                {uploadingImages
                  ? "Uploading selected images..."
                  : isEditMode
                    ? "📷 Click to Add More Image(s)"
                    : "📷 Upload Image / Bulk Images in One Go"}
              </div>
              {!isEditMode && (
                <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 4 }}>
                  Select multiple images at once — each image automatically creates its own sample row below
                </div>
              )}
            </div>

            {/* Quick Apply-to-All Bar when multiple rows exist */}
            {!isEditMode && rows.length > 1 && (
              <div
                style={{
                  marginTop: 16,
                  paddingTop: 16,
                  borderTop: "1px solid #F1F5F9",
                  display: "flex",
                  alignItems: "flex-end",
                  gap: 14,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0F766E", alignSelf: "center" }}>
                  Apply to All ({rows.length} rows):
                </div>
                <div style={{ minWidth: 220 }}>
                  <label style={miniLabelStyle}>Buyer Name (All)</label>
                  <select
                    value={defaultBuyerName}
                    onChange={(e) => applyBuyerToAll(e.target.value)}
                    style={{ ...inputStyle, height: 36, background: "#FFFFFF" }}
                  >
                    <option value="">-- Apply Buyer to All --</option>
                    {buyers.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ minWidth: 190 }}>
                  <label style={miniLabelStyle}>Completion Date (All)</label>
                  <input
                    type="date"
                    value={defaultCompletionDate}
                    onChange={(e) => applyDateToAll(e.target.value)}
                    style={{ ...inputStyle, height: 36 }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* List Form Rows (One Row / Tab per Uploaded Image) */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 800, color: "#0F172A" }}>
                Sample Items ({rows.length})
              </div>
              {!isEditMode && (
                <button
                  type="button"
                  onClick={() => {
                    const defBuyer = buyers.find((b) => b.name === defaultBuyerName);
                    setRows((prev) => [
                      ...prev,
                      createEmptyRow({
                        buyerId: defBuyer ? defBuyer.id : "",
                        buyerName: defaultBuyerName,
                        aliasName: defBuyer ? defBuyer.aliasName : "",
                        completionDate: defaultCompletionDate,
                      }),
                    ]);
                  }}
                  style={{
                    height: 36,
                    padding: "0 14px",
                    borderRadius: 8,
                    border: "1px solid #99F6E4",
                    background: "#F0FDFA",
                    color: "#0F766E",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  + Add Row
                </button>
              )}
            </div>

            {rows.map((row, idx) => (
              <div
                key={row.rowKey}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E2E8F0",
                  borderRadius: 14,
                  padding: "18px 20px",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.03)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 14,
                    paddingBottom: 10,
                    borderBottom: "1px solid #F1F5F9",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: "#0F766E",
                        color: "#FFFFFF",
                        fontSize: 12.5,
                        fontWeight: 800,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span style={{ fontSize: 14.5, fontWeight: 700, color: "#0F172A" }}>
                      Sample #{idx + 1}
                      {row.sampleName ? ` — ${row.sampleName}` : ""}
                    </span>
                  </div>

                  {!isEditMode && rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(row.rowKey)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 6,
                        border: "1px solid #FECACA",
                        background: "#FEF2F2",
                        color: "#DC2626",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "110px 1fr",
                    gap: 18,
                    alignItems: "start",
                  }}
                >
                  {/* Row Thumbnail */}
                  <div
                    style={{
                      width: 110,
                      height: 110,
                      borderRadius: 10,
                      border: "1px solid #E2E8F0",
                      background: "#F8FAFC",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      position: "relative",
                      padding: 4,
                    }}
                  >
                    {row.imageUrl ? (
                      <>
                        <img
                          src={row.imageUrl}
                          alt={`Sample ${idx + 1}`}
                          style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                        />
                        <button
                          type="button"
                          onClick={() => updateRow(row.rowKey, { imageUrl: row.extraImages[0] || "", extraImages: row.extraImages.slice(1) })}
                          title="Remove image"
                          style={{
                            position: "absolute",
                            top: 4,
                            right: 4,
                            width: 20,
                            height: 20,
                            borderRadius: "50%",
                            border: "none",
                            background: "rgba(220, 38, 38, 0.9)",
                            color: "#FFFFFF",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                            lineHeight: 1,
                          }}
                        >
                          ×
                        </button>
                      </>
                    ) : (
                      <span style={{ fontSize: 11.5, color: "#94A3B8", textAlign: "center" }}>
                        No Image
                      </span>
                    )}
                  </div>

                  {/* Row Fields Grid */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                        gap: 12,
                      }}
                    >
                      <div>
                        <label style={labelStyle}>Buyer Name *</label>
                        <select
                          required
                          value={row.buyerName}
                          onChange={(e) => {
                            const val = e.target.value;
                            const found = buyers.find((b) => b.name === val);
                            updateRow(row.rowKey, {
                              buyerName: val,
                              buyerId: found ? found.id : "",
                              aliasName: found ? found.aliasName : "",
                            });
                          }}
                          style={{ ...inputStyle, background: "#FFFFFF" }}
                        >
                          <option value="">-- Select Buyer --</option>
                          {buyers.map((b) => (
                            <option key={b.id} value={b.name}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={labelStyle}>Alias Name</label>
                        <input
                          type="text"
                          placeholder="Auto-filled from Buyer"
                          value={row.aliasName}
                          onChange={(e) => updateRow(row.rowKey, { aliasName: e.target.value })}
                          style={{ ...inputStyle, background: "#F8FAFC" }}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Sample Name *</label>
                        <input
                          type="text"
                          required
                          placeholder="Enter sample name"
                          value={row.sampleName}
                          onChange={(e) => updateRow(row.rowKey, { sampleName: e.target.value })}
                          style={inputStyle}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Sample Size</label>
                        <input
                          type="text"
                          placeholder="Enter sample size"
                          value={row.sampleSize}
                          onChange={(e) => updateRow(row.rowKey, { sampleSize: e.target.value })}
                          style={inputStyle}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Material</label>
                        <input
                          type="text"
                          placeholder="Enter material"
                          value={row.material}
                          onChange={(e) => updateRow(row.rowKey, { material: e.target.value })}
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    {/* Finish Section: Wood Finish & Metal Finish (Before Quantity) */}
                    <div
                      style={{
                        background: "#F8FAFC",
                        border: "1px solid #E2E8F0",
                        borderRadius: 10,
                        padding: "12px 14px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          color: "#0F766E",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          marginBottom: 10,
                        }}
                      >
                        Finish
                      </div>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                          gap: 12,
                        }}
                      >
                        <div>
                          <label style={labelStyle}>Wood Finish</label>
                          <input
                            type="text"
                            placeholder="Enter wood finish..."
                            value={row.woodFinish}
                            onChange={(e) => updateRow(row.rowKey, { woodFinish: e.target.value })}
                            style={{ ...inputStyle, background: "#FFFFFF" }}
                          />
                        </div>
                        <div>
                          <label style={labelStyle}>Metal Finish</label>
                          <input
                            type="text"
                            placeholder="Enter metal finish..."
                            value={row.metalFinish}
                            onChange={(e) => updateRow(row.rowKey, { metalFinish: e.target.value })}
                            style={{ ...inputStyle, background: "#FFFFFF" }}
                          />
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                        gap: 12,
                      }}
                    >
                      <div>
                        <label style={labelStyle}>Quantity *</label>
                        <input
                          type="number"
                          required
                          min="1"
                          className="no-spin"
                          placeholder="Enter qty"
                          value={row.quantity}
                          onChange={(e) => updateRow(row.rowKey, { quantity: e.target.value })}
                          style={inputStyle}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Completion Date *</label>
                        <input
                          type="date"
                          required
                          value={row.completionDate}
                          onChange={(e) => updateRow(row.rowKey, { completionDate: e.target.value })}
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={labelStyle}>Notes</label>
                      <input
                        type="text"
                        placeholder="Enter notes"
                        value={row.notes}
                        onChange={(e) => updateRow(row.rowKey, { notes: e.target.value })}
                        style={inputStyle}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Submit Footer */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            {isEditMode && (
              <button
                type="button"
                onClick={() => navigate("/admin/production/list-samples")}
                style={{
                  height: 42,
                  padding: "0 18px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#475569",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving || uploadingImages}
              style={{
                height: 42,
                padding: "0 26px",
                borderRadius: 8,
                border: "none",
                background: "#0F766E",
                color: "#FFFFFF",
                fontSize: 14,
                fontWeight: 700,
                cursor: saving || uploadingImages ? "not-allowed" : "pointer",
                opacity: saving || uploadingImages ? 0.75 : 1,
                boxShadow: "0 2px 8px rgba(15, 118, 110, 0.25)",
              }}
            >
              {saving
                ? "Saving..."
                : isEditMode
                  ? "Update Sample"
                  : `Submit Sampling Request${rows.length > 1 ? `s (${rows.length})` : ""}`}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#475569",
  marginBottom: 5,
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const miniLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11,
  fontWeight: 700,
  color: "#64748B",
  marginBottom: 4,
  textTransform: "uppercase",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 38,
  padding: "0 11px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 13.5,
  color: "#0F172A",
  boxSizing: "border-box",
  outline: "none",
};
