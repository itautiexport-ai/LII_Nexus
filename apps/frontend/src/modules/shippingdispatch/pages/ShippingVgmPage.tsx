import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import DownloadMenuButton from "../components/DownloadMenuButton";

interface VgmForm {
  bookingNo: string;
  shipperName: string;
  shipperRegNo: string;
  authorizedOfficial: string;
  contact24x7: string;
  containerNo: string;
  containerSize: string;
  maxPermissibleWeight: string;
  weighbridgeDetails: string;
  weighingMethod: string;
  verifiedGrossMass: string;
  unitOfMeasure: string;
  weighingDateTime: string;
  weighingSlipNo: string;
  containerType: string;
  hazardousDetails: string;
  vehicleNo: string;
  signName: string;
  signDate: string;
}

interface SavedVgmSummary {
  id: string;
  bookingNo?: string | null;
  containerNo?: string | null;
  weighingSlipNo?: string | null;
  vehicleNo?: string | null;
  vgmDate?: string | null;
  updatedAt?: string;
}

interface ActiveSignatory {
  signatoryName: string;
  designation: string;
  companyLabel: string;
  fileUrl: string;
}

const COMPANY_HEADER_LINES = [
  "PA-012-003, PA-012-004, Mahindra World City - SEZ,",
  "Handicraft Zone, Ajmer Road Jaipur (Raj.) 302037",
  "Mobile No.:- 9351700999 , 9982513333",
  "Mail us at: - export@laxmiexport.com",
  "www.laxmiidealinteriors.com",
];

const CORRESPONDENCE_FOOTER = "Correspondence address: D-194-B, Jagdish Marg, Bani Park, Jaipur-302016(Raj.)";

const DEFAULT_VGM: VgmForm = {
  bookingNo: "",
  shipperName: "LAXMI IDEAL INTERIORS",
  shipperRegNo: "1311009884",
  authorizedOfficial: "RAKESH SHARMA",
  contact24x7: "+91 9982598888",
  containerNo: "",
  containerSize: "40 FT",
  maxPermissibleWeight: "32500 KGS",
  weighbridgeDetails:
    "LAXMI IDEAL INTERIORS\nPA-12-003 & 004, MWC, KALWARA, JAIPUR (RAJ.)\nReg. No.: 175846 LMA-10012023-BECC0",
  weighingMethod: "METHOD-2",
  verifiedGrossMass: "",
  unitOfMeasure: "KGS",
  weighingDateTime: "",
  weighingSlipNo: "",
  containerType: "Normal",
  hazardousDetails: "N/A",
  vehicleNo: "",
  signName: "RAKESH SHARMA",
  signDate: "",
};

const VGM_ROWS: Array<{
  sr: string;
  label: string;
  field: keyof VgmForm;
  multiline?: boolean;
  placeholder?: string;
}> = [
  { sr: "1*", label: "BOOKING NO.", field: "bookingNo", placeholder: "e.g. EBKG19220729" },
  { sr: "2*", label: "Name of the Shipper", field: "shipperName" },
  { sr: "3*", label: "Shipper Registration / License No (IEC No / CIN No)", field: "shipperRegNo" },
  {
    sr: "4*",
    label: "Name & Designation of the Official of the Shipper authorized to Sign document",
    field: "authorizedOfficial",
  },
  { sr: "5*", label: "24 x 7 Contact details of Authorized official of Shipper", field: "contact24x7" },
  { sr: "6*", label: "Container No.", field: "containerNo", placeholder: "e.g. MEDU7101572" },
  { sr: "7*", label: "Container Size (TEU/FUE/Others)", field: "containerSize", placeholder: "e.g. 40 FT" },
  {
    sr: "8*",
    label: "Maximum permissible weight of container as per the CSC Plate",
    field: "maxPermissibleWeight",
    placeholder: "e.g. 32500 KGS",
  },
  {
    sr: "9*",
    label: "Weighbridge registration no & address of weighbridge",
    field: "weighbridgeDetails",
    multiline: true,
  },
  { sr: "10*", label: "Weighing Method (Method-1 /Method-2)", field: "weighingMethod" },
  {
    sr: "11*",
    label: "Verified Gross Mass of the Container",
    field: "verifiedGrossMass",
    placeholder: "e.g. 3840+9490 = 13330",
  },
  { sr: "12*", label: "Unit Of Measure (KG / MT / LBS)", field: "unitOfMeasure" },
  { sr: "13*", label: "Date & Time of Weighing", field: "weighingDateTime", placeholder: "e.g. 27.10.2026 17:27" },
  { sr: "14*", label: "Weighing Slip No.", field: "weighingSlipNo", placeholder: "e.g. 3033" },
  { sr: "15*", label: "Type (Normal / Reefer / Hazardous / Others)", field: "containerType" },
  { sr: "16*", label: "If Hazardous, UN No, IMDG Class", field: "hazardousDetails" },
  { sr: "17*", label: "VEHICLE NUMBER", field: "vehicleNo", placeholder: "e.g. RJ32GD7064" },
];

