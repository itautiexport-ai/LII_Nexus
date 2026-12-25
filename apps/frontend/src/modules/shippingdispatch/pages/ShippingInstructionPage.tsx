import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import DownloadMenuButton from "../components/DownloadMenuButton";

interface ShippingInstructionForm {
  // Shipper block
  shipperName: string;
  shipperAddress: string;
  shipperGstn: string;
  shipperIec: string;
  shipperCgst: string;
  // Booking / Draft header
  bookingNo: string;
  // Parties
  consignee: string;
  notifyParty1: string;
  notifyParty2: string;
  // Vessel & Routing
  vesselVoyageNo: string;
  placeOfReceipt: string;
  placeOfDelivery: string;
  portOfLoading: string;
  portOfDischarge: string;
  // Marks & Numbers
  cartonNos: string;
  caseNo: string;
  containerNo: string;
  containerType: string;
  lineSealNo: string;
  customSealNo: string;
  // Description of Goods
  goodsDescription: string;
  totalPcsQty: string;
  invoiceNo: string;
  invoiceDate: string;
  sBillNo: string;
  sBillDate: string;
  poNo: string;
  hsCode: string;
  iecNo: string;
  freightNote: string;
  // Weight & Measurement
  grossWeight: string;
  netWeight: string;
  cbm: string;
  // Summary & Footer
  totalCartons: string;
  movement: string;
  freight: string;
  numberOfOriginals: string;
  remarks: string;
}

interface SavedSiSummary {
  id: string;
  bookingNo?: string | null;
  invoiceNo?: string | null;
  poNo?: string | null;
  consignee?: string | null;
  containerNo?: string | null;
  updatedAt?: string;
}

interface ActiveSignatory {
  signatoryName: string;
  designation: string;
  companyLabel: string;
  fileUrl: string;
}

const DEFAULT_SI: ShippingInstructionForm = {
  shipperName: "LAXMI IDEAL INTERIORS",
  shipperAddress:
    "PA-012-003, PA-012-004, MAHINDRA WORLD CITY, SEZ, V&PO KALWARA, TEHSIL SANGANER, AJMER ROAD, JAIPUR - 302037(INDIA)",
  shipperGstn: "08AADFL5515C1ZO",
  shipperIec: "1311009884",
  shipperCgst: "G, COMMISSIONERATE, JAIPUR",
  bookingNo: "",
  consignee: "",
  notifyParty1: "SAME AS CONSIGNEE",
  notifyParty2: "",
  vesselVoyageNo: "",
  placeOfReceipt: "JAIPUR",
  placeOfDelivery: "",
  portOfLoading: "",
  portOfDischarge: "",
  cartonNos: "",
  caseNo: "",
  containerNo: "",
  containerType: "(40) HC",
  lineSealNo: "",
  customSealNo: "",
  goodsDescription: "Wooden Furniture Items",
  totalPcsQty: "",
  invoiceNo: "",
  invoiceDate: "",
  sBillNo: "",
  sBillDate: "",
  poNo: "",
  hsCode: "94036000",
  iecNo: "1311009884",
  freightNote: "FREIGHT COLLECT",
  grossWeight: "",
  netWeight: "",
  cbm: "",
  totalCartons: "",
  movement: "FCL / FCL",
  freight: "COLLECT",
  numberOfOriginals: "",
  remarks: "",
};

function escHtml(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");
}

