import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import { orderInHandApi, OrderInHandRecord, FactoryListItem } from "../../ordermanagement/api/orderInHandApi";
import InvoiceA4LandscapeReview, { ActiveSignatoryInfo } from "../components/InvoiceA4LandscapeReview";
import DownloadMenuButton from "../components/DownloadMenuButton";

interface CellStyle {
  b?: boolean;
  i?: boolean;
  u?: boolean;
  sz?: number;
  color?: string;
  bg?: string;
  ha?: string;
  va?: string;
  wrap?: boolean;
  bt?: string;
  br?: string;
  bb?: string;
  bl?: string;
}

interface TemplateCell {
  v: string;
  ov: string;
  f?: boolean;
  s?: CellStyle;
}

interface TemplateSheet {
  name: string;
  hidden?: boolean;
  colWidths: number[];
  rowHeights: number[];
  merges: Array<{ r1: number; c1: number; r2: number; c2: number }>;
  cells: Record<string, TemplateCell>;
  images: Array<{ col: number; row: number; colOff: number; rowOff: number; w: number; h: number; src: string }>;
}

interface FormField {
  id: string;
  label: string;
  row: number;
  col: number;
  cellKey: string;
  isFormula?: boolean;
  isMultiline?: boolean;
  unit?: string;
}

interface FormTableColumn {
  key: string;
  col: number;
  label: string;
  shortLabel: string;
  groupLabel?: string;
  isFormula?: boolean;
  isNumeric?: boolean;
}

interface FormTableRow {
  row: number;
  isTotal?: boolean;
  totalLabel?: string;
  isEmptyTemplate?: boolean;
}

interface FormTable {
  id: string;
  title: string;
  headerRows: number[];
  startRow: number;
  endRow: number;
  minCol: number;
  maxCol: number;
  columns: FormTableColumn[];
  rows: FormTableRow[];
}

interface FormBlock {
  type: "section" | "table";
  id: string;
  title: string;
  orderRow: number;
  fields?: FormField[];
  table?: FormTable;
}

interface SheetFormSchema {
  sheetName: string;
  title?: string;
  logoSrc?: string;
  blocks: FormBlock[];
}

function findFieldCellKey(schema: SheetFormSchema | undefined, labelRegex: RegExp): string | null {
  if (!schema) return null;
  for (const b of schema.blocks) {
    if (b.type !== "section") continue;
    for (const f of b.fields || []) {
      if (labelRegex.test(f.label)) return f.cellKey;
    }
  }
  return null;
}

function getColMinWidth(col: FormTableColumn): number {
  const lbl = col.label.toLowerCase();
  if (lbl.includes("description")) return 230;
  if (lbl.includes("article")) return 120;
  if (lbl.includes("size") || lbl.includes("color")) return 115;
  if (lbl.includes("order")) return 105;
  if (lbl.includes("amount") || lbl.includes("price")) return 110;
  if (col.isNumeric) return 88;
  return 95;
}