function escHtml(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");
}

function buildVgmWordHtml(f: VgmForm): string {
  const rowsHtml = VGM_ROWS.map(
    (r) => `
    <tr>
      <td style="text-align:center;font-weight:bold;width:9%;">${escHtml(r.sr)}</td>
      <td style="width:49%;">${escHtml(r.label)}</td>
      <td style="font-weight:bold;width:42%;">${escHtml(f[r.field])}</td>
    </tr>`
  ).join("");

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"/><title>VGM - ${escHtml(f.containerNo || f.bookingNo || "Draft")}</title>
<style>
  body { font-family: Arial, Calibri, sans-serif; font-size: 11px; color: #000; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #000; padding: 6px 8px; vertical-align: top; }
  th { background: #f1f5f9; text-align: left; }
</style>
</head>
<body>
  <div style="text-align:right;font-size:10px;line-height:1.45;margin-bottom:10px;">
    ${COMPANY_HEADER_LINES.map((l) => `<div>${escHtml(l)}</div>`).join("")}
  </div>
  <h2 style="text-align:center;font-size:14px;text-decoration:underline;margin:8px 0 12px;">
    INFORMATION ABOUT VERIFIED GROSS MASS OF CONTAINER
  </h2>
  <table>
    <thead>
      <tr>
        <th style="text-align:center;width:9%;">Sr.No</th>
        <th style="width:49%;">Details of Information</th>
        <th style="width:42%;">Particulars</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div style="margin-top:26px;text-align:right;font-size:11.5px;font-weight:bold;">
    <div>Name: ${escHtml(f.signName)}</div>
    <div style="margin-top:8px;">Date: - ${escHtml(f.signDate)}</div>
  </div>
  <div style="margin-top:24px;border-top:1px solid #666;padding-top:6px;text-align:center;font-size:10px;">
    ${escHtml(CORRESPONDENCE_FOOTER)}
  </div>
</body>
</html>`;
}

export default function ShippingVgmPage() {
  const navigate = useNavigate();

  const [form, setForm] = useState<VgmForm>({ ...DEFAULT_VGM });
  const [savedId, setSavedId] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [isReviewMode, setIsReviewMode] = useState<boolean>(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState<boolean>(false);
  const [savedList, setSavedList] = useState<SavedVgmSummary[]>([]);
  const [activeSignatory, setActiveSignatory] = useState<ActiveSignatory | null>(null);
  const [toast, setToast] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadSavedList = () => {
    axiosInstance
      .get("/catalogue/vgms")
      .then((res) => setSavedList(Array.isArray(res.data?.data) ? res.data.data : []))
      .catch(() => setSavedList([]));
  };

  useEffect(() => {
    loadSavedList();
    axiosInstance
      .get("/catalogue/authorized-signatories/active")
      .then((res) => {
        if (res.data?.data) setActiveSignatory(res.data.data);
      })
      .catch(() => {});
  }, []);

  const setField = (k: keyof VgmForm, v: string) => {
    setForm((prev) => ({ ...prev, [k]: v }));
    setDirty(true);
  };

  const handleNew = () => {
    if (dirty && !confirm("Discard unsaved changes and start a new VGM?")) return;
    setForm({ ...DEFAULT_VGM });
    setSavedId("");
    setDirty(false);
    setIsReviewMode(false);
  };

  const handleLoad = async (id: string) => {
    try {
      const res = await axiosInstance.get(`/catalogue/vgms/${encodeURIComponent(id)}`);
      const d = res.data?.data;
      if (!d) return;
      setForm({ ...DEFAULT_VGM, ...(d.payload || {}) });
      setSavedId(d.id);
      setDirty(false);
      setIsReviewMode(false);
      setShowSavedDrawer(false);
      showToast("VGM loaded");
    } catch {
      alert("Could not load VGM.");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this saved VGM?")) return;
    try {
      await axiosInstance.delete(`/catalogue/vgms/${encodeURIComponent(id)}`);
      if (savedId === id) setSavedId("");
      loadSavedList();
      showToast("VGM deleted");
    } catch {
      alert("Could not delete VGM.");
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (savedId) {
        await axiosInstance.put(`/catalogue/vgms/${encodeURIComponent(savedId)}`, { payload: form });
      } else {
        const res = await axiosInstance.post("/catalogue/vgms", { payload: form });
        const newId = res.data?.data?.id;
        if (newId) setSavedId(newId);
      }
      setDirty(false);
      loadSavedList();
      showToast("VGM saved successfully");
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Could not save VGM.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadWord = () => {
    const html = buildVgmWordHtml(form);
    const blob = new Blob(["\ufeff", html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = (form.containerNo || form.bookingNo || "Draft").replace(/[^a-zA-Z0-9_-]+/g, "_");
    a.download = `VGM_${base}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleDownloadExcel = () => {
    const rows = [
      ["INFORMATION ABOUT VERIFIED GROSS MASS OF CONTAINER", "", ""],
      ["Sr.No", "Details of Information", "Particulars"],
      ...VGM_ROWS.map((r) => [r.sr, r.label, form[r.field] || ""]),
      ["", "", ""],
      ["", "Name:", form.signName],
      ["", "Date:", form.signDate],
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 10 }, { wch: 52 }, { wch: 42 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "VGM");
    const base = (form.containerNo || form.bookingNo || "Draft").replace(/[^a-zA-Z0-9_-]+/g, "_");
    XLSX.writeFile(wb, `VGM_${base}.xlsx`);
  };

  const handleDownloadPdf = () => {
    setIsReviewMode(true);
    setTimeout(() => window.print(), 300);
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    height: 38,
    padding: "0 12px",
    border: "1px solid #CBD5E1",
    borderRadius: 8,
    fontSize: 13.5,
    color: "#0F172A",
    background: "#FFFFFF",
    outline: "none",
  };

  const textareaStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    padding: "8px 12px",
    border: "1px solid #CBD5E1",
    borderRadius: 8,
    fontSize: 13.5,
    color: "#0F172A",
    background: "#FFFFFF",
    fontFamily: "inherit",
    lineHeight: 1.45,
    resize: "vertical",
    outline: "none",
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 64px",
        maxWidth: 1260,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 1000,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "11px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.18)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {!isReviewMode && (
        <>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 8 }}>
            Shipping &amp; Dispatch <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <Link to="/admin/shipping-dispatch/documentation" style={{ color: "#64748B", textDecoration: "none" }}>
              Documentation
            </Link>
            <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 500 }}>VGM</span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
              marginBottom: 20,
            }}
          >
            <div>
              <h1 style={{ fontSize: 25, fontWeight: 800, margin: "0 0 4px", letterSpacing: "-0.02em" }}>
                VGM — Verified Gross Mass
              </h1>
              <div style={{ fontSize: 13.5, color: "#64748B" }}>
                {savedId
                  ? `Editing saved VGM${form.containerNo ? ` • Container ${form.containerNo}` : ""}`
                  : "Information about Verified Gross Mass of Container"}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setShowSavedDrawer((v) => !v)}
                style={{
                  height: 38,
                  padding: "0 14px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: showSavedDrawer ? "#F1F5F9" : "#FFFFFF",
                  color: "#334155",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Saved VGMs ({savedList.length})
              </button>
              <button
                type="button"
                onClick={handleNew}
                style={{
                  height: 38,
                  padding: "0 14px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#334155",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                + New
              </button>
              <button
                type="button"
                onClick={() => navigate("/admin/shipping-dispatch/documentation")}
                style={{
                  height: 38,
                  padding: "0 14px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#334155",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Back
              </button>
              <DownloadMenuButton
                onDownloadExcel={handleDownloadExcel}
                onDownloadPdf={handleDownloadPdf}
                onDownloadWord={handleDownloadWord}
              />
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  height: 38,
                  padding: "0 20px",
                  borderRadius: 8,
                  border: "none",
                  background: "#7C3AED",
                  color: "#FFFFFF",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: saving ? "wait" : "pointer",
                }}
              >
                {saving ? "Saving..." : dirty || !savedId ? "Save" : "Saved ✓"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsReviewMode(true);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                style={{
                  height: 38,
                  padding: "0 18px",
                  borderRadius: 8,
                  border: "1px solid #DDD6FE",
                  background: "#F5F3FF",
                  color: "#7C3AED",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Review
              </button>
            </div>
          </div>
        </>
      )}

      {/* Saved VGMs Drawer */}
      {showSavedDrawer && (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            marginBottom: 20,
            overflow: "hidden",
            boxShadow: "0 2px 8px rgba(15,23,42,0.06)",
          }}
        >
          <div
            style={{
              padding: "12px 18px",
              background: "#F8FAFC",
              borderBottom: "1px solid #E2E8F0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <strong style={{ fontSize: 14 }}>Saved VGMs ({savedList.length})</strong>
            <button
              type="button"
              onClick={() => setShowSavedDrawer(false)}
              style={{ border: "none", background: "transparent", color: "#64748B", fontSize: 16, cursor: "pointer" }}
            >
              ×
            </button>
          </div>
          {savedList.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "#64748B", fontSize: 13.5 }}>
              No saved VGMs yet.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#F8FAFC" }}>
                    {["Booking No.", "Container No.", "Weighing Slip No.", "Vehicle No.", "Date", "Actions"].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: "10px 14px",
                          textAlign: h === "Actions" ? "right" : "left",
                          fontSize: 12,
                          fontWeight: 700,
                          color: "#475569",
                          borderBottom: "1px solid #E2E8F0",
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {savedList.map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 600 }}>{item.bookingNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{item.containerNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{item.weighingSlipNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{item.vehicleNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{item.vgmDate || "—"}</td>
                      <td style={{ padding: "10px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => handleLoad(item.id)}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "1px solid #DDD6FE",
                            background: "#F5F3FF",
                            color: "#7C3AED",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                            marginRight: 6,
                          }}
                        >
                          Open / Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #FECACA",
                            background: "#FEF2F2",
                            color: "#DC2626",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {isReviewMode ? (
        <div>
          <style>{`
            @page { size: A4 portrait; margin: 10mm; }
            @media print {
              body * { visibility: hidden !important; }
              .vgm-print-root, .vgm-print-root * { visibility: visible !important; }
              .vgm-print-root {
                position: fixed !important; left: 0 !important; top: 0 !important;
                width: 100% !important; background: #FFFFFF !important; padding: 0 !important;
              }
              .vgm-no-print { display: none !important; }
              .vgm-print-page {
                width: 100% !important; min-height: auto !important;
                box-shadow: none !important; border: none !important; padding: 0 !important;
              }
            }
          `}</style>

          <div
            className="vgm-no-print"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 12,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => setIsReviewMode(false)}
              style={{
                height: 36,
                padding: "0 14px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#334155",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              ← Back to Edit
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <DownloadMenuButton
                onDownloadExcel={handleDownloadExcel}
                onDownloadPdf={() => window.print()}
                onDownloadWord={handleDownloadWord}
              />
              <button
                type="button"
                onClick={() => window.print()}
                style={{
                  height: 38,
                  padding: "0 18px",
                  borderRadius: 8,
                  border: "none",
                  background: "#7C3AED",
                  color: "#FFFFFF",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Print / Save PDF
              </button>
            </div>
          </div>

          <div
            className="vgm-print-root"
            style={{
              background: "#E2E8F0",
              borderRadius: 12,
              padding: "24px 20px",
              overflowX: "auto",
              display: "flex",
              justifyContent: "center",
            }}
          >
            <div
              className="vgm-print-page"
              style={{
                width: "210mm",
                minHeight: "297mm",
                boxSizing: "border-box",
                background: "#FFFFFF",
                padding: "12mm 14mm",
                boxShadow: "0 10px 30px rgba(15,23,42,0.16)",
                border: "1px solid #CBD5E1",
                display: "flex",
                flexDirection: "column",
                fontFamily: "Arial, Calibri, sans-serif",
                color: "#0F172A",
              }}
            >
              {/* Letterhead */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingBottom: 10,
                  borderBottom: "2px solid #0F172A",
                  marginBottom: 14,
                  gap: 16,
                }}
              >
                <img
                  src={getAssetUrl("/uploads/stuffing_sheet_logo.jpeg")}
                  alt="Laxmi Ideal Interiors"
                  style={{ height: 52, maxWidth: 180, objectFit: "contain" }}
                />
                <div style={{ textAlign: "right", fontSize: 10, lineHeight: 1.45, color: "#1E293B" }}>
                  {COMPANY_HEADER_LINES.map((line, i) => (
                    <div key={i} style={{ fontWeight: i === 0 ? 700 : 500 }}>
                      {line}
                    </div>
                  ))}
                </div>
              </div>

              {/* Exact Title */}
              <div
                style={{
                  textAlign: "center",
                  fontSize: 14,
                  fontWeight: 800,
                  textDecoration: "underline",
                  marginBottom: 14,
                  letterSpacing: "0.02em",
                }}
              >
                INFORMATION ABOUT VERIFIED GROSS MASS OF CONTAINER
              </div>

              {/* Exact 17-Row Table */}
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
                <thead>
                  <tr style={{ background: "#F1F5F9" }}>
                    <th style={{ border: "1px solid #0F172A", padding: "7px 8px", textAlign: "center", width: "9%" }}>
                      Sr.No
                    </th>
                    <th style={{ border: "1px solid #0F172A", padding: "7px 8px", textAlign: "left", width: "49%" }}>
                      Details of Information
                    </th>
                    <th style={{ border: "1px solid #0F172A", padding: "7px 8px", textAlign: "left", width: "42%" }}>
                      Particulars
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {VGM_ROWS.map((row) => (
                    <tr key={row.sr}>
                      <td style={{ border: "1px solid #0F172A", padding: "6px 8px", textAlign: "center", fontWeight: 700 }}>
                        {row.sr}
                      </td>
                      <td style={{ border: "1px solid #0F172A", padding: "6px 8px" }}>{row.label}</td>
                      <td
                        style={{
                          border: "1px solid #0F172A",
                          padding: "6px 8px",
                          fontWeight: 700,
                          whiteSpace: row.multiline ? "pre-wrap" : "normal",
                        }}
                      >
                        {form[row.field] || ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Signatory Section at Bottom Right */}
              <div
                style={{
                  marginTop: 26,
                  display: "flex",
                  justifyContent: "flex-end",
                }}
              >
                <div style={{ textAlign: "center", minWidth: 210, fontSize: 11.5 }}>
                  {activeSignatory?.fileUrl && (
                    <img
                      src={getAssetUrl(activeSignatory.fileUrl)}
                      alt="Authorized Signatory"
                      style={{ maxHeight: 62, maxWidth: 190, objectFit: "contain", display: "block", margin: "0 auto 6px" }}
                    />
                  )}
                  <div style={{ fontWeight: 700 }}>Name: {form.signName}</div>
                  <div style={{ fontWeight: 700, marginTop: 6 }}>Date: - {form.signDate}</div>
                </div>
              </div>

              {/* Correspondence Footer */}
              <div
                style={{
                  marginTop: "auto",
                  paddingTop: 14,
                  borderTop: "1px solid #94A3B8",
                  textAlign: "center",
                  fontSize: 10,
                  color: "#475569",
                }}
              >
                {CORRESPONDENCE_FOOTER}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Authentic Company Letterhead */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 12,
              padding: "18px 24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 20,
              flexWrap: "wrap",
              boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
            }}
          >
            <img
              src={getAssetUrl("/uploads/stuffing_sheet_logo.jpeg")}
              alt="Laxmi Ideal Interiors"
              style={{ height: 56, maxWidth: 200, objectFit: "contain" }}
            />
            <div style={{ textAlign: "right", fontSize: 12.5, lineHeight: 1.55, color: "#334155" }}>
              {COMPANY_HEADER_LINES.map((line, idx) => (
                <div key={idx} style={{ fontWeight: idx === 0 ? 700 : 500 }}>
                  {line}
                </div>
              ))}
            </div>
          </div>

          {/* Exact 17-Row VGM Form Card */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
            }}
          >
            <div
              style={{
                padding: "13px 20px",
                background: "#F8FAFC",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#0F172A" }}>
                INFORMATION ABOUT VERIFIED GROSS MASS OF CONTAINER
              </h3>
              <span style={{ fontSize: 12, color: "#64748B", fontWeight: 500 }}>17 particulars</span>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                <thead>
                  <tr style={{ background: "#F1F5F9" }}>
                    <th
                      style={{
                        width: 72,
                        padding: "10px 12px",
                        textAlign: "center",
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#475569",
                        borderBottom: "1px solid #CBD5E1",
                        borderRight: "1px solid #E2E8F0",
                      }}
                    >
                      Sr.No
                    </th>
                    <th
                      style={{
                        width: "46%",
                        padding: "10px 14px",
                        textAlign: "left",
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#475569",
                        borderBottom: "1px solid #CBD5E1",
                        borderRight: "1px solid #E2E8F0",
                      }}
                    >
                      Details of Information
                    </th>
                    <th
                      style={{
                        padding: "10px 14px",
                        textAlign: "left",
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#475569",
                        borderBottom: "1px solid #CBD5E1",
                      }}
                    >
                      Particulars
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {VGM_ROWS.map((row) => (
                    <tr key={row.sr} style={{ borderBottom: "1px solid #E2E8F0" }}>
                      <td
                        style={{
                          padding: "10px 12px",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#475569",
                          background: "#FAFAFA",
                          borderRight: "1px solid #E2E8F0",
                          verticalAlign: "middle",
                        }}
                      >
                        {row.sr}
                      </td>
                      <td
                        style={{
                          padding: "10px 14px",
                          fontWeight: 600,
                          color: "#1E293B",
                          borderRight: "1px solid #E2E8F0",
                          verticalAlign: "middle",
                        }}
                      >
                        {row.label}
                      </td>
                      <td style={{ padding: "8px 14px", verticalAlign: "middle" }}>
                        {row.multiline ? (
                          <textarea
                            rows={3}
                            value={form[row.field]}
                            onChange={(e) => setField(row.field, e.target.value)}
                            placeholder={row.placeholder}
                            style={textareaStyle}
                          />
                        ) : (
                          <input
                            type="text"
                            value={form[row.field]}
                            onChange={(e) => setField(row.field, e.target.value)}
                            placeholder={row.placeholder || `Enter ${row.label}`}
                            style={inputStyle}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Signatory & Date Card at End */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 12,
              padding: "18px 22px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 20,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, flex: 1 }}>
              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Signatory Name
                </label>
                <input value={form.signName} onChange={(e) => setField("signName", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Date
                </label>
                <input
                  value={form.signDate}
                  onChange={(e) => setField("signDate", e.target.value)}
                  placeholder="dd.mm.yyyy"
                  style={inputStyle}
                />
              </div>
            </div>

            {activeSignatory?.fileUrl && (
              <div style={{ textAlign: "center", minWidth: 190 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  {activeSignatory.companyLabel}
                </div>
                <img
                  src={getAssetUrl(activeSignatory.fileUrl)}
                  alt="Authorized Signatory"
                  style={{ maxHeight: 66, maxWidth: 195, objectFit: "contain", display: "block", margin: "0 auto" }}
                />
                <div style={{ fontSize: 11.5, fontWeight: 600, color: "#475569", marginTop: 4 }}>
                  {activeSignatory.designation}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Save & Review Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 10,
              paddingTop: 12,
              borderTop: "1px solid #E2E8F0",
            }}
          >
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              style={{
                height: 40,
                padding: "0 24px",
                borderRadius: 8,
                border: "none",
                background: "#7C3AED",
                color: "#FFFFFF",
                fontSize: 14,
                fontWeight: 700,
                cursor: saving ? "wait" : "pointer",
              }}
            >
              {saving ? "Saving..." : dirty || !savedId ? "Save" : "Saved ✓"}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsReviewMode(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              style={{
                height: 40,
                padding: "0 24px",
                borderRadius: 8,
                border: "1px solid #DDD6FE",
                background: "#F5F3FF",
                color: "#7C3AED",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Review
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
