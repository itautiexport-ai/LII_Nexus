import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { axiosInstance } from "../../../services/api/axiosInstance";

interface ScanResultItem {
  barcodeUid: string;
  itemId: string;
  itemCode: string | null;
  materialName: string;
  addedQty: number;
  addedUnit: string;
  baseQtyAdded: number;
  baseUnit: string;
  scannedAt: string;
}

interface ScanLogEntry {
  id: string;
  time: string;
  code: string;
  status: "added" | "duplicate" | "invalid";
  message: string;
  materialName?: string;
  qtyText?: string;
}

const SCANNER_ELEMENT_ID = "nexus-phone-barcode-reader";

export default function ScanLabelPage() {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [processing, setProcessing] = useState(false);

  const [lastResult, setLastResult] = useState<{
    type: "success" | "duplicate" | "error";
    message: string;
    data?: ScanResultItem;
  } | null>(null);

  const [scanLog, setScanLog] = useState<ScanLogEntry[]>([]);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastDecodedRef = useRef<{ code: string; ts: number }>({ code: "", ts: 0 });
  const processingRef = useRef(false);
  const manualInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = async () => {
    try {
      if (scannerRef.current && scannerRef.current.isScanning) {
        await scannerRef.current.stop();
      }
      if (scannerRef.current) {
        scannerRef.current.clear();
      }
    } catch {
      // ignore cleanup errors
    } finally {
      setCameraActive(false);
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const submitScannedCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code || processingRef.current) return;

    processingRef.current = true;
    setProcessing(true);

    try {
      const res = await axiosInstance.post("/purchase/barcodes/scan", {
        barcodeUid: code,
      });
      const d = res.data?.data;
      const resultItem: ScanResultItem = {
        barcodeUid: d.barcodeUid || code,
        itemId: d.itemId,
        itemCode: d.itemCode,
        materialName: d.materialName,
        addedQty: Number(d.addedQty || 1),
        addedUnit: d.addedUnit || "Pcs",
        baseQtyAdded: Number(d.baseQtyAdded || 1),
        baseUnit: d.baseUnit || "Pcs",
        scannedAt: new Date().toLocaleTimeString(),
      };

      const qtySummary =
        resultItem.addedUnit !== resultItem.baseUnit
          ? `+${resultItem.baseQtyAdded} ${resultItem.baseUnit} (${resultItem.addedQty} ${resultItem.addedUnit})`
          : `+${resultItem.baseQtyAdded} ${resultItem.baseUnit}`;

      if (navigator.vibrate) {
        try {
          navigator.vibrate(120);
        } catch {
          // ignore
        }
      }

      setLastResult({
        type: "success",
        message: `Saved to Inventory Stock List! ${qtySummary} of "${resultItem.materialName}" added.`,
        data: resultItem,
      });

      setScanLog((prev) => [
        {
          id: `log-${Date.now()}`,
          time: resultItem.scannedAt,
          code: resultItem.barcodeUid,
          status: "added",
          message: "Added to Inventory Stock List",
          materialName: resultItem.materialName,
          qtyText: qtySummary,
        },
        ...prev.slice(0, 49),
      ]);
    } catch (err: any) {
      const isDup = Boolean(err?.response?.data?.alreadyScanned) || err?.response?.status === 409;
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        "Invalid or unrecognized barcode.";

      if (navigator.vibrate) {
        try {
          navigator.vibrate([100, 60, 100]);
        } catch {
          // ignore
        }
      }

      setLastResult({
        type: isDup ? "duplicate" : "error",
        message: msg,
      });

      setScanLog((prev) => [
        {
          id: `log-${Date.now()}`,
          time: new Date().toLocaleTimeString(),
          code,
          status: isDup ? "duplicate" : "invalid",
          message: msg,
        },
        ...prev.slice(0, 49),
      ]);
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      await stopCamera();
      const html5Qr = new Html5Qrcode(SCANNER_ELEMENT_ID, {
        verbose: false,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
      });
      scannerRef.current = html5Qr;

      await html5Qr.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 280, height: 130 },
          aspectRatio: 1.6,
        },
        (decodedText) => {
          const clean = String(decodedText || "").trim().toUpperCase();
          if (!clean) return;
          const now = Date.now();
          // Cooldown 2.5s for the exact same frame so camera doesn't spam while steady
          if (lastDecodedRef.current.code === clean && now - lastDecodedRef.current.ts < 2500) {
            return;
          }
          lastDecodedRef.current = { code: clean, ts: now };
          submitScannedCode(clean);
        },
        () => {
          // ignore per-frame non-match noise
        }
      );
      setCameraActive(true);
    } catch (err: any) {
      const msg = String(err?.message || err || "");
      if (msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("notallowed")) {
        setCameraError("Camera permission denied. Please allow camera access in browser settings.");
      } else if (window.location.protocol !== "https:" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
        setCameraError(
          "Mobile browsers require HTTPS for live camera access. You can still scan with a handheld scanner or type the Barcode ID below."
        );
      } else {
        setCameraError(`Unable to start camera: ${msg || "No camera found."}`);
      }
      setCameraActive(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = manualCode.trim();
    if (!val) return;
    setManualCode("");
    await submitScannedCode(val);
    manualInputRef.current?.focus();
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "20px 24px 60px",
        maxWidth: 960,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Store / Scan Label
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
            Scan Label
          </h1>
        </div>

        <Link
          to="/admin/inventory/stock-list"
          style={{
            padding: "8px 16px",
            borderRadius: 8,
            border: "1px solid #0F766E",
            background: "#F0FDFA",
            color: "#0F766E",
            fontSize: 13,
            fontWeight: 700,
            textDecoration: "none",
          }}
        >
          View Inventory Stock List &rarr;
        </Link>
      </div>

      {/* Phone Camera Scanner Card */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          padding: "20px 22px",
          marginBottom: 18,
          boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: "#0F172A" }}>
              Phone Camera Barcode Scanner
            </div>
            <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 2 }}>
              Scan any unique Nexus item barcode — stock automatically saves to Inventory Stock List (1 scan per unique ID).
            </div>
          </div>

          {!cameraActive ? (
            <button
              type="button"
              onClick={startCamera}
              style={{
                height: 40,
                padding: "0 20px",
                borderRadius: 8,
                border: "none",
                background: "#0F766E",
                color: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Start Camera Scan
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              style={{
                height: 40,
                padding: "0 20px",
                borderRadius: 8,
                border: "none",
                background: "#DC2626",
                color: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Stop Camera
            </button>
          )}
        </div>

        {/* Camera Viewport */}
        <div
          id={SCANNER_ELEMENT_ID}
          style={{
            width: "100%",
            maxWidth: 460,
            margin: "0 auto",
            borderRadius: 10,
            overflow: "hidden",
            background: cameraActive ? "#000000" : "#F8FAFC",
            border: cameraActive ? "2px solid #0F766E" : "1px dashed #CBD5E1",
            minHeight: cameraActive ? 260 : 0,
          }}
        />

        {cameraError && (
          <div
            style={{
              marginTop: 12,
              padding: "10px 14px",
              borderRadius: 8,
              background: "#FFFBEB",
              border: "1px solid #FDE68A",
              color: "#92400E",
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            {cameraError}
          </div>
        )}

        {/* Handheld Scanner / Manual Barcode Entry */}
        <form
          onSubmit={handleManualSubmit}
          style={{
            marginTop: 16,
            paddingTop: 16,
            borderTop: "1px solid #F1F5F9",
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <input
            ref={manualInputRef}
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Or scan with handheld scanner / enter Unique Barcode ID..."
            style={{
              flex: "1 1 260px",
              height: 40,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              fontSize: 14,
              fontWeight: 600,
              outline: "none",
            }}
          />
          <button
            type="submit"
            disabled={processing}
            style={{
              height: 40,
              padding: "0 20px",
              borderRadius: 8,
              border: "none",
              background: "#0F172A",
              color: "#FFFFFF",
              fontSize: 13.5,
              fontWeight: 700,
              cursor: processing ? "wait" : "pointer",
            }}
          >
            {processing ? "Saving..." : "Scan & Save"}
          </button>
        </form>
      </div>

      {/* Live Scan Status Feedback Banner */}
      {lastResult && (
        <div
          style={{
            marginBottom: 18,
            padding: "16px 20px",
            borderRadius: 12,
            border: `1.5px solid ${
              lastResult.type === "success"
                ? "#10B981"
                : lastResult.type === "duplicate"
                  ? "#EF4444"
                  : "#F59E0B"
            }`,
            background:
              lastResult.type === "success"
                ? "#ECFDF5"
                : lastResult.type === "duplicate"
                  ? "#FEF2F2"
                  : "#FFFBEB",
            color:
              lastResult.type === "success"
                ? "#065F46"
                : lastResult.type === "duplicate"
                  ? "#991B1B"
                  : "#92400E",
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 800 }}>
            {lastResult.type === "success"
              ? "✓ Stock Added to Inventory"
              : lastResult.type === "duplicate"
                ? "✕ Duplicate Scan Blocked"
                : "! Invalid Barcode"}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 4 }}>
            {lastResult.message}
          </div>
          {lastResult.data && (
            <div style={{ fontSize: 12.5, marginTop: 6, opacity: 0.9 }}>
              Barcode ID: <strong>{lastResult.data.barcodeUid}</strong> • Item Code:{" "}
              <strong>{lastResult.data.itemCode || "—"}</strong> • Material:{" "}
              <strong>{lastResult.data.materialName}</strong>
            </div>
          )}
        </div>
      )}

      {/* Session Scan History */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          overflow: "hidden",
          boxShadow: "0 1px 4px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div
          style={{
            padding: "12px 18px",
            borderBottom: "1px solid #E2E8F0",
            background: "#F8FAFC",
            fontSize: 14,
            fontWeight: 700,
            color: "#0F172A",
          }}
        >
          Scan History ({scanLog.length})
        </div>
        <div style={{ overflowX: "auto" }}>
          <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                <th style={thStyle}>Time</th>
                <th style={thStyle}>Barcode ID</th>
                <th style={thStyle}>Material</th>
                <th style={thStyle}>Qty Added</th>
                <th style={thStyle}>Status</th>
              </tr>
            </thead>
            <tbody>
              {scanLog.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 28, textAlign: "center", color: "#64748B" }}>
                    No labels scanned yet. Tap <strong>Start Camera Scan</strong> to scan a label.
                  </td>
                </tr>
              ) : (
                scanLog.map((row) => (
                  <tr key={row.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={tdStyle}>{row.time}</td>
                    <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: 700 }}>{row.code}</td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{row.materialName || "—"}</td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F766E" }}>{row.qtyText || "—"}</td>
                    <td style={tdStyle}>
                      <span
                        style={{
                          padding: "3px 9px",
                          borderRadius: 999,
                          fontSize: 11.5,
                          fontWeight: 700,
                          background:
                            row.status === "added"
                              ? "#ECFDF5"
                              : row.status === "duplicate"
                                ? "#FEF2F2"
                                : "#FFFBEB",
                          color:
                            row.status === "added"
                              ? "#047857"
                              : row.status === "duplicate"
                                ? "#DC2626"
                                : "#B45309",
                        }}
                      >
                        {row.status === "added"
                          ? "Saved to Stock"
                          : row.status === "duplicate"
                            ? "Duplicate Blocked"
                            : "Invalid"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: "10px 14px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 14px",
  verticalAlign: "middle",
};