function buildWordDocHtml(f: ShippingInstructionForm): string {
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"/><title>Shipping Instruction - ${escHtml(f.bookingNo || f.invoiceNo || "Draft")}</title>
<style>
  body { font-family: Arial, Calibri, sans-serif; font-size: 11px; color: #000; }
  table { width: 100%; border-collapse: collapse; }
  td { border: 1px solid #000; padding: 6px 8px; vertical-align: top; }
  .lbl { font-weight: bold; }
  p { margin: 0 0 4px 0; }
</style>
</head>
<body>
<table>
  <tr>
    <td colspan="2" style="width:55%">
      <p class="lbl">Shipper</p>
      <p class="lbl">${escHtml(f.shipperName)}</p>
      <p class="lbl">${escHtml(f.shipperAddress)}</p>
      <p>&nbsp;</p>
      <p class="lbl">GSTN NO. ${escHtml(f.shipperGstn)}</p>
      <p class="lbl">IEC NO. : ${escHtml(f.shipperIec)}</p>
      <p class="lbl">CGST DIVISION: ${escHtml(f.shipperCgst)}</p>
    </td>
    <td colspan="2" rowspan="2" style="width:45%">
      <p class="lbl">BOOKING NO – ${escHtml(f.bookingNo)}</p>
      <p>&nbsp;</p><p>&nbsp;</p><p>&nbsp;</p>
      <p class="lbl" style="font-size:15px;">BILL OF LADING DRAFT</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" style="min-height:70px;">
      <p class="lbl">Consignee:</p>
      <p>${escHtml(f.consignee)}</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <p class="lbl">1ST Notify Party:</p>
      <p>${escHtml(f.notifyParty1)}</p>
    </td>
    <td colspan="2">
      <p class="lbl">2<sup>ND</sup> Notify Party:</p>
      <p>${escHtml(f.notifyParty2)}</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <p class="lbl">Vessel and Voyage No</p>
      <p>${escHtml(f.vesselVoyageNo)}</p>
    </td>
    <td colspan="2">
      <p class="lbl">Place of Receipt:</p>
      <p class="lbl">${escHtml(f.placeOfReceipt)}</p>
      <p>&nbsp;</p>
      <p class="lbl">Place of Delivery:- ${escHtml(f.placeOfDelivery)}</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <p class="lbl">Port of Loading:</p>
      <p>${escHtml(f.portOfLoading)}</p>
    </td>
    <td colspan="2">
      <p class="lbl">Port of Discharge:</p>
      <p>${escHtml(f.portOfDischarge)}</p>
    </td>
  </tr>
  <tr style="background:#f1f5f9;">
    <td style="width:24%"><p class="lbl">Marks &amp; Numbers</p></td>
    <td style="width:44%"><p class="lbl">Number and Kind of Packages<br/>Description of Goods</p></td>
    <td style="width:16%"><p class="lbl">Weight Kgs</p></td>
    <td style="width:16%"><p class="lbl">Measurement</p></td>
  </tr>
  <tr>
    <td>
      <p>&nbsp;</p>
      <p class="lbl">CARTON NOS. ${escHtml(f.cartonNos)}</p>
      <p>&nbsp;</p>
      <p class="lbl">CASE NO.- ${escHtml(f.caseNo)}</p>
      <p>&nbsp;</p>
      <p class="lbl">CONTAINER NO. ${escHtml(f.containerNo)}<br/>${escHtml(f.containerType)}</p>
      <p>&nbsp;</p>
      <p class="lbl">LINE/SEAL NO. ${escHtml(f.lineSealNo)}</p>
      <p>&nbsp;</p>
      <p class="lbl">CUSTOM SEAL NO. ${escHtml(f.customSealNo)}</p>
    </td>
    <td>
      <p>&nbsp;</p>
      <p class="lbl">${escHtml(f.goodsDescription)}</p>
      <p>&nbsp;</p>
      <p class="lbl">TOTAL pcs of Qty. – ${escHtml(f.totalPcsQty)}</p>
      <p>&nbsp;</p>
      <p class="lbl">INVOICE NO – ${escHtml(f.invoiceNo)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; DT.- ${escHtml(f.invoiceDate)}</p>
      <p>&nbsp;</p>
      <p class="lbl">S/BILL NO – ${escHtml(f.sBillNo)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; DT.- ${escHtml(f.sBillDate)}</p>
      <p>&nbsp;</p>
      <p class="lbl">PO NO.- ${escHtml(f.poNo)}</p>
      <p>&nbsp;</p>
      <p class="lbl">H.S. CODE- ${escHtml(f.hsCode)}</p>
      <p>&nbsp;</p>
      <p class="lbl">IEC NO. ${escHtml(f.iecNo)}</p>
      <p>&nbsp;</p>
      <p class="lbl">${escHtml(f.freightNote)}</p>
    </td>
    <td>
      <p>&nbsp;</p>
      <p class="lbl">GROSS WT.<br/>${escHtml(f.grossWeight)} KGS</p>
      <p>&nbsp;</p>
      <p class="lbl">NET WT.<br/>${escHtml(f.netWeight)} KGS</p>
    </td>
    <td>
      <p>&nbsp;</p>
      <p class="lbl">CBM – ${escHtml(f.cbm)}</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <p class="lbl">Total No. of Cartons/Packages</p>
      <p class="lbl">${escHtml(f.totalCartons)} CARTONS</p>
    </td>
    <td>
      <p class="lbl">Movement:</p>
      <p class="lbl">${escHtml(f.movement)}</p>
    </td>
    <td>
      <p class="lbl">Freight:</p>
      <p class="lbl">${escHtml(f.freight)}</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <p class="lbl">Number of Originals</p>
      <p>${escHtml(f.numberOfOriginals)}</p>
    </td>
    <td colspan="2">
      <p class="lbl">Remarks:</p>
      <p>${escHtml(f.remarks)}</p>
    </td>
  </tr>
</table>
</body>
</html>`;
}

export default function ShippingInstructionPage() {
  const navigate = useNavigate();

  const [form, setForm] = useState<ShippingInstructionForm>({ ...DEFAULT_SI });
  const [savedId, setSavedId] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [isReviewMode, setIsReviewMode] = useState<boolean>(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState<boolean>(false);
  const [savedList, setSavedList] = useState<SavedSiSummary[]>([]);
  const [activeSignatory, setActiveSignatory] = useState<ActiveSignatory | null>(null);
  const [toast, setToast] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadSavedList = () => {
    axiosInstance
      .get("/catalogue/shipping-instructions")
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

  const setField = (k: keyof ShippingInstructionForm, v: string) => {
    setForm((prev) => ({ ...prev, [k]: v }));
    setDirty(true);
  };

  const handleNew = () => {
    if (dirty && !confirm("Discard unsaved changes and start a new Shipping Instruction?")) return;
    setForm({ ...DEFAULT_SI });
    setSavedId("");
    setDirty(false);
    setIsReviewMode(false);
  };

  const handleLoad = async (id: string) => {
    try {
      const res = await axiosInstance.get(`/catalogue/shipping-instructions/${encodeURIComponent(id)}`);
      const d = res.data?.data;
      if (!d) return;
      setForm({ ...DEFAULT_SI, ...(d.payload || {}) });
      setSavedId(d.id);
      setDirty(false);
      setIsReviewMode(false);
      setShowSavedDrawer(false);
      showToast("Shipping Instruction loaded");
    } catch {
      alert("Could not load Shipping Instruction.");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this saved Shipping Instruction?")) return;
    try {
      await axiosInstance.delete(`/catalogue/shipping-instructions/${encodeURIComponent(id)}`);
      if (savedId === id) setSavedId("");
      loadSavedList();
      showToast("Shipping Instruction deleted");
    } catch {
      alert("Could not delete Shipping Instruction.");
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (savedId) {
        await axiosInstance.put(`/catalogue/shipping-instructions/${encodeURIComponent(savedId)}`, { payload: form });
      } else {
        const res = await axiosInstance.post("/catalogue/shipping-instructions", { payload: form });
        const newId = res.data?.data?.id;
        if (newId) setSavedId(newId);
      }
      setDirty(false);
      loadSavedList();
      showToast("Shipping Instruction saved successfully");
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Could not save Shipping Instruction.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadWord = () => {
    const html = buildWordDocHtml(form);
    const blob = new Blob(["\ufeff", html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = (form.bookingNo || form.invoiceNo || "Draft").replace(/[^a-zA-Z0-9_-]+/g, "_");
    a.download = `Shipping_Instruction_${base}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleDownloadExcel = () => {
    const rows = [
      ["BILL OF LADING DRAFT — SHIPPING INSTRUCTION", ""],
      ["BOOKING NO", form.bookingNo],
      ["Shipper", `${form.shipperName}\n${form.shipperAddress}\nGSTN NO. ${form.shipperGstn}\nIEC NO.: ${form.shipperIec}\nCGST DIVISION: ${form.shipperCgst}`],
      ["Consignee", form.consignee],
      ["1ST Notify Party", form.notifyParty1],
      ["2ND Notify Party", form.notifyParty2],
      ["Vessel and Voyage No", form.vesselVoyageNo],
      ["Place of Receipt", form.placeOfReceipt],
      ["Place of Delivery", form.placeOfDelivery],
      ["Port of Loading", form.portOfLoading],
      ["Port of Discharge", form.portOfDischarge],
      ["", ""],
      ["Marks & Numbers", "Number and Kind of Packages / Description of Goods", "Weight Kgs", "Measurement"],
      [
        `CARTON NOS. ${form.cartonNos}\nCASE NO.- ${form.caseNo}\nCONTAINER NO. ${form.containerNo} ${form.containerType}\nLINE/SEAL NO. ${form.lineSealNo}\nCUSTOM SEAL NO. ${form.customSealNo}`,
        `${form.goodsDescription}\nTOTAL pcs of Qty. – ${form.totalPcsQty}\nINVOICE NO – ${form.invoiceNo}  DT.- ${form.invoiceDate}\nS/BILL NO – ${form.sBillNo}  DT.- ${form.sBillDate}\nPO NO.- ${form.poNo}\nH.S. CODE- ${form.hsCode}\nIEC NO. ${form.iecNo}\n${form.freightNote}`,
        `GROSS WT. ${form.grossWeight} KGS\nNET WT. ${form.netWeight} KGS`,
        `CBM – ${form.cbm}`,
      ],
      ["Total No. of Cartons/Packages", `${form.totalCartons} CARTONS`],
      ["Movement", form.movement],
      ["Freight", form.freight],
      ["Number of Originals", form.numberOfOriginals],
      ["Remarks", form.remarks],
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 30 }, { wch: 48 }, { wch: 22 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Shipping Instruction");
    const base = (form.bookingNo || form.invoiceNo || "Draft").replace(/[^a-zA-Z0-9_-]+/g, "_");
    XLSX.writeFile(wb, `Shipping_Instruction_${base}.xlsx`);
  };

  const handleDownloadPdf = () => {
    setIsReviewMode(true);
    setTimeout(() => window.print(), 300);
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    height: 39,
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
    padding: "9px 12px",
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

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 12.5,
    fontWeight: 700,
    color: "#334155",
    marginBottom: 5,
  };

  const cardStyle: React.CSSProperties = {
    background: "#FFFFFF",
    border: "1px solid #E2E8F0",
    borderRadius: 12,
    overflow: "hidden",
    boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
  };

  const cardHeaderStyle: React.CSSProperties = {
    padding: "12px 20px",
    background: "#F8FAFC",
    borderBottom: "1px solid #E2E8F0",
    fontSize: 14.5,
    fontWeight: 700,
    color: "#0F172A",
  };

  const docTd: React.CSSProperties = {
    border: "1px solid #0F172A",
    padding: "8px 10px",
    verticalAlign: "top",
    fontSize: 11.5,
    lineHeight: 1.45,
    color: "#0F172A",
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 64px",
        maxWidth: 1300,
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
            <span style={{ color: "#0F172A", fontWeight: 500 }}>Shipping Instruction (SI)</span>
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
                Shipping Instruction — Bill of Lading Draft
              </h1>
              <div style={{ fontSize: 13.5, color: "#64748B" }}>
                {savedId
                  ? `Editing saved SI${form.bookingNo ? ` • Booking ${form.bookingNo}` : ""}`
                  : "Prepare Bill of Lading Draft / Shipping Instruction for forwarder"}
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
                Saved SIs ({savedList.length})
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
                  background: "#B45309",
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
                  border: "1px solid #FDE68A",
                  background: "#FFFBEB",
                  color: "#B45309",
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

      {/* Saved SIs Drawer */}
      {showSavedDrawer && (
        <div style={{ ...cardStyle, marginBottom: 20 }}>
          <div style={{ ...cardHeaderStyle, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Saved Shipping Instructions ({savedList.length})</span>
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
              No saved Shipping Instructions yet.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#F8FAFC" }}>
                    {["Booking No.", "Invoice No.", "PO No.", "Container No.", "Consignee", "Actions"].map((h) => (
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
                      <td style={{ padding: "10px 14px" }}>{item.invoiceNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{item.poNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{item.containerNo || "—"}</td>
                      <td style={{ padding: "10px 14px", maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {item.consignee || "—"}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => handleLoad(item.id)}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "1px solid #FDE68A",
                            background: "#FFFBEB",
                            color: "#B45309",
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
              .si-print-root, .si-print-root * { visibility: visible !important; }
              .si-print-root {
                position: fixed !important; left: 0 !important; top: 0 !important;
                width: 100% !important; background: #FFFFFF !important; padding: 0 !important;
              }
              .si-no-print { display: none !important; }
              .si-print-page {
                width: 100% !important; min-height: auto !important;
                box-shadow: none !important; border: none !important; padding: 0 !important;
              }
            }
          `}</style>

          <div
            className="si-no-print"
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
                  background: "#B45309",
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
            className="si-print-root"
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
              className="si-print-page"
              style={{
                width: "210mm",
                minHeight: "297mm",
                boxSizing: "border-box",
                background: "#FFFFFF",
                padding: "12mm",
                boxShadow: "0 10px 30px rgba(15,23,42,0.16)",
                border: "1px solid #CBD5E1",
                fontFamily: "Arial, Calibri, sans-serif",
              }}
            >
              {/* Exact As-Is Table from Shipping Instruction.doc */}
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td colSpan={2} style={{ ...docTd, width: "55%" }}>
                      <div style={{ fontWeight: 700 }}>Shipper</div>
                      <div style={{ fontWeight: 700, marginTop: 2 }}>{form.shipperName}</div>
                      <div style={{ fontWeight: 700, marginTop: 2 }}>{form.shipperAddress}</div>
                      <div style={{ marginTop: 10, fontWeight: 700 }}>GSTN NO. {form.shipperGstn}</div>
                      <div style={{ fontWeight: 700 }}>IEC NO. : {form.shipperIec}</div>
                      <div style={{ fontWeight: 700 }}>CGST DIVISION: {form.shipperCgst}</div>
                    </td>
                    <td colSpan={2} rowSpan={2} style={{ ...docTd, width: "45%" }}>
                      <div style={{ fontWeight: 700 }}>BOOKING NO – {form.bookingNo}</div>
                      <div style={{ marginTop: 48, fontSize: 16, fontWeight: 800, letterSpacing: "0.02em" }}>
                        BILL OF LADING DRAFT
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={{ ...docTd, minHeight: 74 }}>
                      <div style={{ fontWeight: 700 }}>Consignee:</div>
                      <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{form.consignee || "\u00A0"}</div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={docTd}>
                      <div style={{ fontWeight: 700 }}>1ST Notify Party:</div>
                      <div style={{ whiteSpace: "pre-wrap", marginTop: 3 }}>{form.notifyParty1}</div>
                    </td>
                    <td colSpan={2} style={docTd}>
                      <div style={{ fontWeight: 700 }}>
                        2<sup>ND</sup> Notify Party:
                      </div>
                      <div style={{ whiteSpace: "pre-wrap", marginTop: 3 }}>{form.notifyParty2 || "\u00A0"}</div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={docTd}>
                      <div style={{ fontWeight: 700 }}>Vessel and Voyage No</div>
                      <div style={{ marginTop: 4 }}>{form.vesselVoyageNo || "\u00A0"}</div>
                    </td>
                    <td colSpan={2} style={docTd}>
                      <div style={{ fontWeight: 700 }}>Place of Receipt:</div>
                      <div style={{ fontWeight: 700, marginTop: 2 }}>{form.placeOfReceipt}</div>
                      <div style={{ fontWeight: 700, marginTop: 10 }}>
                        Place of Delivery:- <span style={{ fontWeight: 500 }}>{form.placeOfDelivery}</span>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={docTd}>
                      <div style={{ fontWeight: 700 }}>Port of Loading:</div>
                      <div style={{ marginTop: 3 }}>{form.portOfLoading || "\u00A0"}</div>
                    </td>
                    <td colSpan={2} style={docTd}>
                      <div style={{ fontWeight: 700 }}>Port of Discharge:</div>
                      <div style={{ marginTop: 3 }}>{form.portOfDischarge || "\u00A0"}</div>
                    </td>
                  </tr>
                  <tr style={{ background: "#F1F5F9" }}>
                    <td style={{ ...docTd, fontWeight: 700, width: "24%" }}>Marks &amp; Numbers</td>
                    <td style={{ ...docTd, fontWeight: 700, width: "44%" }}>
                      Number and Kind of Packages
                      <br />
                      Description of Goods
                    </td>
                    <td style={{ ...docTd, fontWeight: 700, width: "16%" }}>Weight Kgs</td>
                    <td style={{ ...docTd, fontWeight: 700, width: "16%" }}>Measurement</td>
                  </tr>
                  <tr>
                    <td style={{ ...docTd, fontWeight: 700 }}>
                      <div style={{ marginTop: 6 }}>CARTON NOS. {form.cartonNos}</div>
                      <div style={{ marginTop: 12 }}>CASE NO.- {form.caseNo}</div>
                      <div style={{ marginTop: 12 }}>
                        CONTAINER NO. {form.containerNo}
                        <br />
                        {form.containerType}
                      </div>
                      <div style={{ marginTop: 12 }}>LINE/SEAL NO. {form.lineSealNo}</div>
                      <div style={{ marginTop: 12 }}>CUSTOM SEAL NO. {form.customSealNo}</div>
                    </td>
                    <td style={{ ...docTd, fontWeight: 700 }}>
                      <div style={{ marginTop: 6 }}>{form.goodsDescription}</div>
                      <div style={{ marginTop: 12 }}>TOTAL pcs of Qty. – {form.totalPcsQty}</div>
                      <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between", gap: 12 }}>
                        <span>INVOICE NO – {form.invoiceNo}</span>
                        <span>DT.- {form.invoiceDate}</span>
                      </div>
                      <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between", gap: 12 }}>
                        <span>S/BILL NO – {form.sBillNo}</span>
                        <span>DT.- {form.sBillDate}</span>
                      </div>
                      <div style={{ marginTop: 12 }}>PO NO.- {form.poNo}</div>
                      <div style={{ marginTop: 12 }}>H.S. CODE- {form.hsCode}</div>
                      <div style={{ marginTop: 12 }}>IEC NO. {form.iecNo}</div>
                      <div style={{ marginTop: 12 }}>{form.freightNote}</div>
                    </td>
                    <td style={{ ...docTd, fontWeight: 700 }}>
                      <div style={{ marginTop: 6 }}>
                        GROSS WT.
                        <br />
                        {form.grossWeight} KGS
                      </div>
                      <div style={{ marginTop: 18 }}>
                        NET WT.
                        <br />
                        {form.netWeight} KGS
                      </div>
                    </td>
                    <td style={{ ...docTd, fontWeight: 700 }}>
                      <div style={{ marginTop: 6 }}>CBM – {form.cbm}</div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={{ ...docTd, fontWeight: 700 }}>
                      <div>Total No. of Cartons/Packages</div>
                      <div style={{ marginTop: 4 }}>{form.totalCartons} CARTONS</div>
                    </td>
                    <td style={{ ...docTd, fontWeight: 700 }}>
                      <div>Movement:</div>
                      <div style={{ marginTop: 4 }}>{form.movement}</div>
                    </td>
                    <td style={{ ...docTd, fontWeight: 700 }}>
                      <div>Freight:</div>
                      <div style={{ marginTop: 4 }}>{form.freight}</div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={docTd}>
                      <div style={{ fontWeight: 700 }}>Number of Originals</div>
                      <div style={{ marginTop: 4 }}>{form.numberOfOriginals || "\u00A0"}</div>
                    </td>
                    <td colSpan={2} style={docTd}>
                      <div style={{ fontWeight: 700 }}>Remarks:</div>
                      <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{form.remarks || "\u00A0"}</div>
                    </td>
                  </tr>
                </tbody>
              </table>

              {activeSignatory?.fileUrl && (
                <div style={{ marginTop: 22, display: "flex", justifyContent: "flex-end" }}>
                  <div style={{ textAlign: "center", minWidth: 200 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>{activeSignatory.companyLabel}</div>
                    <img
                      src={getAssetUrl(activeSignatory.fileUrl)}
                      alt="Authorized Signatory"
                      style={{ maxHeight: 62, maxWidth: 190, objectFit: "contain", display: "block", margin: "0 auto" }}
                    />
                    <div style={{ fontSize: 10.5, fontWeight: 600, color: "#334155", marginTop: 4 }}>
                      {activeSignatory.designation}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* 1. Shipper & Booking Details */}
          <div style={cardStyle}>
            <div style={cardHeaderStyle}>Shipper &amp; Booking Details (BILL OF LADING DRAFT)</div>
            <div
              style={{
                padding: "18px 20px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                gap: "16px 20px",
              }}
            >
              <div>
                <label style={labelStyle}>Shipper Name</label>
                <input value={form.shipperName} onChange={(e) => setField("shipperName", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>BOOKING NO –</label>
                <input
                  value={form.bookingNo}
                  onChange={(e) => setField("bookingNo", e.target.value)}
                  placeholder="Enter Booking No."
                  style={inputStyle}
                />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>Shipper Address</label>
                <textarea
                  rows={2}
                  value={form.shipperAddress}
                  onChange={(e) => setField("shipperAddress", e.target.value)}
                  style={textareaStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>GSTN NO.</label>
                <input value={form.shipperGstn} onChange={(e) => setField("shipperGstn", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>IEC NO.</label>
                <input value={form.shipperIec} onChange={(e) => setField("shipperIec", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>CGST DIVISION</label>
                <input value={form.shipperCgst} onChange={(e) => setField("shipperCgst", e.target.value)} style={inputStyle} />
              </div>
            </div>
          </div>

          {/* 2. Consignee & Notify Parties */}
          <div style={cardStyle}>
            <div style={cardHeaderStyle}>Consignee &amp; Notify Parties</div>
            <div
              style={{
                padding: "18px 20px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "16px 20px",
              }}
            >
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>Consignee:</label>
                <textarea
                  rows={3}
                  value={form.consignee}
                  onChange={(e) => setField("consignee", e.target.value)}
                  placeholder="Enter Consignee name, address & tax ID"
                  style={textareaStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>1ST Notify Party:</label>
                <textarea
                  rows={2}
                  value={form.notifyParty1}
                  onChange={(e) => setField("notifyParty1", e.target.value)}
                  style={textareaStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>2ND Notify Party:</label>
                <textarea
                  rows={2}
                  value={form.notifyParty2}
                  onChange={(e) => setField("notifyParty2", e.target.value)}
                  placeholder="Optional 2nd Notify Party"
                  style={textareaStyle}
                />
              </div>
            </div>
          </div>

          {/* 3. Vessel, Ports & Routing */}
          <div style={cardStyle}>
            <div style={cardHeaderStyle}>Vessel, Ports &amp; Routing</div>
            <div
              style={{
                padding: "18px 20px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "16px 20px",
              }}
            >
              <div>
                <label style={labelStyle}>Vessel and Voyage No</label>
                <input
                  value={form.vesselVoyageNo}
                  onChange={(e) => setField("vesselVoyageNo", e.target.value)}
                  placeholder="Enter Vessel & Voyage No."
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Place of Receipt:</label>
                <input value={form.placeOfReceipt} onChange={(e) => setField("placeOfReceipt", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Place of Delivery:-</label>
                <input
                  value={form.placeOfDelivery}
                  onChange={(e) => setField("placeOfDelivery", e.target.value)}
                  placeholder="Enter Place of Delivery"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Port of Loading:</label>
                <input
                  value={form.portOfLoading}
                  onChange={(e) => setField("portOfLoading", e.target.value)}
                  placeholder="e.g. MUNDRA"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Port of Discharge:</label>
                <input
                  value={form.portOfDischarge}
                  onChange={(e) => setField("portOfDischarge", e.target.value)}
                  placeholder="e.g. BARCELONA"
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          {/* 4. Marks & Numbers */}
          <div style={cardStyle}>
            <div style={cardHeaderStyle}>Marks &amp; Numbers</div>
            <div
              style={{
                padding: "18px 20px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "16px 20px",
              }}
            >
              <div>
                <label style={labelStyle}>CARTON NOS.</label>
                <input value={form.cartonNos} onChange={(e) => setField("cartonNos", e.target.value)} placeholder="e.g. 1 TO 84" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>CASE NO.-</label>
                <input value={form.caseNo} onChange={(e) => setField("caseNo", e.target.value)} placeholder="Enter Case No." style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>CONTAINER NO.</label>
                <input value={form.containerNo} onChange={(e) => setField("containerNo", e.target.value)} placeholder="Enter Container No." style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Container Size / Type</label>
                <input value={form.containerType} onChange={(e) => setField("containerType", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>LINE/SEAL NO.</label>
                <input value={form.lineSealNo} onChange={(e) => setField("lineSealNo", e.target.value)} placeholder="Enter Line Seal No." style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>CUSTOM SEAL NO.</label>
                <input value={form.customSealNo} onChange={(e) => setField("customSealNo", e.target.value)} placeholder="Enter Custom Seal No." style={inputStyle} />
              </div>
            </div>
          </div>

          {/* 5. Number and Kind of Packages / Description of Goods */}
          <div style={cardStyle}>
            <div style={cardHeaderStyle}>Number and Kind of Packages &amp; Description of Goods</div>
            <div
              style={{
                padding: "18px 20px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "16px 20px",
              }}
            >
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>Description of Goods</label>
                <input value={form.goodsDescription} onChange={(e) => setField("goodsDescription", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>TOTAL pcs of Qty. –</label>
                <input value={form.totalPcsQty} onChange={(e) => setField("totalPcsQty", e.target.value)} placeholder="Enter Total Pcs Qty" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>INVOICE NO –</label>
                <input value={form.invoiceNo} onChange={(e) => setField("invoiceNo", e.target.value)} placeholder="Enter Invoice No." style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>INVOICE DT.-</label>
                <input value={form.invoiceDate} onChange={(e) => setField("invoiceDate", e.target.value)} placeholder="dd.mm.yyyy" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>S/BILL NO –</label>
                <input value={form.sBillNo} onChange={(e) => setField("sBillNo", e.target.value)} placeholder="Enter S/Bill No." style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>S/BILL DT.-</label>
                <input value={form.sBillDate} onChange={(e) => setField("sBillDate", e.target.value)} placeholder="dd.mm.yyyy" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>PO NO.-</label>
                <input value={form.poNo} onChange={(e) => setField("poNo", e.target.value)} placeholder="Enter PO No." style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>H.S. CODE-</label>
                <input value={form.hsCode} onChange={(e) => setField("hsCode", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>IEC NO.</label>
                <input value={form.iecNo} onChange={(e) => setField("iecNo", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Freight Terms Note</label>
                <input value={form.freightNote} onChange={(e) => setField("freightNote", e.target.value)} style={inputStyle} />
              </div>
            </div>
          </div>

          {/* 6. Weight, Measurement & Summary */}
          <div style={cardStyle}>
            <div style={cardHeaderStyle}>Weight, Measurement, Movement &amp; Remarks</div>
            <div
              style={{
                padding: "18px 20px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "16px 20px",
              }}
            >
              <div>
                <label style={labelStyle}>GROSS WT. (KGS)</label>
                <input value={form.grossWeight} onChange={(e) => setField("grossWeight", e.target.value)} placeholder="e.g. 3778.40" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>NET WT. (KGS)</label>
                <input value={form.netWeight} onChange={(e) => setField("netWeight", e.target.value)} placeholder="e.g. 3385.20" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Measurement (CBM –)</label>
                <input value={form.cbm} onChange={(e) => setField("cbm", e.target.value)} placeholder="e.g. 45.692" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Total No. of Cartons/Packages (CARTONS)</label>
                <input value={form.totalCartons} onChange={(e) => setField("totalCartons", e.target.value)} placeholder="e.g. 84" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Movement:</label>
                <input value={form.movement} onChange={(e) => setField("movement", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Freight:</label>
                <input value={form.freight} onChange={(e) => setField("freight", e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Number of Originals</label>
                <input value={form.numberOfOriginals} onChange={(e) => setField("numberOfOriginals", e.target.value)} placeholder="e.g. 3 / THREE" style={inputStyle} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>Remarks:</label>
                <textarea
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => setField("remarks", e.target.value)}
                  placeholder="Enter any special shipping instructions or remarks"
                  style={textareaStyle}
                />
              </div>
            </div>
          </div>

          {/* Authorized Signatory at Bottom Right */}
          {activeSignatory?.fileUrl && (
            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 12,
                padding: "16px 22px",
                display: "flex",
                justifyContent: "flex-end",
              }}
            >
              <div style={{ textAlign: "center", minWidth: 200 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                  {activeSignatory.companyLabel}
                </div>
                <img
                  src={getAssetUrl(activeSignatory.fileUrl)}
                  alt="Authorized Signatory"
                  style={{ maxHeight: 68, maxWidth: 200, objectFit: "contain", display: "block", margin: "0 auto" }}
                />
                <div style={{ fontSize: 11.5, fontWeight: 600, color: "#475569", marginTop: 4 }}>
                  {activeSignatory.designation}
                </div>
              </div>
            </div>
          )}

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
                background: "#B45309",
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
                border: "1px solid #FDE68A",
                background: "#FFFBEB",
                color: "#B45309",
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
