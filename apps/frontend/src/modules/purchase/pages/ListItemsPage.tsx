import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { PurchaseItem } from "./ItemCreationPage";

// Standard ISO/IEC 15417 Code-128B bar-width patterns (scannable by all USB/laser/mobile barcode scanners)
const CODE128_PATTERNS: string[] = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
  "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
  "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
  "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
  "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
  "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
  "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
  "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
  "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
  "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
  "114131","311141","411131","211412","211214","211232","2331112",
];

function generateCode128SvgMarkup(rawText: string, barHeight = 64): string {
  const text = (rawText || "ITEM").replace(/[^\x20-\x7E]/g, "").slice(0, 40) || "ITEM";
  const codes: number[] = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < text.length; i++) {
    const val = text.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop pattern

  const modules: number[] = [];
  for (const c of codes) {
    const pat = CODE128_PATTERNS[c];
    for (let i = 0; i < pat.length; i++) {
      modules.push(Number(pat[i]));
    }
  }

  const quiet = 12;
  const scale = 2;
  const totalModules = modules.reduce((a, b) => a + b, 0);
  const width = (totalModules + quiet * 2) * scale;
  let x = quiet * scale;
  const rects: string[] = [];

  for (let i = 0; i < modules.length; i++) {
    const w = modules[i] * scale;
    if (i % 2 === 0) {
      rects.push(`<rect x="${x}" y="0" width="${w}" height="${barHeight}" fill="#000000" />`);
    }
    x += w;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${barHeight + 22}" viewBox="0 0 ${width} ${barHeight + 22}">
    <rect width="100%" height="100%" fill="#FFFFFF" />
    ${rects.join("")}
    <text x="${width / 2}" y="${barHeight + 17}" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="#000000">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>
  </svg>`;
}

export default function ListItemsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [viewing, setViewing] = useState<PurchaseItem | null>(null);
  const [barcodeItem, setBarcodeItem] = useState<PurchaseItem | null>(null);
  const [generatedBarcodes, setGeneratedBarcodes] = useState<string[]>([]);
  const [generatingBarcodes, setGeneratingBarcodes] = useState(false);
  const [labelCopies, setLabelCopies] = useState<number>(1);
  const [busyId, setBusyId] = useState<string>("");

  const generateUniqueBarcodesForItem = async (item: PurchaseItem, copies: number) => {
    setGeneratingBarcodes(true);
    try {
      const res = await axiosInstance.post("/purchase/barcodes/generate", {
        itemId: item.id,
        count: Math.max(1, Math.min(200, copies)),
      });
      const list: string[] = Array.isArray(res.data?.data?.barcodes)
        ? res.data.data.barcodes
        : [];
      setGeneratedBarcodes(list);
      return list;
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to generate unique barcode IDs.");
      return [];
    } finally {
      setGeneratingBarcodes(false);
    }
  };

  const openBarcodeModal = async (item: PurchaseItem) => {
    setBarcodeItem(item);
    setLabelCopies(1);
    setGeneratedBarcodes([]);
    await generateUniqueBarcodesForItem(item, 1);
  };

  const handlePrintBarcode = async (item: PurchaseItem, copies: number) => {
    let codes = generatedBarcodes;
    if (codes.length !== copies) {
      codes = await generateUniqueBarcodesForItem(item, copies);
    }
    if (codes.length === 0) return;

    const metaLines = [
      item.group_name || item.sub_group_name
        ? `${item.group_name || ""}${item.sub_group_name ? ` / ${item.sub_group_name}` : ""}`
        : "",
      item.stock_unit
        ? `Unit: ${item.stock_unit}${item.packaging_unit ? ` | Pkg: ${item.packaging_unit}${item.pieces_per_packaging ? ` (${item.pieces_per_packaging})` : ""}` : ""}`
        : "",
      item.store_location || item.rack_almirah
        ? `Loc: ${[item.store_location, item.rack_almirah].filter(Boolean).join(" / ")}`
        : "",
    ].filter(Boolean);

    const labelsHtml = codes
      .map((uniqueCode) => {
        const svg = generateCode128SvgMarkup(uniqueCode, 64);
        return `
          <div class="label">
            <div class="title">${(item.material_name || "").replace(/</g, "&lt;")}</div>
            <div class="barcode">${svg}</div>
            ${metaLines.map((l) => `<div class="meta">${l.replace(/</g, "&lt;")}</div>`).join("")}
          </div>
        `;
      })
      .join("");

    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      alert("Please allow popups to print barcode labels.");
      return;
    }
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Unique Barcodes - ${item.item_code || item.material_name}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 16px; background: #fff; color: #000; }
            .grid { display: flex; flex-wrap: wrap; gap: 14px; }
            .label { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 14px; width: 290px; text-align: center; page-break-inside: avoid; }
            .title { font-size: 13px; font-weight: 700; margin-bottom: 6px; }
            .barcode svg { max-width: 100%; height: auto; }
            .meta { font-size: 10.5px; color: #334155; margin-top: 3px; }
            @media print { body { margin: 6mm; } .label { border: 1px dashed #94a3b8; } }
          </style>
        </head>
        <body>
          <div class="grid">${labelsHtml}</div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const handleDownloadBarcodePng = (item: PurchaseItem, uniqueCode: string) => {
    const codeValue = (uniqueCode || item.item_code || item.id).trim();
    const svg = generateCode128SvgMarkup(codeValue, 72);
    const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const pad = 20;
      canvas.width = img.width + pad * 2;
      canvas.height = img.height + pad * 2 + 24;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#0F172A";
        ctx.font = "bold 14px Arial";
        ctx.textAlign = "center";
        ctx.fillText(item.material_name || codeValue, canvas.width / 2, 22);
        ctx.drawImage(img, pad, 34);
        const link = document.createElement("a");
        link.download = `Barcode_${codeValue}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleWorkflowAction = async (item: PurchaseItem, action: "authorize" | "approve") => {
    if (action === "approve" && !Number(item.is_authorized)) return;
    setBusyId(`${item.id}:${action}`);
    try {
      const res = await axiosInstance.patch(
        `/purchase/items/${encodeURIComponent(item.id)}/workflow`,
        { action }
      );
      const updated = res.data?.data;
      if (updated) {
        setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
      } else {
        await loadItems();
      }
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || `Failed to ${action} item.`);
    } finally {
      setBusyId("");
    }
  };

  const loadItems = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get("/purchase/items");
      setItems(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      console.error("Failed to fetch purchase items:", err);
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  const handleDelete = async (item: PurchaseItem) => {
    if (!window.confirm(`Delete item "${item.material_name}"?`)) return;
    try {
      await axiosInstance.delete(`/purchase/items/${encodeURIComponent(item.id)}`);
      await loadItems();
    } catch {
      alert("Failed to delete item.");
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) =>
      [
        it.item_code,
        it.group_name,
        it.sub_group_name,
        it.material_name,
        it.size,
        it.description,
        it.alias_code,
        it.stock_unit,
        it.rack_almirah,
        it.store_location,
        it.purchase_type,
        it.hsn,
        it.iron_type,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [items, search]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: 1480,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Purchase / List of Items
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
            List of Items ({filtered.length})
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item code, material, group, HSN..."
            style={{
              height: 38,
              width: 280,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              fontSize: 13,
              outline: "none",
            }}
          />
          <button
            type="button"
            onClick={loadItems}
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
            ↻ Refresh
          </button>
        </div>
      </div>

      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          overflow: "hidden",
          boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1280, fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                {[
                  "Image",
                  "Item Code",
                  "Group Name",
                  "Sub Group Name",
                  "Material Name",
                  "Size",
                  "Description",
                  "Base Stock Unit",
                  "Packaging Unit",
                  "Pieces / Pkg",
                  "Billing Unit",
                  "Rack / Almirah",
                  "Store Location",
                  "Purchase Type",
                  "HSN",
                  "GST %",
                  "Purchase Price",
                  "Selling Price",
                  "Iron Type",
                  "Actions",
                  "Authorize",
                  "Approve",
                ].map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: "12px 14px",
                      textAlign: "left",
                      fontSize: 11,
                      fontWeight: 700,
                      color: "#475569",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={22} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    Loading items...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={22} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    No items found. Create items from <strong>Item Creation</strong>.
                  </td>
                </tr>
              ) : (
                filtered.map((it) => (
                  <tr key={it.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={tdStyle}>
                      {it.image_url ? (
                        <img
                          src={it.image_url}
                          alt={it.material_name}
                          style={{
                            width: 44,
                            height: 44,
                            objectFit: "cover",
                            borderRadius: 6,
                            border: "1px solid #E2E8F0",
                          }}
                        />
                      ) : (
                        <span style={{ color: "#94A3B8", fontSize: 11 }}>—</span>
                      )}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                      {it.item_code ? (
                        <span
                          style={{
                            background: "#F1F5F9",
                            color: "#0F172A",
                            padding: "3px 8px",
                            borderRadius: 6,
                            fontFamily: "monospace",
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          {it.item_code}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={tdStyle}>{it.group_name || "—"}</td>
                    <td style={tdStyle}>{it.sub_group_name || "—"}</td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A" }}>{it.material_name}</td>
                    <td style={tdStyle}>{it.size || "—"}</td>
                    <td style={tdStyle}>{it.description || "—"}</td>
                    <td style={tdStyle}>{it.stock_unit || "—"}</td>
                    <td style={tdStyle}>{it.packaging_unit || "—"}</td>
                    <td style={tdStyle}>
                      {it.pieces_per_packaging !== null && it.pieces_per_packaging !== undefined
                        ? it.pieces_per_packaging
                        : "—"}
                    </td>
                    <td style={tdStyle}>{it.billing_unit || "—"}</td>
                    <td style={tdStyle}>{it.rack_almirah || "—"}</td>
                    <td style={tdStyle}>{it.store_location || "—"}</td>
                    <td style={tdStyle}>{it.purchase_type || "—"}</td>
                    <td style={tdStyle}>{it.hsn || "—"}</td>
                    <td style={tdStyle}>
                      {it.gst_percent !== null && it.gst_percent !== undefined ? `${it.gst_percent}%` : "—"}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 600, whiteSpace: "nowrap" }}>
                      {it.purchase_price !== null && it.purchase_price !== undefined
                        ? `${it.purchase_currency ? `${it.purchase_currency} ` : ""}${it.purchase_price}`
                        : it.price !== null && it.price !== undefined
                        ? `${it.purchase_currency ? `${it.purchase_currency} ` : ""}${it.price}`
                        : "—"}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 600, whiteSpace: "nowrap" }}>
                      {it.selling_price !== null && it.selling_price !== undefined
                        ? `${it.selling_currency ? `${it.selling_currency} ` : ""}${it.selling_price}`
                        : "—"}
                    </td>
                    <td style={tdStyle}>{it.iron_type || "—"}</td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => setViewing(it)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            background: "#F8FAFC",
                            color: "#0F172A",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/purchase/item-creation/${encodeURIComponent(it.id)}`)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #BFDBFE",
                            background: "#EFF6FF",
                            color: "#1D4ED8",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(it)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #FECACA",
                            background: "#FEF2F2",
                            color: "#DC2626",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                      {Number(it.is_authorized) ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "5px 10px",
                            borderRadius: 6,
                            background: "#EFF6FF",
                            border: "1px solid #BFDBFE",
                            color: "#1D4ED8",
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          ✓ Authorized
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === `${it.id}:authorize`}
                          onClick={() => handleWorkflowAction(it, "authorize")}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "none",
                            background: "#2563EB",
                            color: "#FFFFFF",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: busyId === `${it.id}:authorize` ? "wait" : "pointer",
                          }}
                        >
                          {busyId === `${it.id}:authorize` ? "..." : "Authorize"}
                        </button>
                      )}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                      {Number(it.is_approved) ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "5px 10px",
                            borderRadius: 6,
                            background: "#ECFDF5",
                            border: "1px solid #A7F3D0",
                            color: "#047857",
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          ✓ Approved
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!Number(it.is_authorized) || busyId === `${it.id}:approve`}
                          title={
                            Number(it.is_authorized)
                              ? "Approve this item"
                              : "Seized: Authorize item first before approving"
                          }
                          onClick={() => handleWorkflowAction(it, "approve")}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: Number(it.is_authorized) ? "none" : "1px solid #CBD5E1",
                            background: Number(it.is_authorized) ? "#059669" : "#F1F5F9",
                            color: Number(it.is_authorized) ? "#FFFFFF" : "#94A3B8",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: Number(it.is_authorized)
                              ? busyId === `${it.id}:approve`
                                ? "wait"
                                : "pointer"
                              : "not-allowed",
                            opacity: Number(it.is_authorized) ? 1 : 0.75,
                          }}
                        >
                          {!Number(it.is_authorized)
                            ? "🔒 Approve"
                            : busyId === `${it.id}:approve`
                              ? "..."
                              : "Approve"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Item Modal */}
      {viewing && (
        <div
          onClick={() => setViewing(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#FFFFFF",
              borderRadius: 14,
              width: "100%",
              maxWidth: 740,
              maxHeight: "88vh",
              overflowY: "auto",
              padding: "24px 28px",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #E2E8F0",
                paddingBottom: 14,
                marginBottom: 18,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#0F172A" }}>
                  {viewing.material_name}
                </h2>
                <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
                  {viewing.item_code ? `Item Code: ${viewing.item_code}` : "Item Details"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                style={{
                  padding: "7px 14px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#334155",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>

            {viewing.image_url && (
              <div style={{ marginBottom: 18, textAlign: "center" }}>
                <img
                  src={viewing.image_url}
                  alt={viewing.material_name}
                  style={{
                    maxHeight: 200,
                    maxWidth: "100%",
                    objectFit: "contain",
                    borderRadius: 10,
                    border: "1px solid #E2E8F0",
                  }}
                />
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
              <DetailCell label="Item Code" value={viewing.item_code} />
              <DetailCell label="Group Name" value={viewing.group_name} />
              <DetailCell label="Sub Group Name" value={viewing.sub_group_name} />
              <DetailCell label="Material Name" value={viewing.material_name} />
              <DetailCell label="Base Stock Unit" value={viewing.stock_unit} />
              <DetailCell label="Packaging Unit" value={viewing.packaging_unit} />
              <DetailCell
                label="Pieces per Packaging"
                value={
                  viewing.pieces_per_packaging !== null && viewing.pieces_per_packaging !== undefined
                    ? String(viewing.pieces_per_packaging)
                    : null
                }
              />
              <DetailCell label="Rack / Almirah" value={viewing.rack_almirah} />
              <DetailCell label="Store Location" value={viewing.store_location} />
              <DetailCell label="Purchase Type" value={viewing.purchase_type} />
              <DetailCell label="HSN" value={viewing.hsn} />
              <DetailCell
                label="GST %"
                value={viewing.gst_percent !== null && viewing.gst_percent !== undefined ? `${viewing.gst_percent}%` : null}
              />
              <DetailCell
                label="Price"
                value={viewing.price !== null && viewing.price !== undefined ? String(viewing.price) : null}
              />
              <DetailCell label="Iron Type" value={viewing.iron_type} />
            </div>
          </div>
        </div>
      )}

      {/* Create / Print Unique Barcode Modal */}
      {barcodeItem && (() => {
        const previewCode = generatedBarcodes[0] || "";
        const svgMarkup = previewCode ? generateCode128SvgMarkup(previewCode, 72) : "";

        return (
          <div
            onClick={() => setBarcodeItem(null)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(15, 23, 42, 0.55)",
              zIndex: 1300,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 20,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                width: "100%",
                maxWidth: 640,
                maxHeight: "90vh",
                overflowY: "auto",
                padding: "24px 28px",
                boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "1px solid #E2E8F0",
                  paddingBottom: 14,
                  marginBottom: 18,
                }}
              >
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: "#0F766E", textTransform: "uppercase" }}>
                    Unique One-Time Barcode Label
                  </div>
                  <h2 style={{ margin: "3px 0 0", fontSize: 19, fontWeight: 800, color: "#0F172A" }}>
                    {barcodeItem.material_name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBarcodeItem(null)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 8,
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    color: "#334155",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Close
                </button>
              </div>

              {/* Live Scannable Barcode Preview Card */}
              <div
                style={{
                  border: "1px solid #CBD5E1",
                  borderRadius: 10,
                  padding: "18px 20px",
                  textAlign: "center",
                  background: "#FFFFFF",
                  marginBottom: 18,
                }}
              >
                <div style={{ fontSize: 14.5, fontWeight: 800, color: "#0F172A", marginBottom: 10 }}>
                  {barcodeItem.material_name}
                </div>
                {generatingBarcodes || !svgMarkup ? (
                  <div style={{ padding: 24, color: "#64748B", fontSize: 13 }}>
                    Generating unique barcode ID...
                  </div>
                ) : (
                  <div
                    style={{ display: "flex", justifyContent: "center", overflowX: "auto" }}
                    dangerouslySetInnerHTML={{ __html: svgMarkup }}
                  />
                )}
                {generatedBarcodes.length > 1 && (
                  <div style={{ fontSize: 11.5, color: "#0F766E", fontWeight: 700, marginTop: 8 }}>
                    {generatedBarcodes.length} unique serialized Barcode IDs generated (each label has a distinct one-time ID)
                  </div>
                )}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, 1fr)",
                    gap: 8,
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: "1px dashed #E2E8F0",
                    textAlign: "left",
                    fontSize: 12,
                    color: "#475569",
                  }}
                >
                  <div>
                    Unique Barcode ID:{" "}
                    <strong style={{ color: "#0F766E", fontFamily: "monospace" }}>
                      {previewCode || "—"}
                    </strong>
                  </div>
                  <div>
                    Item Code: <strong style={{ color: "#0F172A" }}>{barcodeItem.item_code || "—"}</strong>
                  </div>
                  <div>
                    Group: <strong style={{ color: "#0F172A" }}>{barcodeItem.group_name || "—"}</strong>
                  </div>
                  <div>
                    Sub Group: <strong style={{ color: "#0F172A" }}>{barcodeItem.sub_group_name || "—"}</strong>
                  </div>
                  <div>
                    Base Unit: <strong style={{ color: "#0F172A" }}>{barcodeItem.stock_unit || "—"}</strong>
                  </div>
                  <div>
                    Packaging Unit:{" "}
                    <strong style={{ color: "#0F172A" }}>
                      {barcodeItem.packaging_unit || "—"}
                      {barcodeItem.pieces_per_packaging ? ` (${barcodeItem.pieces_per_packaging} pcs)` : ""}
                    </strong>
                  </div>
                  <div>
                    Store / Rack:{" "}
                    <strong style={{ color: "#0F172A" }}>
                      {[barcodeItem.store_location, barcodeItem.rack_almirah].filter(Boolean).join(" / ") || "—"}
                    </strong>
                  </div>
                  <div>
                    HSN / GST:{" "}
                    <strong style={{ color: "#0F172A" }}>
                      {barcodeItem.hsn || "—"}
                      {barcodeItem.gst_percent !== null && barcodeItem.gst_percent !== undefined
                        ? ` (${barcodeItem.gst_percent}%)`
                        : ""}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Print / Download Controls */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: "#475569" }}>
                    Unique Labels:
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={labelCopies}
                    onChange={(e) => setLabelCopies(Math.max(1, Number(e.target.value) || 1))}
                    style={{
                      width: 72,
                      height: 36,
                      padding: "0 10px",
                      borderRadius: 8,
                      border: "1px solid #CBD5E1",
                      fontSize: 13.5,
                      fontWeight: 700,
                    }}
                  />
                </div>

                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    disabled={!previewCode || generatingBarcodes}
                    onClick={() => handleDownloadBarcodePng(barcodeItem, previewCode)}
                    style={{
                      height: 38,
                      padding: "0 16px",
                      borderRadius: 8,
                      border: "1px solid #CBD5E1",
                      background: "#FFFFFF",
                      color: "#0F172A",
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    ↓ Download PNG
                  </button>
                  <button
                    type="button"
                    disabled={generatingBarcodes}
                    onClick={() => handlePrintBarcode(barcodeItem, labelCopies)}
                    style={{
                      height: 38,
                      padding: "0 18px",
                      borderRadius: 8,
                      border: "none",
                      background: "#0F766E",
                      color: "#FFFFFF",
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {generatingBarcodes ? "Generating..." : "Print Unique Barcodes"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function DetailCell({ label, value }: { label: string; value?: string | null }) {
  return (
    <div style={{ padding: "8px 10px", background: "#F8FAFC", borderRadius: 8, border: "1px solid #F1F5F9" }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
        {label}
      </div>
      <div style={{ fontSize: 13.5, fontWeight: 600, color: "#0F172A", marginTop: 3 }}>
        {value || "—"}
      </div>
    </div>
  );
}

const tdStyle: React.CSSProperties = {
  padding: "10px 14px",
  verticalAlign: "middle",
};