export default function ShippingInvoiceEditorPage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isNew = !id;

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [sheets, setSheets] = useState<TemplateSheet[]>([]);
  const [formSchemas, setFormSchemas] = useState<SheetFormSchema[]>([]);
  const [activeSheetName, setActiveSheetName] = useState<string>("");
  const [expandedTableRows, setExpandedTableRows] = useState<Record<string, number[]>>({});
  const [meta, setMeta] = useState({
    invoiceNo: "",
    invoiceDate: "",
    buyerName: searchParams.get("buyer") || "",
    formatId: searchParams.get("formatId") || "",
    formatName: "",
    fileUrl: "",
  });
  const [savedId, setSavedId] = useState<string>(id || "");
  const [saving, setSaving] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [isReviewMode, setIsReviewMode] = useState<boolean>(false);
  const [activeSignatory, setActiveSignatory] = useState<ActiveSignatoryInfo | null>(null);
  const [factoryOrders, setFactoryOrders] = useState<OrderInHandRecord[]>([]);
  const [selectedFactoryListId, setSelectedFactoryListId] = useState<string>("");
  const [catalogueProducts, setCatalogueProducts] = useState<any[]>([]);
  const [toast, setToast] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        if (isNew) {
          const formatId = searchParams.get("formatId");
          if (!formatId) throw new Error("No invoice format selected.");
          const res = await axiosInstance.get(`/catalogue/invoice-formats/${encodeURIComponent(formatId)}/template`);
          const data = res.data?.data;
          if (!mounted) return;
          const loaded: TemplateSheet[] = data?.sheets || [];
          const schemas: SheetFormSchema[] = data?.formSchemas || [];
          const firstVisible = loaded.find((s) => !s.hidden) || loaded[0];
          const firstSchema = schemas.find((sc) => sc.sheetName === firstVisible?.name) || schemas[0];

          setSheets(loaded);
          setFormSchemas(schemas);
          setActiveSheetName(firstVisible?.name || "");

          const invNoKey = findFieldCellKey(firstSchema, /^invoice\s*no\.?$/i);
          const dateKey = findFieldCellKey(firstSchema, /^date$/i);
          setMeta((prev) => ({
            ...prev,
            formatId: data?.formatId || formatId,
            formatName: data?.formatName || "",
            fileUrl: data?.fileUrl || "",
            buyerName: prev.buyerName || data?.buyerName || "",
            invoiceNo: (invNoKey && firstVisible?.cells[invNoKey]?.v) || "",
            invoiceDate: (dateKey && firstVisible?.cells[dateKey]?.v) || "",
          }));
        } else {
          const res = await axiosInstance.get(`/catalogue/shipping-invoices/${encodeURIComponent(id!)}`);
          const data = res.data?.data;
          if (!mounted) return;
          const loaded: TemplateSheet[] = data?.sheets || [];
          const schemas: SheetFormSchema[] = data?.formSchemas || [];
          setSheets(loaded);
          setFormSchemas(schemas);
          setActiveSheetName((loaded.find((s) => !s.hidden) || loaded[0])?.name || "");
          setMeta({
            invoiceNo: data?.invoiceNo || "",
            invoiceDate: data?.invoiceDate || "",
            buyerName: data?.buyerName || "",
            formatId: data?.formatId || "",
            formatName: data?.formatName || "",
            fileUrl: data?.fileUrl || "",
          });
        }
      } catch (err: any) {
        if (mounted) setError(err?.response?.data?.error?.message || err?.message || "Could not load the invoice.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    axiosInstance
      .get("/catalogue/authorized-signatories/active")
      .then((res) => {
        if (mounted && res.data?.data) setActiveSignatory(res.data.data);
      })
      .catch(() => {
        // optional
      });
    orderInHandApi
      .getAll()
      .then((list) => {
        if (mounted) setFactoryOrders(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (mounted) setFactoryOrders([]);
      });
    axiosInstance
      .get("/catalogue/products")
      .then((res) => {
        const list = res.data?.data || res.data?.products || res.data;
        if (mounted && Array.isArray(list)) setCatalogueProducts(list);
      })
      .catch(() => {
        // optional enrichment
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const visibleSheets = useMemo(() => sheets.filter((s) => !s.hidden), [sheets]);
  const activeSheet = sheets.find((s) => s.name === activeSheetName);
  const activeSchema = formSchemas.find((sc) => sc.sheetName === activeSheetName);
  const primarySheet = visibleSheets[0];
  const primarySchema = formSchemas.find((sc) => sc.sheetName === primarySheet?.name) || formSchemas[0];

  const primaryInvNoKey = useMemo(() => findFieldCellKey(primarySchema, /^invoice\s*no\.?$/i), [primarySchema]);
  const primaryDateKey = useMemo(() => findFieldCellKey(primarySchema, /^date$/i), [primarySchema]);

  const updateCell = (sheetName: string, key: string, value: string) => {
    setSheets((prev) =>
      prev.map((sh) => {
        if (sh.name !== sheetName) return sh;
        const existing = sh.cells[key] || { v: "", ov: "" };
        if (existing.v === value) return sh;
        return { ...sh, cells: { ...sh.cells, [key]: { ...existing, v: value } } };
      })
    );
    if (primarySheet && sheetName === primarySheet.name) {
      if (primaryInvNoKey && key === primaryInvNoKey) {
        setMeta((m) => ({ ...m, invoiceNo: value }));
      } else if (primaryDateKey && key === primaryDateKey) {
        setMeta((m) => ({ ...m, invoiceDate: value }));
      }
    }
    setDirty(true);
  };

  const handleMetaChange = (field: "invoiceNo" | "invoiceDate", value: string) => {
    setMeta((m) => ({ ...m, [field]: value }));
    if (primarySheet) {
      const targetKey = field === "invoiceNo" ? primaryInvNoKey : primaryDateKey;
      if (targetKey) {
        setSheets((prev) =>
          prev.map((sh) => {
            if (sh.name !== primarySheet.name) return sh;
            const existing = sh.cells[targetKey] || { v: "", ov: "" };
            return { ...sh, cells: { ...sh.cells, [targetKey]: { ...existing, v: value } } };
          })
        );
      }
    }
    setDirty(true);
  };

  /* -------------------- Factory List Auto-Fetch for Any Buyer Invoice -------------------- */
  const handleSelectFactoryList = (orderId: string) => {
    setSelectedFactoryListId(orderId);
    if (!orderId) return;

    const order = factoryOrders.find((o) => o.id === orderId);
    if (!order) return;

    const items: FactoryListItem[] = Array.isArray(order.factoryItems) ? order.factoryItems : [];

    // Build quick lookup of Product Catalogue 2.0 products by productId / itemCode for price/weight enrichment
    const catByCode = new Map<string, any>();
    catalogueProducts.forEach((p) => {
      const code = String(p?.productId || p?.product_id || p?.itemCode || p?.sku || "").trim().toLowerCase();
      if (code) catByCode.set(code, p);
    });

    const formatSize = (it: FactoryListItem, cat: any): string => {
      const dims = [it.lengthCm, it.widthCm, it.heightCm].filter((v) => v !== null && v !== undefined && String(v) !== "");
      if (dims.length === 3) return `${it.lengthCm}X${it.widthCm}X${it.heightCm}`;
      return String(cat?.size || "");
    };

    const resolveColValue = (
      col: FormTableColumn,
      it: FactoryListItem,
      cat: any,
      qtyAlreadyFilled: { done: boolean }
    ): string | null => {
      const lbl = col.label.toLowerCase();
      const shortLbl = col.shortLabel.toLowerCase();
      const grp = (col.groupLabel || "").toLowerCase();

      // Measurements L / W / H
      if (grp.includes("measurement") || grp.includes("dimension")) {
        if (shortLbl === "l" || shortLbl.includes("length")) return it.lengthCm != null ? String(it.lengthCm) : "";
        if (shortLbl === "w" || shortLbl.includes("width")) return it.widthCm != null ? String(it.widthCm) : "";
        if (shortLbl === "h" || shortLbl.includes("height")) return it.heightCm != null ? String(it.heightCm) : "";
      }

      // Weight per carton (Gross / Net)
      if (lbl.includes("g/wt") || lbl.includes("gross w")) {
        const gw = cat?.grossWeight ?? cat?.gross_weight;
        return gw != null && String(gw).trim() !== "" ? String(gw) : null;
      }
      if (lbl.includes("n/wt") || lbl.includes("net w")) {
        const nw = cat?.netWeight ?? cat?.net_weight;
        return nw != null && String(nw).trim() !== "" ? String(nw) : null;
      }

      // Article No / Item Code / Buyer Code / SKU
      if (/article\s*no|buyer\s*code|sku\s*code|product\s*id/.test(lbl)) {
        return String(it.buyerCode || it.itemCode || "");
      }
      if (/item\s*code|factory\s*code/.test(lbl)) {
        return String(it.itemCode || it.buyerCode || "");
      }

      // Description / Product Name
      if (/description|product\s*name|item\s*name|particulars/.test(lbl)) {
        return String(it.description || cat?.productName || cat?.name || "");
      }

      // Size / Color
      if (/size|color|colour/.test(lbl) && !grp.includes("sku")) {
        return formatSize(it, cat);
      }

      // Material / Finish
      if (/material/.test(lbl)) return String(it.material || cat?.material || "");
      if (/wood\s*finish/.test(lbl)) return String(it.woodFinish || it.finish || cat?.woodFinish || "");
      if (/metal\s*finish/.test(lbl)) return String(it.metalFinish || cat?.metalFinish || "");
      if (/finish/.test(lbl)) return String(it.woodFinish || it.finish || it.metalFinish || "");

      // Quantity (populate first non-formula quantity column per row)
      if (/quantit|qty/.test(lbl) && !/ctn|carton/.test(shortLbl)) {
        if (!qtyAlreadyFilled.done) {
          qtyAlreadyFilled.done = true;
          const q = it.dispatchQty ?? it.qty;
          return q != null ? String(q) : "";
        }
        return "";
      }

      // Price / Rate
      if (/net\s*price|unit\s*price|fob\s*price|\bprice\b|\brate\b/.test(lbl)) {
        const sp = cat?.sellingPrice ?? cat?.selling_price ?? cat?.price;
        return sp != null && String(sp).trim() !== "" ? String(sp) : null;
      }

      // CBM
      if (/\bcbm\b/.test(lbl)) {
        const cbm = it.totalCbm ?? it.cbmPerPc ?? cat?.cbm;
        return cbm != null ? String(cbm) : null;
      }

      return null;
    };

    const nextExpanded: Record<string, number[]> = { ...expandedTableRows };
    let updatedTablesCount = 0;

    setSheets((prevSheets) =>
      prevSheets.map((sh) => {
        const schema = formSchemas.find((sc) => sc.sheetName === sh.name);
        if (!schema) return sh;

        const nextCells: Record<string, TemplateCell> = { ...sh.cells };
        const setCellVal = (key: string, val: string) => {
          const existing = nextCells[key] || { v: "", ov: "" };
          nextCells[key] = { ...existing, v: val };
        };

        for (const block of schema.blocks) {
          // 1. Auto-fill matching non-formula header fields (PO / Order No, Currency, Composition)
          if (block.type === "section") {
            for (const f of block.fields || []) {
              if (f.isFormula) continue;
              const lbl = f.label.toLowerCase();
              if (/^(order\s*number|order\s*no\.?|po\s*no\.?|po\s*number)$/.test(lbl) && order.poNumber) {
                setCellVal(f.cellKey, String(order.poNumber));
              } else if (/^currency$/.test(lbl) && order.currency) {
                setCellVal(f.cellKey, String(order.currency));
              } else if (/^composition$/.test(lbl) && items[0]?.material) {
                setCellVal(f.cellKey, String(items[0].material));
              }
            }
          }

          // 2. Auto-fill SKU / Line Item tables (any table containing Article/Item/Description/Size/Qty columns)
          if (block.type === "table" && block.table && items.length > 0) {
            const tbl = block.table;
            const isItemTable = tbl.columns.some((c) =>
              /article|item\s*code|description|size|quantit|qty|measurement/i.test(c.label)
            );
            if (!isItemTable) continue;

            const dataRows = tbl.rows.filter((r) => !r.isTotal);
            if (dataRows.length === 0) continue;
            updatedTablesCount++;

            const tableKey = `${sh.name}:${tbl.id}`;
            const activatedRows = new Set<number>(nextExpanded[tableKey] || []);

            dataRows.forEach((tr, rowIdx) => {
              const item = items[rowIdx];
              if (item) {
                if (tr.isEmptyTemplate) activatedRows.add(tr.row);
                const lookupKey = String(item.itemCode || item.buyerCode || "").trim().toLowerCase();
                const cat = lookupKey ? catByCode.get(lookupKey) : undefined;
                const qtyFilled = { done: false };

                for (const col of tbl.columns) {
                  const key = `${tr.row},${col.col}`;
                  const existingCell = nextCells[key];
                  if (col.isFormula || existingCell?.f) continue;

                  const mapped = resolveColValue(col, item, cat, qtyFilled);
                  if (mapped !== null) {
                    setCellVal(key, mapped);
                  }
                }
              } else {
                // Clear leftover template item rows beyond the fetched SKU count (non-formula cells only)
                for (const col of tbl.columns) {
                  const key = `${tr.row},${col.col}`;
                  const existingCell = nextCells[key];
                  if (col.isFormula || existingCell?.f) continue;
                  const lbl = col.label.toLowerCase();
                  if (
                    /article|item\s*code|description|size|color|quantit|qty|price|rate|g\/wt|n\/wt|measurement|cbm|material|finish/.test(
                      lbl
                    )
                  ) {
                    setCellVal(key, "");
                  }
                }
              }
            });

            nextExpanded[tableKey] = Array.from(activatedRows);
          }
        }

        return { ...sh, cells: nextCells };
      })
    );

    setExpandedTableRows(nextExpanded);
    setDirty(true);
    const flLabel = order.factoryList || order.orderId;
    showToast(
      items.length > 0
        ? `Fetched ${items.length} SKU${items.length === 1 ? "" : "s"} from Factory List ${flLabel}${
            updatedTablesCount > 0 ? "" : " (header updated)"
          }`
        : `Updated order details from Factory List ${flLabel} (no SKU rows found in this list)`
    );
  };

  const handleSave = async (openReviewAfter = false) => {
    if (saving) return;
    if (openReviewAfter && savedId && !dirty) {
      setIsReviewMode(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setSaving(true);
    try {
      const payload = { ...meta, sheets };
      if (savedId) {
        await axiosInstance.put(`/catalogue/shipping-invoices/${encodeURIComponent(savedId)}`, payload);
      } else {
        const res = await axiosInstance.post("/catalogue/shipping-invoices", payload);
        const newId = res.data?.data?.id;
        if (newId) {
          setSavedId(newId);
          navigate(`/admin/shipping-dispatch/documentation/invoice/${encodeURIComponent(newId)}`, { replace: true });
        }
      }
      setDirty(false);
      showToast("Invoice & Packing List saved successfully");
      if (openReviewAfter) {
        setIsReviewMode(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Could not save the invoice. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadExcel = async () => {
    if (!savedId) {
      alert("Please save the invoice first to download in the original Excel format.");
      return;
    }
    if (dirty) {
      alert("Please save your changes before downloading Excel.");
      return;
    }
    try {
      const res = await axiosInstance.get(`/catalogue/shipping-invoices/${encodeURIComponent(savedId)}/export`, {
        responseType: "blob",
      });
      const blobUrl = URL.createObjectURL(res.data as Blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `Invoice_${(meta.invoiceNo || savedId).replace(/[^a-zA-Z0-9_-]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch {
      alert("Could not download the Excel file.");
    }
  };

  const handleDownloadPdf = () => {
    setIsReviewMode(true);
    setTimeout(() => {
      window.print();
    }, 300);
  };

  const handleDownloadWord = () => {
    const esc = (s: string) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br/>");

    const sheetsHtml = formSchemas
      .filter((sc) => sheets.some((s) => s.name === sc.sheetName && !s.hidden))
      .map((sc) => {
        const sh = sheets.find((s) => s.name === sc.sheetName);
        if (!sh) return "";
        const blocksHtml = sc.blocks
          .map((b) => {
            if (b.type === "section" && b.fields?.length) {
              const rows = b.fields
                .map((f) => {
                  const v = sh.cells[f.cellKey]?.v ?? "";
                  return `<tr><td style="font-weight:bold;width:34%;background:#f8fafc;">${esc(f.label)}</td><td>${esc(v)}${f.unit ? " " + esc(f.unit) : ""}</td></tr>`;
                })
                .join("");
              return `<h3 style="margin:12px 0 4px;font-size:12px;text-transform:uppercase;">${esc(b.title)}</h3><table>${rows}</table>`;
            }
            if (b.type === "table" && b.table) {
              const tbl = b.table;
              const ths = tbl.columns.map((c) => `<th style="background:#f1f5f9;">${esc(c.label)}</th>`).join("");
              const trs = tbl.rows
                .filter((r) => r.isTotal || !r.isEmptyTemplate || tbl.columns.some((c) => (sh.cells[`${r.row},${c.col}`]?.v || "").trim() !== ""))
                .map((r) => {
                  const tds = tbl.columns
                    .map((c, idx) => {
                      const val = sh.cells[`${r.row},${c.col}`]?.v ?? (r.isTotal && idx === 0 ? r.totalLabel || "Total" : "");
                      return `<td style="${r.isTotal ? "font-weight:bold;background:#f1f5f9;" : ""}">${esc(val)}</td>`;
                    })
                    .join("");
                  return `<tr>${tds}</tr>`;
                })
                .join("");
              return `<h3 style="margin:12px 0 4px;font-size:12px;text-transform:uppercase;">${esc(tbl.title)}</h3><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
            }
            return "";
          })
          .join("");
        return `<div style="page-break-after:always;"><h2 style="margin:0 0 8px;">${esc(sc.title || sc.sheetName)} — ${esc(meta.invoiceNo || "")}</h2>${blocksHtml}</div>`;
      })
      .join("");

    const docHtml = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"/><style>body{font-family:Arial,sans-serif;font-size:11px;}table{width:100%;border-collapse:collapse;margin-bottom:8px;}th,td{border:1px solid #334155;padding:5px 7px;text-align:left;vertical-align:top;}</style></head><body>${sheetsHtml}</body></html>`;
    const blob = new Blob(["\ufeff", docHtml], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Invoice_${(meta.invoiceNo || savedId || "Draft").replace(/[^a-zA-Z0-9_-]+/g, "_")}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  /* ----------------------------- Structured Form Rendering ----------------------------- */
  const renderFormSection = (block: FormBlock, sheet: TemplateSheet) => {
    const fields = block.fields || [];
    if (fields.length === 0) return null;

    return (
      <div
        key={block.id}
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
            padding: "12px 20px",
            background: "#F8FAFC",
            borderBottom: "1px solid #E2E8F0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#0F172A" }}>{block.title}</h3>
          <span style={{ fontSize: 12, color: "#64748B", fontWeight: 500 }}>
            {fields.length} {fields.length === 1 ? "field" : "fields"}
          </span>
        </div>

        <div
          style={{
            padding: "18px 20px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: "16px 20px",
          }}
        >
          {fields.map((field) => {
            const cell = sheet.cells[field.cellKey];
            const val = cell?.v ?? "";
            const isChanged = !!cell && cell.v !== cell.ov;
            const isFormula = !!field.isFormula;

            return (
              <div
                key={field.id}
                style={{
                  gridColumn: field.isMultiline ? "1 / -1" : undefined,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <label
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: "#334155",
                      lineHeight: 1.3,
                    }}
                  >
                    {field.label}
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    {isChanged && (
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 600,
                          color: "#B45309",
                          background: "#FEF3C7",
                          padding: "1px 6px",
                          borderRadius: 99,
                        }}
                      >
                        Edited
                      </span>
                    )}
                    {isFormula && (
                      <span
                        title="Calculated by Excel formula. Leave untouched to auto-recalculate on Excel export, or edit to override."
                        style={{
                          fontSize: 10.5,
                          fontWeight: 600,
                          color: "#4338CA",
                          background: "#EEF2FF",
                          padding: "1px 6px",
                          borderRadius: 99,
                        }}
                      >
                        Auto
                      </span>
                    )}
                  </div>
                </div>

                {field.isMultiline ? (
                  <textarea
                    value={val}
                    rows={val.split("\n").length > 3 ? 4 : 2}
                    onChange={(e) => updateCell(sheet.name, field.cellKey, e.target.value)}
                    placeholder={`Enter ${field.label.toLowerCase()}`}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "9px 12px",
                      border: isChanged ? "1.5px solid #F59E0B" : "1px solid #CBD5E1",
                      borderRadius: 8,
                      fontSize: 13.5,
                      color: "#0F172A",
                      background: isChanged ? "#FFFBEB" : isFormula ? "#F8FAFC" : "#FFFFFF",
                      fontFamily: "inherit",
                      lineHeight: 1.45,
                      resize: "vertical",
                      outline: "none",
                    }}
                  />
                ) : (
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => updateCell(sheet.name, field.cellKey, e.target.value)}
                      placeholder={isFormula ? "Auto-calculated" : `Enter ${field.label.toLowerCase()}`}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: 38,
                        padding: "0 12px",
                        border: isChanged ? "1.5px solid #F59E0B" : "1px solid #CBD5E1",
                        borderRadius: field.unit ? "8px 0 0 8px" : 8,
                        borderRight: field.unit ? "none" : undefined,
                        fontSize: 13.5,
                        color: "#0F172A",
                        background: isChanged ? "#FFFBEB" : isFormula ? "#F8FAFC" : "#FFFFFF",
                        outline: "none",
                      }}
                    />
                    {field.unit && (
                      <span
                        style={{
                          height: 38,
                          display: "inline-flex",
                          alignItems: "center",
                          padding: "0 10px",
                          fontSize: 12,
                          fontWeight: 600,
                          color: "#475569",
                          background: "#F1F5F9",
                          border: "1px solid #CBD5E1",
                          borderRadius: "0 8px 8px 0",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {field.unit}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderFormTable = (block: FormBlock, sheet: TemplateSheet) => {
    const table = block.table;
    if (!table) return null;

    const tableKey = `${sheet.name}:${table.id}`;
    const activatedEmptyRows = expandedTableRows[tableKey] || [];

    // Check which empty template rows have been filled or explicitly added by user
    const rowHasAnyValue = (rowNum: number) =>
      table.columns.some((col) => {
        const c = sheet.cells[`${rowNum},${col.col}`];
        return c && c.v.trim() !== "";
      });

    const visibleRows = table.rows.filter(
      (r) => r.isTotal || !r.isEmptyTemplate || activatedEmptyRows.includes(r.row) || rowHasAnyValue(r.row)
    );
    const availableEmptyRows = table.rows.filter(
      (r) => !r.isTotal && r.isEmptyTemplate && !activatedEmptyRows.includes(r.row) && !rowHasAnyValue(r.row)
    );

    const handleAddRow = () => {
      if (availableEmptyRows.length === 0) return;
      const nextRow = availableEmptyRows[0].row;
      setExpandedTableRows((prev) => ({
        ...prev,
        [tableKey]: [...(prev[tableKey] || []), nextRow],
      }));
    };

    const handleClearRow = (rowNum: number) => {
      table.columns.forEach((col) => {
        if (!col.isFormula) {
          updateCell(sheet.name, `${rowNum},${col.col}`, "");
        }
      });
      setExpandedTableRows((prev) => ({
        ...prev,
        [tableKey]: (prev[tableKey] || []).filter((rn) => rn !== rowNum),
      }));
    };

    const hasGroupHeaders = table.columns.some((c) => !!c.groupLabel);

    // Build top-level header groups when 2-row headers exist
    const headerGroups: Array<{ label: string; span: number; col?: FormTableColumn }> = [];
    if (hasGroupHeaders) {
      let i = 0;
      while (i < table.columns.length) {
        const col = table.columns[i];
        if (!col.groupLabel) {
          headerGroups.push({ label: col.shortLabel, span: 1, col });
          i++;
        } else {
          let span = 1;
          while (i + span < table.columns.length && table.columns[i + span].groupLabel === col.groupLabel) {
            span++;
          }
          headerGroups.push({ label: col.groupLabel, span });
          i += span;
        }
      }
    }

    return (
      <div
        key={block.id}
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
            padding: "12px 20px",
            background: "#F8FAFC",
            borderBottom: "1px solid #E2E8F0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#0F172A" }}>{table.title}</h3>
            <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
              {visibleRows.filter((r) => !r.isTotal).length} active item{" "}
              {visibleRows.filter((r) => !r.isTotal).length === 1 ? "row" : "rows"} • {table.columns.length} columns
            </div>
          </div>

          {availableEmptyRows.length > 0 && (
            <button
              type="button"
              onClick={handleAddRow}
              style={{
                height: 34,
                padding: "0 14px",
                borderRadius: 8,
                border: "1px solid #C7D2FE",
                background: "#EEF2FF",
                color: "#3730A3",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              + Add Row ({availableEmptyRows.length} available)
            </button>
          )}
        </div>

        <div style={{ overflowX: "auto" }}>
          <table
            data-no-enhance="true"
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 13,
              minWidth: Math.max(720, table.columns.reduce((sum, c) => sum + getColMinWidth(c), 50)),
            }}
          >
            <thead>
              {hasGroupHeaders ? (
                <>
                  <tr style={{ background: "#F1F5F9" }}>
                    <th
                      rowSpan={2}
                      style={{
                        width: 44,
                        padding: "9px 8px",
                        textAlign: "center",
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: "#475569",
                        borderBottom: "1px solid #CBD5E1",
                        borderRight: "1px solid #E2E8F0",
                      }}
                    >
                      #
                    </th>
                    {headerGroups.map((g, idx) =>
                      g.col ? (
                        <th
                          key={idx}
                          rowSpan={2}
                          style={{
                            minWidth: getColMinWidth(g.col),
                            padding: "9px 10px",
                            textAlign: g.col.isNumeric ? "right" : "left",
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#334155",
                            borderBottom: "1px solid #CBD5E1",
                            borderRight: "1px solid #E2E8F0",
                          }}
                        >
                          {g.label}
                        </th>
                      ) : (
                        <th
                          key={idx}
                          colSpan={g.span}
                          style={{
                            padding: "7px 10px",
                            textAlign: "center",
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: "#1E293B",
                            background: "#E2E8F0",
                            borderBottom: "1px solid #CBD5E1",
                            borderRight: "1px solid #CBD5E1",
                          }}
                        >
                          {g.label}
                        </th>
                      )
                    )}
                    <th
                      rowSpan={2}
                      style={{
                        width: 44,
                        borderBottom: "1px solid #CBD5E1",
                      }}
                    />
                  </tr>
                  <tr style={{ background: "#F8FAFC" }}>
                    {table.columns
                      .filter((c) => !!c.groupLabel)
                      .map((col) => (
                        <th
                          key={col.key}
                          style={{
                            minWidth: getColMinWidth(col),
                            padding: "7px 10px",
                            textAlign: col.isNumeric ? "right" : "left",
                            fontSize: 11.5,
                            fontWeight: 600,
                            color: "#475569",
                            borderBottom: "1px solid #CBD5E1",
                            borderRight: "1px solid #E2E8F0",
                          }}
                        >
                          {col.shortLabel}
                        </th>
                      ))}
                  </tr>
                </>
              ) : (
                <tr style={{ background: "#F1F5F9" }}>
                  <th
                    style={{
                      width: 44,
                      padding: "10px 8px",
                      textAlign: "center",
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: "#475569",
                      borderBottom: "1px solid #CBD5E1",
                      borderRight: "1px solid #E2E8F0",
                    }}
                  >
                    #
                  </th>
                  {table.columns.map((col) => (
                    <th
                      key={col.key}
                      style={{
                        minWidth: getColMinWidth(col),
                        padding: "10px 10px",
                        textAlign: col.isNumeric ? "right" : "left",
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#334155",
                        borderBottom: "1px solid #CBD5E1",
                        borderRight: "1px solid #E2E8F0",
                      }}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th style={{ width: 44, borderBottom: "1px solid #CBD5E1" }} />
                </tr>
              )}
            </thead>

            <tbody>
              {(() => {
                let itemCounter = 0;
                return visibleRows.map((tr) => {
                  if (tr.isTotal) {
                    return (
                      <tr
                        key={tr.row}
                        style={{
                          background: "#F1F5F9",
                          fontWeight: 700,
                          borderTop: "1.5px solid #CBD5E1",
                          borderBottom: "1px solid #CBD5E1",
                        }}
                      >
                        <td
                          style={{
                            padding: "9px 8px",
                            textAlign: "center",
                            fontSize: 11,
                            color: "#64748B",
                            borderRight: "1px solid #E2E8F0",
                          }}
                        >
                          Σ
                        </td>
                        {table.columns.map((col, cIdx) => {
                          const cellKey = `${tr.row},${col.col}`;
                          const cell = sheet.cells[cellKey];
                          const val = cell?.v ?? (cIdx === 0 ? tr.totalLabel || "Total" : "");
                          return (
                            <td
                              key={col.key}
                              style={{
                                padding: "9px 10px",
                                textAlign: col.isNumeric || (cIdx > 0 && /^-?[\d,.]+$/.test(val)) ? "right" : "left",
                                color: "#0F172A",
                                borderRight: "1px solid #E2E8F0",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {val}
                            </td>
                          );
                        })}
                        <td />
                      </tr>
                    );
                  }

                  itemCounter++;
                  return (
                    <tr key={tr.row} style={{ borderBottom: "1px solid #E2E8F0" }}>
                      <td
                        style={{
                          padding: "6px 8px",
                          textAlign: "center",
                          fontSize: 12,
                          color: "#64748B",
                          fontWeight: 600,
                          background: "#FAFAFA",
                          borderRight: "1px solid #E2E8F0",
                        }}
                      >
                        {itemCounter}
                      </td>
                      {table.columns.map((col) => {
                        const cellKey = `${tr.row},${col.col}`;
                        const cell = sheet.cells[cellKey];
                        const val = cell?.v ?? "";
                        const isChanged = !!cell && cell.v !== cell.ov;
                        const isFormula = !!cell?.f || !!col.isFormula;

                        return (
                          <td
                            key={col.key}
                            style={{
                              padding: "5px 6px",
                              borderRight: "1px solid #E2E8F0",
                              background: isChanged ? "#FFFBEB" : isFormula ? "#F8FAFC" : "#FFFFFF",
                            }}
                          >
                            <input
                              type="text"
                              value={val}
                              title={
                                isFormula
                                  ? "Calculated by Excel formula — leave untouched to auto-recalculate in Excel"
                                  : col.label
                              }
                              onChange={(e) => updateCell(sheet.name, cellKey, e.target.value)}
                              placeholder={isFormula ? "Auto" : ""}
                              style={{
                                width: "100%",
                                boxSizing: "border-box",
                                height: 32,
                                padding: "0 8px",
                                border: isChanged ? "1px solid #F59E0B" : "1px solid transparent",
                                borderRadius: 6,
                                fontSize: 13,
                                color: isFormula && !isChanged ? "#475569" : "#0F172A",
                                background: "transparent",
                                textAlign: col.isNumeric ? "right" : "left",
                                outline: "none",
                              }}
                              onFocus={(e) => {
                                e.currentTarget.style.borderColor = "#6366F1";
                                e.currentTarget.style.background = "#FFFFFF";
                              }}
                              onBlur={(e) => {
                                e.currentTarget.style.borderColor = isChanged ? "#F59E0B" : "transparent";
                                e.currentTarget.style.background = "transparent";
                              }}
                            />
                          </td>
                        );
                      })}
                      <td style={{ padding: "5px 6px", textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => handleClearRow(tr.row)}
                          title="Clear row values"
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 6,
                            border: "1px solid #E2E8F0",
                            background: "#FFFFFF",
                            color: "#94A3B8",
                            fontSize: 14,
                            cursor: "pointer",
                            lineHeight: 1,
                          }}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const metaInputStyle: React.CSSProperties = {
    height: 38,
    padding: "0 11px",
    border: "1px solid #CBD5E1",
    borderRadius: 8,
    fontSize: 13.5,
    color: "#0F172A",
    background: "#FFFFFF",
    outline: "none",
    minWidth: 185,
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 64px",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
        maxWidth: 1440,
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
            <Link to="/admin/shipping-dispatch/documentation/invoice" style={{ color: "#64748B", textDecoration: "none" }}>
              Invoice
            </Link>
            <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 500 }}>{isNew && !savedId ? "New" : "Edit"}</span>
          </div>

          {/* Header Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
              marginBottom: 20,
            }}
          >
            <div>
              <h1 style={{ fontSize: 24, fontWeight: 800, margin: "0 0 4px", letterSpacing: "-0.02em" }}>
                {isNew && !savedId ? "New Invoice" : `Invoice ${meta.invoiceNo || ""}`}
              </h1>
              <div style={{ fontSize: 13.5, color: "#64748B" }}>
                {meta.buyerName || "Buyer"} {meta.formatName ? `• Format: ${meta.formatName}` : ""}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "flex-end", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Factory List No.</div>
                <select
                  data-no-enhance="true"
                  value={selectedFactoryListId}
                  onChange={(e) => handleSelectFactoryList(e.target.value)}
                  disabled={loading || !!error}
                  style={{
                    ...metaInputStyle,
                    minWidth: 230,
                    maxWidth: 290,
                    cursor: "pointer",
                    paddingRight: 28,
                  }}
                >
                  <option value="">Select Factory List</option>
                  {factoryOrders.map((ord) => {
                    const fl = ord.factoryList || ord.orderId;
                    const skuCount = Array.isArray(ord.factoryItems) ? ord.factoryItems.length : 0;
                    const buyerTag = ord.aliasName || ord.customerName || "";
                    return (
                      <option key={ord.id} value={ord.id}>
                        {fl}
                        {buyerTag ? ` — ${buyerTag}` : ""}
                        {ord.poNumber ? ` (PO: ${ord.poNumber})` : ""}
                        {` • ${skuCount} SKU${skuCount === 1 ? "" : "s"}`}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Invoice No.</div>
                <input
                  value={meta.invoiceNo}
                  onChange={(e) => handleMetaChange("invoiceNo", e.target.value)}
                  placeholder="Invoice number"
                  style={metaInputStyle}
                />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 4 }}>Invoice Date</div>
                <input
                  value={meta.invoiceDate}
                  onChange={(e) => handleMetaChange("invoiceDate", e.target.value)}
                  placeholder="dd.mm.yyyy"
                  style={{ ...metaInputStyle, minWidth: 140 }}
                />
              </div>
              <button
                type="button"
                onClick={() => navigate("/admin/shipping-dispatch/documentation/invoice")}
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
                Back
              </button>
              <DownloadMenuButton
                onDownloadExcel={handleDownloadExcel}
                onDownloadPdf={handleDownloadPdf}
                onDownloadWord={handleDownloadWord}
                disabled={loading || !!error}
                excelNote={!savedId || dirty ? "Save first for Excel" : undefined}
              />
              <button
                type="button"
                onClick={() => handleSave(false)}
                disabled={saving || loading || !!error}
                style={{
                  height: 38,
                  padding: "0 20px",
                  borderRadius: 8,
                  border: "none",
                  background: "#4338CA",
                  color: "#FFFFFF",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: saving ? "wait" : "pointer",
                  opacity: saving || loading || error ? 0.6 : 1,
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
                disabled={loading || !!error}
                style={{
                  height: 38,
                  padding: "0 20px",
                  borderRadius: 8,
                  border: "1px solid #C7D2FE",
                  background: "#EEF2FF",
                  color: "#3730A3",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  opacity: loading || error ? 0.6 : 1,
                }}
              >
                Review
              </button>
            </div>
          </div>
        </>
      )}

      {loading ? (
        <div style={{ padding: 60, textAlign: "center", color: "#64748B" }}>
          Reading uploaded Excel format and building form...
        </div>
      ) : error ? (
        <div
          style={{
            padding: "28px 24px",
            borderRadius: 12,
            border: "1px solid #FECACA",
            background: "#FEF2F2",
            color: "#B91C1C",
            fontSize: 14,
          }}
        >
          {error}
        </div>
      ) : isReviewMode ? (
        <InvoiceA4LandscapeReview
          meta={{
            invoiceNo: meta.invoiceNo,
            invoiceDate: meta.invoiceDate,
            buyerName: meta.buyerName,
            formatName: meta.formatName,
          }}
          sheets={sheets}
          formSchemas={formSchemas}
          activeSignatory={activeSignatory}
          onBackToEdit={() => setIsReviewMode(false)}
          onDownloadExcel={handleDownloadExcel}
          onDownloadWord={handleDownloadWord}
          canDownloadExcel={!!savedId && !dirty}
        />
      ) : (
        <>
          {/* Sheet Tabs */}
          {visibleSheets.length > 1 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
              {visibleSheets.map((s) => {
                const active = s.name === activeSheetName;
                const sc = formSchemas.find((x) => x.sheetName === s.name);
                const blockCount = sc?.blocks.length || 0;
                return (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setActiveSheetName(s.name)}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 8,
                      border: active ? "1.5px solid #4338CA" : "1px solid #E2E8F0",
                      background: active ? "#EEF2FF" : "#FFFFFF",
                      color: active ? "#3730A3" : "#334155",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span>{s.name}</span>
                    {blockCount > 0 && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: "1px 7px",
                          borderRadius: 99,
                          background: active ? "#C7D2FE" : "#F1F5F9",
                          color: active ? "#312E81" : "#64748B",
                        }}
                      >
                        {blockCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {activeSheet && activeSchema && (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              {activeSchema.blocks.map((block) =>
                block.type === "table"
                  ? renderFormTable(block, activeSheet)
                  : renderFormSection(block, activeSheet)
              )}
              {activeSchema.blocks.length === 0 && (
                <div
                  style={{
                    padding: 36,
                    textAlign: "center",
                    borderRadius: 12,
                    border: "1px dashed #CBD5E1",
                    background: "#F8FAFC",
                    color: "#64748B",
                    fontSize: 14,
                  }}
                >
                  No structured form fields were detected on this sheet.
                </div>
              )}

              {/* Authorized Signatory Block at End of Form */}
              {(activeSignatory?.fileUrl || activeSchema.logoSrc) && (
                <div
                  style={{
                    background: "#FFFFFF",
                    border: "1px solid #E2E8F0",
                    borderRadius: 12,
                    padding: "18px 22px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                  }}
                >
                  <div style={{ textAlign: "center", minWidth: 200 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                      {activeSignatory?.companyLabel || "FOR LAXMI IDEAL INTERIORS"}
                    </div>
                    <img
                      src={activeSignatory?.fileUrl ? getAssetUrl(activeSignatory.fileUrl) : activeSchema.logoSrc}
                      alt="Authorized Signatory"
                      style={{ maxHeight: 72, maxWidth: 210, objectFit: "contain", display: "block", margin: "0 auto" }}
                    />
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: "#475569", marginTop: 4 }}>
                      {activeSignatory?.designation || "Authorised Signatory"}
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Save & Review Action Bar */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  gap: 10,
                  paddingTop: 12,
                  borderTop: "1px solid #E2E8F0",
                  marginTop: 6,
                }}
              >
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  disabled={saving}
                  style={{
                    height: 40,
                    padding: "0 24px",
                    borderRadius: 8,
                    border: "none",
                    background: "#4338CA",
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
                    border: "1px solid #C7D2FE",
                    background: "#EEF2FF",
                    color: "#3730A3",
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
        </>
      )}
    </div>
  );
}
