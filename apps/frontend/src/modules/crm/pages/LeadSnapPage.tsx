import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { crmApi, LeadRecord, LeadSnapResult } from "../api/crmApi";
import { downloadLeadExcelTemplate } from "../utils/leadExcelTemplate";

export default function LeadSnapPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<LeadSnapResult | null>(null);
  const [createdLead, setCreatedLead] = useState<LeadRecord | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);
  const [excelResult, setExcelResult] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleExcelUpload = async (file: File | undefined) => {
    if (!file) return;
    setImportingExcel(true);
    setExcelResult(null);
    try {
      const res = await crmApi.importExcel(file);
      setExcelResult({
        type: "success",
        text: `Successfully uploaded ${res.imported} lead(s) to List Leads!`,
      });
    } catch (err: any) {
      const details = err?.response?.data?.error?.details;
      const msg = err?.response?.data?.error?.message || "Failed to import Excel sheet.";
      setExcelResult({
        type: "error",
        text: details && Array.isArray(details) ? `${msg} — ${details.join(" | ")}` : msg,
      });
    } finally {
      setImportingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = "";
    }
  };

  // Live camera state
  const [webcamOpen, setWebcamOpen] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      stopWebcam();
    };
  }, []);

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamOpen(false);
  };

  const openWebcam = async () => {
    setWebcamError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setWebcamError("Live camera is not supported in this browser. Please use 'Upload Card Image' instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setWebcamOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch {
      setWebcamError("Camera permission denied or no camera available. You can still upload a card image.");
    }
  };

  const captureFromWebcam = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `business-card-${Date.now()}.jpg`, { type: "image/jpeg" });
        stopWebcam();
        handleFileSelected(file);
      },
      "image/jpeg",
      0.92
    );
  };

  const autoCreateLead = async (res: LeadSnapResult) => {
    const ext = res.extracted;
    const contactName = ext.buyerName || ext.companyName;
    if (!res.isBusinessCard || !contactName) {
      return;
    }

    setSaving(true);
    try {
      const extraDetails: string[] = [];
      if (ext.designation) extraDetails.push(`Designation: ${ext.designation}`);
      if (ext.alternateNumber) extraDetails.push(`Alternate Number: ${ext.alternateNumber}`);
      if (ext.alternateEmail) extraDetails.push(`Alternate Email: ${ext.alternateEmail}`);
      if (ext.website) extraDetails.push(`Website: ${ext.website}`);

      const payload: Record<string, unknown> = {
        inquiryDate: new Date().toISOString().slice(0, 10),
        contactName,
        companyName: ext.companyName || null,
        phone: ext.contactNumber || null,
        email: ext.email || null,
        country: ext.country || null,
        city: ext.city || null,
        multipleAddresses: ext.address || null,
        contactPersons: null,
        inquiryDetails:
          extraDetails.length > 0
            ? `Captured via Lead Snap.\n${extraDetails.join("\n")}`
            : "Captured via Lead Snap.",
        leadSource: "trade_fair",
        leadCategory: "export",
        priority: "medium",
      };

      const lead = await crmApi.create(payload);
      setCreatedLead(lead);
    } catch (err: any) {
      setScanError(
        err?.response?.data?.error?.message ||
          err?.message ||
          "Card was scanned, but saving the lead failed. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const runScan = async (file: File) => {
    setScanning(true);
    setScanError(null);
    setScanResult(null);
    setCreatedLead(null);

    try {
      const res = await crmApi.scanBusinessCard(file);
      setScanResult(res);
      await autoCreateLead(res);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        "Could not scan the business card image. Please check image clarity and try again.";
      setScanError(msg);
      setScanResult(null);
    } finally {
      setScanning(false);
    }
  };

  const handleFileSelected = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setScanError("Invalid file type. Please upload an image (JPG, PNG, WEBP, or HEIC) of the business card.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setScanError("Image is larger than 10 MB. Please upload a smaller or compressed photo.");
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    runScan(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    handleFileSelected(file);
  };

  const handleReset = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setScanResult(null);
    setScanError(null);
    setCreatedLead(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "24px 20px 48px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 22 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0f172a" }}>📸 Lead Snap</h1>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                padding: "3px 10px",
                borderRadius: 999,
                background: "linear-gradient(135deg, #ede9fe, #dbeafe)",
                color: "#4338ca",
              }}
            >
              AI Business Card Scanner
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate("/admin/crm/leads")}
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            background: "#ffffff",
            color: "#334155",
            fontWeight: 600,
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          View All Leads
        </button>
      </div>

      {/* Main Single Card: Capture or Upload Business Card */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: 16,
          border: "1px solid #e2e8f0",
          padding: 24,
          boxShadow: "0 4px 16px rgba(15, 23, 42, 0.05)",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 16, color: "#0f172a", marginBottom: 14 }}>
          Capture or Upload Business Card
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => handleFileSelected(e.target.files?.[0])}
        />

        {webcamOpen ? (
          <div style={{ marginBottom: 16 }}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              style={{ width: "100%", borderRadius: 10, background: "#000", maxHeight: 320, objectFit: "cover" }}
            />
            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              <button
                type="button"
                onClick={captureFromWebcam}
                style={{
                  flex: 1,
                  padding: "11px 14px",
                  borderRadius: 8,
                  border: "none",
                  background: "linear-gradient(135deg, #2563eb, #4f46e5)",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                📸 Snap Card Photo
              </button>
              <button
                type="button"
                onClick={stopWebcam}
                style={{
                  padding: "11px 16px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontWeight: 600,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            style={{
              border: "2px dashed #cbd5e1",
              borderRadius: 12,
              padding: previewUrl ? 12 : "38px 20px",
              textAlign: "center",
              background: "#f8fafc",
              marginBottom: 16,
            }}
          >
            {previewUrl ? (
              <div>
                <img
                  src={previewUrl}
                  alt="Business Card Preview"
                  style={{
                    width: "100%",
                    maxHeight: 280,
                    objectFit: "contain",
                    borderRadius: 8,
                    display: "block",
                    margin: "0 auto",
                  }}
                />
                {(scanning || saving) && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: "10px 14px",
                      borderRadius: 8,
                      background: "#eff6ff",
                      color: "#1d4ed8",
                      fontWeight: 700,
                      fontSize: 13.5,
                    }}
                  >
                    {scanning ? "✨ Scanning business card with AI..." : "💾 Creating lead automatically..."}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div style={{ fontSize: 44, marginBottom: 10 }}>🪪</div>
                <div style={{ fontWeight: 700, fontSize: 15, color: "#1e293b" }}>
                  Drop business card image here
                </div>
                <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4 }}>
                  Supports JPG, PNG, WEBP, HEIC (max 10 MB)
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <button
            type="button"
            disabled={scanning || saving}
            onClick={() => fileInputRef.current?.click()}
            style={{
              padding: "11px 14px",
              borderRadius: 8,
              border: "none",
              background: "linear-gradient(135deg, #2563eb, #4f46e5)",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: 13.5,
              cursor: scanning || saving ? "not-allowed" : "pointer",
            }}
          >
            📁 Upload Card Image
          </button>
          <button
            type="button"
            disabled={scanning || saving}
            onClick={openWebcam}
            style={{
              padding: "11px 14px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#1e293b",
              fontWeight: 700,
              fontSize: 13.5,
              cursor: scanning || saving ? "not-allowed" : "pointer",
            }}
          >
            📷 Use Camera
          </button>
        </div>

        {selectedFile && !scanning && !saving && (
          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <button
              type="button"
              onClick={() => runScan(selectedFile)}
              style={{
                flex: 1,
                padding: "9px 12px",
                borderRadius: 8,
                border: "1px solid #c7d2fe",
                background: "#eef2ff",
                color: "#4338ca",
                fontWeight: 700,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              🔄 Re-scan Card
            </button>
            <button
              type="button"
              onClick={handleReset}
              style={{
                padding: "9px 16px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#475569",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              Clear
            </button>
          </div>
        )}

        {webcamError && (
          <div style={{ marginTop: 14, padding: "10px 14px", borderRadius: 8, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>
            ⚠️ {webcamError}
          </div>
        )}

        {scanError && (
          <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 10, background: "#fef2f2", border: "1px solid #fca5a5", color: "#991b1b" }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>❌ Card Scan Failed</div>
            <div style={{ fontSize: 13, lineHeight: 1.5 }}>{scanError}</div>
          </div>
        )}

        {/* Created Lead Confirmation */}
        {createdLead && !scanning && !saving && (
          <div
            style={{
              marginTop: 16,
              padding: "16px 18px",
              borderRadius: 12,
              background: "#f0fdf4",
              border: "1px solid #86efac",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, color: "#166534" }}>
                  ✅ Lead Added Successfully ({createdLead.leadCode})
                </div>
                <div style={{ fontSize: 13, color: "#15803d", marginTop: 3 }}>
                  {createdLead.contactName}
                  {createdLead.companyName ? ` • ${createdLead.companyName}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => navigate(`/admin/crm/leads/${createdLead.id}`)}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 8,
                    border: "none",
                    background: "#16a34a",
                    color: "#ffffff",
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  Open Lead →
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  style={{
                    padding: "8px 14px",
                    borderRadius: 8,
                    border: "1px solid #86efac",
                    background: "#ffffff",
                    color: "#166534",
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  Scan Next Card
                </button>
              </div>
            </div>

            {scanResult && (
              <div
                style={{
                  marginTop: 12,
                  paddingTop: 12,
                  borderTop: "1px solid #bbf7d0",
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "6px 16px",
                  fontSize: 12.5,
                  color: "#14532d",
                }}
              >
                {scanResult.extracted.buyerName && <div><strong>Buyer:</strong> {scanResult.extracted.buyerName}</div>}
                {scanResult.extracted.companyName && <div><strong>Company:</strong> {scanResult.extracted.companyName}</div>}
                {scanResult.extracted.contactNumber && <div><strong>Phone:</strong> {scanResult.extracted.contactNumber}</div>}
                {scanResult.extracted.alternateNumber && <div><strong>Alt Phone:</strong> {scanResult.extracted.alternateNumber}</div>}
                {scanResult.extracted.email && <div><strong>Email:</strong> {scanResult.extracted.email}</div>}
                {scanResult.extracted.alternateEmail && <div><strong>Alt Email:</strong> {scanResult.extracted.alternateEmail}</div>}
                {scanResult.extracted.country && <div><strong>Country:</strong> {scanResult.extracted.country}</div>}
                {scanResult.extracted.website && <div><strong>Website:</strong> {scanResult.extracted.website}</div>}
                {scanResult.extracted.address && (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <strong>Address:</strong> {scanResult.extracted.address}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Problem / Missing Field Diagnostics */}
        {scanResult && !scanning && (scanResult.warnings.length > 0 || scanResult.unreadableFields.length > 0 || !scanResult.isBusinessCard) && (
          <div
            style={{
              marginTop: 14,
              padding: "14px 16px",
              borderRadius: 10,
              background: !scanResult.isBusinessCard || scanResult.imageQuality === "poor" ? "#fef2f2" : "#fffbeb",
              border: !scanResult.isBusinessCard || scanResult.imageQuality === "poor" ? "1px solid #fca5a5" : "1px solid #fcd34d",
            }}
          >
            <div
              style={{
                fontWeight: 700,
                fontSize: 13.5,
                color: !scanResult.isBusinessCard || scanResult.imageQuality === "poor" ? "#991b1b" : "#92400e",
              }}
            >
              {!scanResult.isBusinessCard
                ? "⚠️ Image Not Recognized as a Business Card"
                : scanResult.imageQuality === "poor"
                  ? "⚠️ Poor Image Quality — Please Retake Photo"
                  : "⚠️ Some Fields Could Not Be Read From This Card"}
            </div>

            {scanResult.warnings.length > 0 && (
              <ul style={{ margin: "6px 0 0 18px", padding: 0, fontSize: 12.5, color: "#7f1d1d", lineHeight: 1.5 }}>
                {scanResult.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}

            {scanResult.unreadableFields.length > 0 && (
              <ul style={{ margin: "6px 0 0 18px", padding: 0, fontSize: 12.5, color: "#78350f", lineHeight: 1.5 }}>
                {scanResult.unreadableFields.map((item, idx) => (
                  <li key={idx}>
                    <strong>{item.field}:</strong> {item.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Bulk Excel Upload Card */}
      <div
        style={{
          marginTop: 20,
          background: "#ffffff",
          borderRadius: 16,
          border: "1px solid #e2e8f0",
          padding: 22,
          boxShadow: "0 4px 16px rgba(15, 23, 42, 0.05)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15.5, color: "#0f172a" }}>
              📊 Bulk Upload Leads via Excel
            </div>
            <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 3 }}>
              Upload multiple leads at once (.xlsx / .xls / .csv) — all rows are saved directly to List Leads.
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              style={{ display: "none" }}
              onChange={(e) => handleExcelUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={downloadLeadExcelTemplate}
              style={{
                padding: "9px 14px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#1e293b",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              📥 Download Excel Format
            </button>
            <button
              type="button"
              disabled={importingExcel}
              onClick={() => excelInputRef.current?.click()}
              style={{
                padding: "9px 16px",
                borderRadius: 8,
                border: "none",
                background: "linear-gradient(135deg, #16a34a, #059669)",
                color: "#ffffff",
                fontWeight: 700,
                fontSize: 13,
                cursor: importingExcel ? "not-allowed" : "pointer",
              }}
            >
              {importingExcel ? "Uploading Excel..." : "📤 Upload Excel Sheet"}
            </button>
          </div>
        </div>

        {excelResult && (
          <div
            style={{
              marginTop: 14,
              padding: "12px 14px",
              borderRadius: 10,
              background: excelResult.type === "success" ? "#f0fdf4" : "#fef2f2",
              border: excelResult.type === "success" ? "1px solid #86efac" : "1px solid #fca5a5",
              color: excelResult.type === "success" ? "#166534" : "#991b1b",
              fontSize: 13,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <span>{excelResult.type === "success" ? "✅" : "⚠️"} {excelResult.text}</span>
            {excelResult.type === "success" && (
              <button
                type="button"
                onClick={() => navigate("/admin/crm/leads")}
                style={{
                  padding: "6px 12px",
                  borderRadius: 6,
                  border: "none",
                  background: "#16a34a",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: "pointer",
                }}
              >
                View in List Leads →
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
