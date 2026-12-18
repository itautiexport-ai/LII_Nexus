import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { masterDataApi } from "../../admin/masterdata/api/masterDataApi";
import {
  CATALOGUE_PRODUCTS_UPDATED_EVENT,
  fetchCatalogueProductsFromDb,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";
import { CatalogProductItem } from "../utils/pptxExport";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";

type DocTab = "all" | "quotations" | "invoices";
type DocKind = "quotation" | "invoice";

export interface SourcewizDocLineItem {
  id: string;
  productId: string;
  sku: string;
  name: string;
  material?: string;
  sizeCm?: string;
  image?: string;
  qty: number;
  unitPrice: number;
  cbm: number;
}

export interface SourcewizDocumentRecord {
  id: string;
  docType: DocKind;
  enquiryId: string;
  buyerName: string;
  buyerEmail: string;
  createdOnDisplay: string; // DD/MM/YYYY
  createdAtIso: string;
  currency: "USD" | "EUR" | "GBP" | "INR";
  incoterms: string;
  remarks?: string;
  revision: number;
  items: SourcewizDocLineItem[];
}

const DOCS_STORAGE_KEY = "lii_sourcewiz_documents_v1";
const PLAN_TOTAL_LIMIT = 500;
const FALLBACK_IMG =
  "https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=300&q=80";

const INITIAL_SEED_DOCUMENTS: SourcewizDocumentRecord[] = [
  {
    id: "sw-doc-6",
    docType: "quotation",
    enquiryId: "6",
    buyerName: "DAALS.",
    buyerEmail: "orders@laxmiexport.com",
    createdOnDisplay: "06/06/2024",
    createdAtIso: "2024-06-06T12:00:00.000Z",
    currency: "USD",
    incoterms: "FOB Mundra Port",
    revision: 1,
    items: [
      {
        id: "li-6-1",
        productId: "12694",
        sku: "12694",
        name: "High Cabinet",
        material: "ACACIA PLUS MS",
        sizeCm: "100X40X125",
        qty: 50,
        unitPrice: 185,
        cbm: 0.5,
      },
    ],
  },
  {
    id: "sw-doc-5",
    docType: "quotation",
    enquiryId: "5",
    buyerName: "DAALS.",
    buyerEmail: "orders@laxmiexport.com",
    createdOnDisplay: "06/06/2024",
    createdAtIso: "2024-06-06T10:00:00.000Z",
    currency: "USD",
    incoterms: "FOB Mundra Port",
    revision: 1,
    items: [
      {
        id: "li-5-1",
        productId: "12670",
        sku: "12670",
        name: "Tv Cabinet",
        material: "Mango Plus Metal",
        sizeCm: "160X40X45",
        qty: 40,
        unitPrice: 160,
        cbm: 0.288,
      },
    ],
  },
  {
    id: "sw-doc-4",
    docType: "quotation",
    enquiryId: "4",
    buyerName: "LAXMI IDEAL INTERIORS - 2024",
    buyerEmail: "response@laxmiexport.com",
    createdOnDisplay: "15/05/2024",
    createdAtIso: "2024-05-15T11:00:00.000Z",
    currency: "USD",
    incoterms: "FOB Mundra Port",
    revision: 1,
    items: [
      {
        id: "li-4-1",
        productId: "12673",
        sku: "12673",
        name: "High Cabinet",
        material: "Mango Plus Metal",
        sizeCm: "80X40X120",
        qty: 35,
        unitPrice: 175,
        cbm: 0.384,
      },
    ],
  },
  {
    id: "sw-doc-3",
    docType: "quotation",
    enquiryId: "3",
    buyerName: "LAXMI - 2024",
    buyerEmail: "response@laxmiexport.com",
    createdOnDisplay: "03/04/2024",
    createdAtIso: "2024-04-03T09:30:00.000Z",
    currency: "USD",
    incoterms: "FOB Mundra Port",
    revision: 1,
    items: [
      {
        id: "li-3-1",
        productId: "13217",
        sku: "13217",
        name: "Dining Chair",
        material: "Mango Wood Plus Fabric",
        sizeCm: "60X56X81",
        qty: 120,
        unitPrice: 68,
        cbm: 0.166,
      },
    ],
  },
];

function formatDdMmYyyy(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function getCurrencySymbol(curr: string): string {
  if (curr === "EUR") return "€";
  if (curr === "GBP") return "£";
  if (curr === "INR") return "₹";
  return "$";
}

function loadCachedDocuments(): SourcewizDocumentRecord[] {
  try {
    const raw = localStorage.getItem(DOCS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_SEED_DOCUMENTS;
}

function persistCachedDocuments(docs: SourcewizDocumentRecord[]): void {
  try {
    localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(docs));
  } catch {
    // ignore
  }
}

/* ── Sourcewiz Banner Illustration (Matches Screenshot 1) ── */
function DocumentsBannerIllustration() {
  return (
    <svg width="118" height="106" viewBox="0 0 118 106" fill="none">
      {/* Soft white circular backdrop */}
      <circle cx="57" cy="54" r="46" fill="#FFFFFF" />

      {/* Back Dashed Offset Frame */}
      <rect
        x="58"
        y="18"
        width="44"
        height="52"
        rx="2"
        stroke="#374151"
        strokeWidth="1.2"
        strokeDasharray="4 3"
        fill="none"
      />

      {/* Back Lime Document Card */}
      <rect
        x="62"
        y="22"
        width="36"
        height="44"
        rx="2"
        fill="#EAF4C4"
        stroke="#374151"
        strokeWidth="1.2"
      />
      <line x1="68" y1="32" x2="90" y2="32" stroke="#374151" strokeWidth="1.2" />
      <line x1="68" y1="38" x2="92" y2="38" stroke="#374151" strokeWidth="1.2" />
      <line x1="68" y1="44" x2="92" y2="44" stroke="#374151" strokeWidth="1.2" />
      <line x1="68" y1="50" x2="92" y2="50" stroke="#374151" strokeWidth="1.2" />
      <line x1="68" y1="56" x2="86" y2="56" stroke="#374151" strokeWidth="1.2" />

      {/* Top-right Plus Circle Badge on Back Document */}
      <circle cx="98" cy="27" r="9.5" fill="#FFFFFF" stroke="#374151" strokeWidth="1.2" />
      <line x1="98" y1="22.5" x2="98" y2="31.5" stroke="#374151" strokeWidth="1.3" />
      <line x1="93.5" y1="27" x2="102.5" y2="27" stroke="#374151" strokeWidth="1.3" />

      {/* Front Dashed Offset Frame */}
      <rect
        x="23"
        y="53"
        width="34"
        height="34"
        rx="2"
        stroke="#374151"
        strokeWidth="1.2"
        strokeDasharray="4 3"
        fill="none"
      />

      {/* Front Soft-Teal Document Card */}
      <rect
        x="27"
        y="48"
        width="35"
        height="35"
        rx="2"
        fill="#CCE1DA"
        stroke="#374151"
        strokeWidth="1.2"
      />
      <line x1="44.5" y1="60.5" x2="44.5" y2="70.5" stroke="#374151" strokeWidth="1.3" />
      <line x1="39.5" y1="65.5" x2="49.5" y2="65.5" stroke="#374151" strokeWidth="1.3" />
    </svg>
  );
}

function IconArrowRight() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="13 6 19 12 13 18" />
    </svg>
  );
}

function IconSearchMagnifier() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#71717A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7.5" />
      <line x1="20" y1="20" x2="16.35" y2="16.35" />
    </svg>
  );
}

function IconTrashFilled() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="#7A8280">
      <path d="M9 3h6a1 1 0 0 1 1 1v1h4a1 1 0 1 1 0 2h-1v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7H4a1 1 0 1 1 0-2h4V4a1 1 0 0 1 1-1Zm1 2h4V4h-4v1ZM7 7v12h10V7H7Z" />
    </svg>
  );
}

export default function SourcewizQuotationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get("tab") as DocTab) || "all";
  const [activeTab, setActiveTab] = useState<DocTab>(
    initialTab === "quotations" || initialTab === "invoices" ? initialTab : "all"
  );

  const [documents, setDocuments] = useState<SourcewizDocumentRecord[]>(() =>
    loadCachedDocuments()
  );
  const [catalogProducts, setCatalogProducts] = useState<CatalogProductItem[]>(() =>
    readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS)
  );
  const [buyerSuggestions, setBuyerSuggestions] = useState<Array<{ name: string; email: string }>>(
    []
  );

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<"recent" | "oldest">("recent");

  // Create / View-Edit Modal State
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [formDocType, setFormDocType] = useState<DocKind>("quotation");
  const [formBuyerName, setFormBuyerName] = useState<string>("");
  const [formBuyerEmail, setFormBuyerEmail] = useState<string>("");
  const [formCurrency, setFormCurrency] = useState<"USD" | "EUR" | "GBP" | "INR">("USD");
  const [formIncoterms, setFormIncoterms] = useState<string>("FOB Mundra Port");
  const [formRemarks, setFormRemarks] = useState<string>("");
  const [formRevision, setFormRevision] = useState<number>(1);
  const [formItems, setFormItems] = useState<SourcewizDocLineItem[]>([]);
  const [productPickQuery, setProductPickQuery] = useState<string>("");

  const [toastMsg, setToastMsg] = useState<string>("");
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3000);
  };

  // Load documents from MySQL (seeding initial records on first empty load if user hasn't cleared localStorage)
  useEffect(() => {
    let mounted = true;
    axiosInstance
      .get("/catalogue/documents")
      .then((res) => {
        if (!mounted) return;
        const dbDocs: SourcewizDocumentRecord[] = Array.isArray(res.data?.data)
          ? res.data.data
          : [];
        if (dbDocs.length > 0) {
          setDocuments(dbDocs);
          persistCachedDocuments(dbDocs);
        } else if (!localStorage.getItem(DOCS_STORAGE_KEY)) {
          persistCachedDocuments(INITIAL_SEED_DOCUMENTS);
          INITIAL_SEED_DOCUMENTS.forEach((doc) => {
            axiosInstance.post("/catalogue/documents", doc).catch(() => null);
          });
        }
      })
      .catch(() => {
        // localStorage fallback remains active
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Load Product Catalogue 2.0 products & Master Buyers
  useEffect(() => {
    let mounted = true;
    fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS).then((list) => {
      if (mounted) setCatalogProducts(list);
    });
    masterDataApi
      .getBuyers()
      .then((res: any) => {
        if (!mounted) return;
        const raw = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
        const mapped = raw
          .map((b: any) => ({
            name: String(b.alias_name || b.name || b.buyer_name || "").trim(),
            email: String(b.email || b.contact_email || "").trim(),
          }))
          .filter((b: { name: string }) => Boolean(b.name));
        setBuyerSuggestions(mapped);
      })
      .catch(() => null);

    const handleProdSync = () =>
      setCatalogProducts(readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS));
    window.addEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, handleProdSync);
    return () => {
      mounted = false;
      window.removeEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, handleProdSync);
    };
  }, []);

  // Support deep link from All Catalogues -> "Create Quotation" (?buyer=...&catalogue=...)
  useEffect(() => {
    const prefillBuyer = searchParams.get("buyer");
    if (prefillBuyer) {
      setActiveTab("quotations");
      openCreateModal("quotation", prefillBuyer);
      const next = new URLSearchParams(searchParams);
      next.delete("buyer");
      next.delete("catalogue");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quotations = useMemo(
    () => documents.filter((d) => d.docType === "quotation"),
    [documents]
  );
  const invoices = useMemo(
    () => documents.filter((d) => d.docType === "invoice"),
    [documents]
  );

  const totalDocsCount = documents.length;
  const remainingDocsCount = Math.max(0, PLAN_TOTAL_LIMIT - totalDocsCount);

  const getFilteredAndSorted = (list: SourcewizDocumentRecord[]) => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = !q
      ? list
      : list.filter(
          (doc) =>
            doc.buyerName.toLowerCase().includes(q) ||
            (doc.buyerEmail || "").toLowerCase().includes(q) ||
            doc.enquiryId.toLowerCase().includes(q)
        );

    return [...filtered].sort((a, b) => {
      const numA = parseInt(String(a.enquiryId).replace(/\D/g, ""), 10) || 0;
      const numB = parseInt(String(b.enquiryId).replace(/\D/g, ""), 10) || 0;
      const timeA = new Date(a.createdAtIso).getTime() || 0;
      const timeB = new Date(b.createdAtIso).getTime() || 0;
      const diff = timeB - timeA || numB - numA;
      return sortOrder === "recent" ? diff : -diff;
    });
  };

  const displayedQuotations = useMemo(
    () => getFilteredAndSorted(quotations),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quotations, searchQuery, sortOrder]
  );

  const displayedInvoices = useMemo(
    () => getFilteredAndSorted(invoices),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invoices, searchQuery, sortOrder]
  );

  // Open Create Modal
  const openCreateModal = (kind: DocKind, prefillBuyer = "") => {
    setEditingDocId(null);
    setFormDocType(kind);
    setFormBuyerName(prefillBuyer);
    const matchedBuyer = buyerSuggestions.find(
      (b) => b.name.toLowerCase() === prefillBuyer.toLowerCase()
    );
    setFormBuyerEmail(matchedBuyer?.email || "");
    setFormCurrency("USD");
    setFormIncoterms("FOB Mundra Port");
    setFormRemarks("");
    setFormRevision(1);
    setProductPickQuery("");

    const defaultProd = catalogProducts[0];
    setFormItems(
      defaultProd
        ? [
            {
              id: `li-${Date.now()}`,
              productId: defaultProd.id,
              sku: defaultProd.sku || defaultProd.id,
              name: defaultProd.name || defaultProd.collectionName || "Product",
              material: defaultProd.material || "",
              sizeCm: defaultProd.sizeCm || defaultProd.dimensions || "",
              image: defaultProd.image || "",
              qty: Math.max(1, Number(defaultProd.moq) || 10),
              unitPrice: Number(defaultProd.fobPriceUsd) || 120,
              cbm: Number(defaultProd.cbm) || 0,
            },
          ]
        : []
    );
    setModalOpen(true);
  };

  // Open View / Edit Modal
  const openViewModal = (doc: SourcewizDocumentRecord) => {
    setEditingDocId(doc.id);
    setFormDocType(doc.docType);
    setFormBuyerName(doc.buyerName);
    setFormBuyerEmail(doc.buyerEmail || "");
    setFormCurrency(doc.currency || "USD");
    setFormIncoterms(doc.incoterms || "FOB Mundra Port");
    setFormRemarks(doc.remarks || "");
    setFormRevision(doc.revision || 1);
    setFormItems(doc.items ? doc.items.map((it) => ({ ...it })) : []);
    setProductPickQuery("");
    setModalOpen(true);
  };

  const handleAddProductToDoc = (prod: CatalogProductItem) => {
    setFormItems((prev) => [
      ...prev,
      {
        id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: prod.id,
        sku: prod.sku || prod.id,
        name: prod.name || prod.collectionName || prod.subCategory || "Product",
        material: prod.material || "",
        sizeCm: prod.sizeCm || prod.dimensions || "",
        image: prod.image || "",
        qty: Math.max(1, Number(prod.moq) || 10),
        unitPrice: Number(prod.fobPriceUsd) || 100,
        cbm: Number(prod.cbm) || 0,
      },
    ]);
    setProductPickQuery("");
  };

  const handleSaveDocument = (saveAsNewRevision = false) => {
    if (!formBuyerName.trim()) {
      alert("Please enter Buyer name.");
      return;
    }

    const now = new Date();
    if (editingDocId) {
      const existingDoc = documents.find((d) => d.id === editingDocId);
      if (!existingDoc) return;
      const updatedDoc: SourcewizDocumentRecord = {
        ...existingDoc,
        buyerName: formBuyerName.trim(),
        buyerEmail: formBuyerEmail.trim(),
        currency: formCurrency,
        incoterms: formIncoterms.trim(),
        remarks: formRemarks.trim(),
        revision: saveAsNewRevision ? (existingDoc.revision || 1) + 1 : existingDoc.revision || 1,
        items: formItems,
      };
      const nextDocs = documents.map((d) => (d.id === editingDocId ? updatedDoc : d));
      setDocuments(nextDocs);
      persistCachedDocuments(nextDocs);
      axiosInstance.post("/catalogue/documents", updatedDoc).catch(() => null);
      setModalOpen(false);
      showToast(
        saveAsNewRevision
          ? `Saved Revision R${updatedDoc.revision} for ${updatedDoc.buyerName}`
          : "Document updated successfully!"
      );
    } else {
      const sameKindList = formDocType === "quotation" ? quotations : invoices;
      const maxIdNum = sameKindList.reduce((max, d) => {
        const n = parseInt(String(d.enquiryId).replace(/\D/g, ""), 10);
        return !isNaN(n) && n > max ? n : max;
      }, formDocType === "quotation" ? 6 : 0);

      const nextEnquiryId =
        formDocType === "quotation"
          ? String(maxIdNum + 1)
          : `PI-${String(maxIdNum + 1).padStart(3, "0")}`;

      const newDoc: SourcewizDocumentRecord = {
        id: `sw-doc-${Date.now()}`,
        docType: formDocType,
        enquiryId: nextEnquiryId,
        buyerName: formBuyerName.trim(),
        buyerEmail: formBuyerEmail.trim(),
        createdOnDisplay: formatDdMmYyyy(now),
        createdAtIso: now.toISOString(),
        currency: formCurrency,
        incoterms: formIncoterms.trim(),
        remarks: formRemarks.trim(),
        revision: 1,
        items: formItems,
      };

      const nextDocs = [newDoc, ...documents];
      setDocuments(nextDocs);
      persistCachedDocuments(nextDocs);
      axiosInstance.post("/catalogue/documents", newDoc).catch(() => null);
      setModalOpen(false);
      setActiveTab(formDocType === "quotation" ? "quotations" : "invoices");
      showToast(
        formDocType === "quotation"
          ? `Quotation #${newDoc.enquiryId} created for ${newDoc.buyerName}`
          : `Proforma Invoice ${newDoc.enquiryId} created for ${newDoc.buyerName}`
      );
    }
  };

  const handleDeleteDocument = (doc: SourcewizDocumentRecord) => {
    if (
      !confirm(
        `Delete ${doc.docType === "quotation" ? "Quotation" : "Proforma Invoice"} #${
          doc.enquiryId
        } for "${doc.buyerName}"?`
      )
    ) {
      return;
    }
    const nextDocs = documents.filter((d) => d.id !== doc.id);
    setDocuments(nextDocs);
    persistCachedDocuments(nextDocs);
    axiosInstance.delete(`/catalogue/documents/${encodeURIComponent(doc.id)}`).catch(() => null);
    showToast(`Deleted #${doc.enquiryId}`);
  };

  // Export current modal document to Excel
  const handleDownloadDocExcel = () => {
    const sym = getCurrencySymbol(formCurrency);
    const rows = formItems.map((it, idx) => ({
      "S.No.": idx + 1,
      "Product ID": it.sku,
      "Product Name": it.name,
      Material: it.material || "",
      "Size (CM)": it.sizeCm || "",
      Qty: it.qty,
      [`Unit Price (${sym})`]: it.unitPrice,
      [`Total (${sym})`]: Number((it.qty * it.unitPrice).toFixed(2)),
      "Total CBM": Number((it.qty * (it.cbm || 0)).toFixed(3)),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      ws,
      formDocType === "quotation" ? "Quotation" : "Proforma Invoice"
    );
    const safeBuyer = (formBuyerName || "Buyer").replace(/[^a-zA-Z0-9_-]/g, "_");
    XLSX.writeFile(
      wb,
      `${formDocType === "quotation" ? "Quotation" : "Proforma_Invoice"}_${safeBuyer}.xlsx`
    );
  };

  // Print / Save as PDF
  const handlePrintDocPdf = () => {
    const sym = getCurrencySymbol(formCurrency);
    const grandTotal = formItems.reduce((acc, it) => acc + it.qty * it.unitPrice, 0);
    const totalCbm = formItems.reduce((acc, it) => acc + it.qty * (it.cbm || 0), 0);
    const titleLabel = formDocType === "quotation" ? "QUOTATION" : "PROFORMA INVOICE";

    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${titleLabel} - ${formBuyerName}</title>
  <style>
    body { font-family: Inter, Arial, sans-serif; color: #111827; padding: 32px; }
    .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th { background: #f3f4f6; text-align: left; padding: 10px; border: 1px solid #e5e7eb; }
    td { padding: 10px; border: 1px solid #e5e7eb; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1 style="margin:0;font-size:22px;">${titleLabel} (Rev R${formRevision})</h1>
      <div style="color:#4b5563;font-size:13px;margin-top:4px;">Laxmi Ideal Interiors</div>
    </div>
    <div style="text-align:right;font-size:13px;">
      <div><strong>Buyer:</strong> ${formBuyerName}</div>
      ${formBuyerEmail ? `<div><strong>Email:</strong> ${formBuyerEmail}</div>` : ""}
      <div><strong>Incoterms:</strong> ${formIncoterms || "-"}</div>
      <div><strong>Date:</strong> ${formatDdMmYyyy(new Date())}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Product ID</th>
        <th>Product Name</th>
        <th>Material</th>
        <th>Size (CM)</th>
        <th>Qty</th>
        <th>Unit Price</th>
        <th>Total</th>
      </tr>
    </thead>
    <tbody>
      ${formItems
        .map(
          (it, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${it.sku}</strong></td>
        <td>${it.name}</td>
        <td>${it.material || "-"}</td>
        <td>${it.sizeCm || "-"}</td>
        <td>${it.qty}</td>
        <td>${sym}${Number(it.unitPrice).toFixed(2)}</td>
        <td><strong>${sym}${(it.qty * it.unitPrice).toFixed(2)}</strong></td>
      </tr>`
        )
        .join("")}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="5" style="text-align:right;font-weight:700;">Total CBM: ${totalCbm.toFixed(3)} m³</td>
        <td colspan="2" style="text-align:right;font-weight:700;">Grand Total</td>
        <td style="font-weight:800;">${sym}${grandTotal.toFixed(2)}</td>
      </tr>
    </tfoot>
  </table>
  ${formRemarks ? `<p style="margin-top:18px;font-size:13px;"><strong>Remarks:</strong> ${formRemarks}</p>` : ""}
  <script>window.onload = () => setTimeout(() => window.print(), 300);</script>
</body>
</html>`);
    win.document.close();
  };

  const modalGrandTotal = useMemo(
    () => formItems.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0), 0),
    [formItems]
  );

  const matchingPickerProducts = useMemo(() => {
    const q = productPickQuery.trim().toLowerCase();
    if (!q) return catalogProducts.slice(0, 8);
    return catalogProducts
      .filter(
        (p) =>
          (p.sku || "").toLowerCase().includes(q) ||
          (p.name || "").toLowerCase().includes(q) ||
          (p.collectionName || "").toLowerCase().includes(q) ||
          (p.category || "").toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [catalogProducts, productPickQuery]);

  // Shared Renderer for Quotations Table & Proforma Invoices Table (Matches Screenshot 2)
  const renderDocumentsListView = (kind: DocKind) => {
    const isQuotation = kind === "quotation";
    const rows = isQuotation ? displayedQuotations : displayedInvoices;
    const countLabel = isQuotation
      ? `${rows.length} ${rows.length === 1 ? "enquiry" : "enquiries"}`
      : `${rows.length} ${rows.length === 1 ? "invoice" : "invoices"}`;

    return (
      <div>
        {/* Top Row: Search Input + Dark Create Button */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
            marginBottom: 22,
          }}
        >
          {/* Split Search Box */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              width: 332,
              maxWidth: "100%",
              height: 44,
              border: "1px solid #E2E5E4",
              borderRadius: 4,
              background: "#FFFFFF",
              overflow: "hidden",
            }}
          >
            <input
              type="text"
              placeholder="Search buyer name or email"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                flex: 1,
                height: "100%",
                border: "none",
                outline: "none",
                padding: "0 14px",
                fontSize: 14,
                color: "#111827",
                background: "transparent",
              }}
            />
            <div
              style={{
                width: 44,
                height: "100%",
                borderLeft: "1px solid #E2E5E4",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <IconSearchMagnifier />
            </div>
          </div>

          {/* Primary Create Button */}
          <button
            type="button"
            onClick={() => openCreateModal(kind)}
            style={{
              background: "#0B1B2B",
              color: "#FFFFFF",
              border: "none",
              borderRadius: 4,
              padding: "12px 22px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {isQuotation ? "Create new quotation" : "Create proforma invoice"}
          </button>
        </div>

        {/* Sub-Row: Enquiries Count + Recent first Sort Button */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 18,
          }}
        >
          <span style={{ fontSize: 14, color: "#71717A" }}>{countLabel}</span>

          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === "recent" ? "oldest" : "recent"))}
            title="Click to toggle sort order"
            style={{
              background: "#FFFFFF",
              color: "#111827",
              border: "1px solid #E2E5E4",
              borderRadius: 4,
              padding: "9px 18px",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            {sortOrder === "recent" ? "Recent first" : "Oldest first"}
          </button>
        </div>

        {/* Sourcewiz Exact Table */}
        <div style={{ overflowX: "auto" }}>
          <table className="sw-exact-table" data-no-enhance="true">
            <thead>
              <tr style={{ background: "#FAFAFA" }}>
                <th style={{ width: "16%", padding: "15px 18px" }}>
                  <div style={thInnerPipeStyle}>
                    <span>{isQuotation ? "Enquiry ID" : "Invoice ID"}</span>
                  </div>
                </th>
                <th style={{ width: "26%", padding: "15px 18px" }}>
                  <div style={thInnerPipeStyle}>
                    <span>Buyer name</span>
                  </div>
                </th>
                <th style={{ width: "24%", padding: "15px 18px" }}>
                  <div style={thInnerPipeStyle}>
                    <span>Buyer Email</span>
                  </div>
                </th>
                <th style={{ width: "16%", padding: "15px 18px" }}>
                  <div style={thInnerPipeStyle}>
                    <span>Created on</span>
                  </div>
                </th>
                <th style={{ width: "10%", padding: "15px 12px" }}>
                  <div style={thInnerPipeStyle}>
                    <span />
                  </div>
                </th>
                <th style={{ width: "8%", padding: "15px 12px" }} />
              </tr>
            </thead>

            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: "56px 24px",
                      textAlign: "center",
                      color: "#6B7280",
                      background: "#FFFFFF",
                    }}
                  >
                    <div style={{ fontSize: 15.5, fontWeight: 600, color: "#111827", marginBottom: 6 }}>
                      {isQuotation ? "No quotations found" : "No proforma invoices created yet"}
                    </div>
                    <div style={{ fontSize: 13.5, marginBottom: 18 }}>
                      {isQuotation
                        ? "Create a quotation for your buyer to track enquiries and revisions."
                        : "Create your first proforma invoice to maintain sales records."}
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateModal(kind)}
                      style={{
                        background: "#0B1B2B",
                        color: "#FFFFFF",
                        border: "none",
                        borderRadius: 4,
                        padding: "10px 20px",
                        fontSize: 13.5,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {isQuotation ? "Create new quotation" : "Create proforma invoice"}
                    </button>
                  </td>
                </tr>
              ) : (
                rows.map((doc, idx) => {
                  const rowBg = idx % 2 === 1 ? "#F8F9F8" : "#FFFFFF";
                  return (
                    <tr
                      key={doc.id}
                      style={{
                        background: rowBg,
                        borderBottom: "1px solid #F2F3F2",
                      }}
                    >
                      <td style={{ padding: "22px 18px", fontSize: 14, color: "#1F2937", background: rowBg }}>
                        {doc.enquiryId}
                      </td>
                      <td
                        style={{
                          padding: "22px 18px",
                          fontSize: 14,
                          color: "#1F2937",
                          lineHeight: 1.45,
                          background: rowBg,
                        }}
                      >
                        {doc.buyerName}
                      </td>
                      <td
                        style={{
                          padding: "22px 18px",
                          fontSize: 14,
                          color: "#1F2937",
                          lineHeight: 1.45,
                          wordBreak: "break-word",
                          maxWidth: 210,
                          background: rowBg,
                        }}
                      >
                        {doc.buyerEmail || "-"}
                      </td>
                      <td style={{ padding: "22px 18px", fontSize: 14, color: "#1F2937", background: rowBg }}>
                        {doc.createdOnDisplay}
                      </td>
                      <td style={{ padding: "18px 10px", textAlign: "right", background: rowBg }}>
                        <button
                          type="button"
                          onClick={() => openViewModal(doc)}
                          style={{
                            background: "#FFFFFF",
                            color: "#111827",
                            border: "1px solid #E2E5E4",
                            borderRadius: 4,
                            padding: "8px 18px",
                            fontSize: 13.5,
                            fontWeight: 500,
                            cursor: "pointer",
                          }}
                        >
                          View
                        </button>
                      </td>
                      <td style={{ padding: "18px 12px", textAlign: "right", background: rowBg }}>
                        <button
                          type="button"
                          onClick={() => handleDeleteDocument(doc)}
                          title="Delete"
                          style={{
                            background: "#FFFFFF",
                            border: "1px solid #E2E5E4",
                            borderRadius: 4,
                            width: 44,
                            height: 36,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                          }}
                        >
                          <IconTrashFilled />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div
      className="sw-invoices-quotations-page"
      data-no-enhance="true"
      style={{
        minHeight: "calc(100vh - 64px)",
        background: "#FFFFFF",
        padding: "26px 38px 64px",
        fontFamily:
          "var(--sw-font-sans, 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)",
        color: "#0F172A",
      }}
    >
      <style>{`
        .sw-invoices-quotations-page table.sw-exact-table {
          width: 100% !important;
          border-collapse: collapse !important;
          border: none !important;
          box-shadow: none !important;
        }
        .sw-invoices-quotations-page table.sw-exact-table th {
          background: #FAFAFA !important;
          border: none !important;
          border-bottom: 1px solid #F1F2F1 !important;
          text-align: left !important;
          font-size: 13.5px !important;
          font-weight: 700 !important;
          color: #111827 !important;
        }
        .sw-invoices-quotations-page table.sw-exact-table td {
          border-left: none !important;
          border-right: none !important;
          border-top: none !important;
          vertical-align: middle !important;
        }
      `}</style>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 26,
            right: 28,
            zIndex: 1200,
            background: "#0B1B2B",
            color: "#FFFFFF",
            padding: "11px 18px",
            borderRadius: 6,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.16)",
          }}
        >
          ✓ {toastMsg}
        </div>
      )}

      {/* Top Page Title + Thin Divider */}
      <div
        style={{
          paddingBottom: 20,
          borderBottom: "1px solid #F1F2F1",
          marginBottom: 26,
        }}
      >
        <h1
          style={{
            margin: 0,
            fontSize: 25,
            fontWeight: 700,
            color: "#0F172A",
            letterSpacing: "-0.01em",
          }}
        >
          Invoices & Quotations
        </h1>
      </div>

      {/* Main 2-Column Layout: Left Sub-Sidebar + Right Content Area */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "232px minmax(0, 1fr)",
          gap: 32,
          alignItems: "stretch",
          minHeight: "calc(100vh - 200px)",
        }}
      >
        {/* LEFT SUB-NAVIGATION PANEL */}
        <div
          style={{
            background: "#F6F7F4",
            paddingTop: 10,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {(
            [
              { id: "all" as DocTab, label: "All Documents" },
              { id: "quotations" as DocTab, label: "Quotations" },
              { id: "invoices" as DocTab, label: "Proforma Invoice" },
            ] as const
          ).map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => {
                  setActiveTab(nav.id);
                  setSearchQuery("");
                }}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "15px 22px",
                  border: "none",
                  borderRight: active ? "3px solid #1E7A68" : "3px solid transparent",
                  background: active ? "#BCCBC6" : "transparent",
                  color: active ? "#1A6B5A" : "#1F2937",
                  fontSize: 14,
                  fontWeight: active ? 600 : 500,
                  cursor: "pointer",
                  transition: "background 0.14s",
                }}
              >
                {nav.label}
              </button>
            );
          })}
        </div>

        {/* RIGHT CONTENT PANEL */}
        <div style={{ paddingTop: 2 }}>
          {activeTab === "all" && (
            <div>
              {/* Top Plan Usage Banner (Exact Match to Screenshot 1) */}
              <div
                style={{
                  background: "#F3F5F4",
                  borderRadius: 8,
                  padding: "24px 36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 24,
                  marginBottom: 28,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 17,
                      fontWeight: 700,
                      color: "#0F172A",
                      marginBottom: 14,
                    }}
                  >
                    You have created {totalDocsCount} documents so far
                  </div>
                  <div style={{ fontSize: 14.5, color: "#374151" }}>
                    For the selected plan, you have{" "}
                    <strong style={{ fontWeight: 700, color: "#0F172A" }}>
                      {remainingDocsCount}
                    </strong>{" "}
                    documents left
                  </div>
                </div>

                <DocumentsBannerIllustration />
              </div>

              {/* 2 Summary Cards: Quotations & Invoices */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
                  gap: 24,
                }}
              >
                {/* Card 1: Quotations */}
                <div
                  style={{
                    background: "#FFFFFF",
                    border: "1px solid #ECEEED",
                    borderRadius: 8,
                    padding: "28px 30px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 26,
                        fontWeight: 700,
                        color: "#0F172A",
                        marginBottom: 14,
                      }}
                    >
                      {quotations.length}
                    </div>

                    <div
                      onClick={() => setActiveTab("quotations")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        cursor: "pointer",
                        marginBottom: 12,
                      }}
                    >
                      <span style={{ fontSize: 20, fontWeight: 700, color: "#0F172A" }}>
                        Quotations
                      </span>
                      <IconArrowRight />
                    </div>

                    <p
                      style={{
                        margin: "0 0 26px 0",
                        fontSize: 14,
                        color: "#374151",
                        lineHeight: 1.58,
                        minHeight: 44,
                      }}
                    >
                      Create quotations for your buyers easily and also maintain revisions of them
                    </p>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => openCreateModal("quotation")}
                      style={{
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        color: "#137963",
                        fontSize: 14.5,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Create New
                    </button>
                  </div>
                </div>

                {/* Card 2: Invoices */}
                <div
                  style={{
                    background: "#FFFFFF",
                    border: "1px solid #ECEEED",
                    borderRadius: 8,
                    padding: "28px 30px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 26,
                        fontWeight: 700,
                        color: "#0F172A",
                        marginBottom: 14,
                      }}
                    >
                      {invoices.length}
                    </div>

                    <div
                      onClick={() => setActiveTab("invoices")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        cursor: "pointer",
                        marginBottom: 12,
                      }}
                    >
                      <span style={{ fontSize: 20, fontWeight: 700, color: "#0F172A" }}>
                        Invoices
                      </span>
                      <IconArrowRight />
                    </div>

                    <p
                      style={{
                        margin: "0 0 26px 0",
                        fontSize: 14,
                        color: "#374151",
                        lineHeight: 1.58,
                        minHeight: 44,
                      }}
                    >
                      Maintain all your invoices and record of total sales
                    </p>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => openCreateModal("invoice")}
                      style={{
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        color: "#137963",
                        fontSize: 14.5,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Create New
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "quotations" && renderDocumentsListView("quotation")}
          {activeTab === "invoices" && renderDocumentsListView("invoice")}
        </div>
      </div>

      {/* =====================================================================
          MODAL: CREATE / VIEW / EDIT QUOTATION OR PROFORMA INVOICE
         ===================================================================== */}
      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.48)",
            zIndex: 1100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 860,
              maxHeight: "90vh",
              background: "#FFFFFF",
              borderRadius: 10,
              padding: "26px 30px",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 24px 54px rgba(0,0,0,0.22)",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingBottom: 16,
                borderBottom: "1px solid #ECEEED",
                marginBottom: 18,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 21, fontWeight: 700, color: "#0F172A" }}>
                  {editingDocId
                    ? `${formDocType === "quotation" ? "Quotation" : "Proforma Invoice"} Details (Rev R${formRevision})`
                    : formDocType === "quotation"
                    ? "Create new quotation"
                    : "Create proforma invoice"}
                </h2>
                <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
                  Select buyer details and line items from Product Catalogue 2.0
                </div>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: 22,
                  color: "#6B7280",
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>

            {/* Scrollable Body */}
            <div style={{ flex: 1, overflowY: "auto", paddingRight: 4 }}>
              {/* Buyer & Terms Fields */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                  gap: 14,
                  marginBottom: 20,
                }}
              >
                <div>
                  <label style={modalLabelStyle}>* Buyer name</label>
                  <input
                    type="text"
                    list="sw-doc-buyer-suggestions"
                    placeholder="Enter buyer name"
                    value={formBuyerName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormBuyerName(val);
                      const matched = buyerSuggestions.find(
                        (b) => b.name.toLowerCase() === val.toLowerCase()
                      );
                      if (matched?.email && !formBuyerEmail) {
                        setFormBuyerEmail(matched.email);
                      }
                    }}
                    style={modalInputStyle}
                  />
                  <datalist id="sw-doc-buyer-suggestions">
                    {buyerSuggestions.map((b) => (
                      <option key={b.name} value={b.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label style={modalLabelStyle}>Buyer Email</label>
                  <input
                    type="email"
                    placeholder="orders@buyer.com"
                    value={formBuyerEmail}
                    onChange={(e) => setFormBuyerEmail(e.target.value)}
                    style={modalInputStyle}
                  />
                </div>

                <div>
                  <label style={modalLabelStyle}>Currency</label>
                  <select
                    data-no-enhance="true"
                    value={formCurrency}
                    onChange={(e) =>
                      setFormCurrency(e.target.value as "USD" | "EUR" | "GBP" | "INR")
                    }
                    style={modalInputStyle}
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="INR">INR (₹)</option>
                  </select>
                </div>

                <div>
                  <label style={modalLabelStyle}>Incoterms</label>
                  <input
                    type="text"
                    placeholder="FOB Mundra Port"
                    value={formIncoterms}
                    onChange={(e) => setFormIncoterms(e.target.value)}
                    style={modalInputStyle}
                  />
                </div>
              </div>

              {/* Add Product from Product Catalogue 2.0 */}
              <div
                style={{
                  background: "#F6F7F4",
                  borderRadius: 8,
                  padding: 14,
                  marginBottom: 18,
                }}
              >
                <label style={{ ...modalLabelStyle, marginBottom: 8 }}>
                  Add Product from Product Catalogue 2.0
                </label>
                <input
                  type="text"
                  placeholder="Search product by ID, Name, Collection, Category..."
                  value={productPickQuery}
                  onChange={(e) => setProductPickQuery(e.target.value)}
                  style={{ ...modalInputStyle, background: "#FFFFFF" }}
                />
                {matchingPickerProducts.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                      marginTop: 10,
                    }}
                  >
                    {matchingPickerProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleAddProductToDoc(p)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          background: "#FFFFFF",
                          border: "1px solid #D1D5DB",
                          borderRadius: 6,
                          padding: "5px 10px",
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: "#1F2937",
                          cursor: "pointer",
                        }}
                      >
                        <img
                          src={p.image || FALLBACK_IMG}
                          alt=""
                          style={{ width: 22, height: 22, borderRadius: 3, objectFit: "cover" }}
                        />
                        <span>+ {p.sku || p.id}</span>
                        {p.name && (
                          <span style={{ color: "#6B7280", fontWeight: 400 }}>
                            ({p.name.slice(0, 18)})
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Line Items Table */}
              <div style={{ border: "1px solid #E5E7EB", borderRadius: 6, overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                      <th style={{ padding: "10px 12px", textAlign: "left" }}>Product ID</th>
                      <th style={{ padding: "10px 12px", textAlign: "left" }}>Product Name</th>
                      <th style={{ padding: "10px 12px", textAlign: "center", width: 90 }}>Qty</th>
                      <th style={{ padding: "10px 12px", textAlign: "center", width: 120 }}>
                        Unit Price ({getCurrencySymbol(formCurrency)})
                      </th>
                      <th style={{ padding: "10px 12px", textAlign: "right", width: 120 }}>Total</th>
                      <th style={{ padding: "10px 10px", width: 44 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {formItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          style={{ padding: "24px", textAlign: "center", color: "#6B7280" }}
                        >
                          Click any product pill above to add line items.
                        </td>
                      </tr>
                    ) : (
                      formItems.map((it, idx) => (
                        <tr key={it.id} style={{ borderBottom: "1px solid #F3F4F6" }}>
                          <td style={{ padding: "10px 12px", fontWeight: 600 }}>{it.sku}</td>
                          <td style={{ padding: "10px 12px" }}>
                            <input
                              type="text"
                              value={it.name}
                              onChange={(e) =>
                                setFormItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, name: e.target.value } : row
                                  )
                                )
                              }
                              style={{ ...modalInputStyle, height: 34 }}
                            />
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <input
                              type="number"
                              min={1}
                              value={it.qty}
                              onChange={(e) =>
                                setFormItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, qty: Math.max(1, Number(e.target.value) || 1) }
                                      : row
                                  )
                                )
                              }
                              style={{ ...modalInputStyle, height: 34, textAlign: "center" }}
                            />
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={it.unitPrice}
                              onChange={(e) =>
                                setFormItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, unitPrice: Number(e.target.value) || 0 }
                                      : row
                                  )
                                )
                              }
                              style={{ ...modalInputStyle, height: 34, textAlign: "center" }}
                            />
                          </td>
                          <td
                            style={{
                              padding: "10px 12px",
                              textAlign: "right",
                              fontWeight: 700,
                            }}
                          >
                            {getCurrencySymbol(formCurrency)}
                            {(it.qty * it.unitPrice).toFixed(2)}
                          </td>
                          <td style={{ padding: "10px 8px", textAlign: "center" }}>
                            <button
                              type="button"
                              onClick={() =>
                                setFormItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              style={{
                                background: "transparent",
                                border: "none",
                                color: "#DC2626",
                                cursor: "pointer",
                                fontSize: 16,
                              }}
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Remarks + Grand Total */}
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 20,
                  marginTop: 16,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ flex: 1, minWidth: 240 }}>
                  <label style={modalLabelStyle}>Remarks / Terms (optional)</label>
                  <input
                    type="text"
                    placeholder="Delivery timeline, payment terms, notes..."
                    value={formRemarks}
                    onChange={(e) => setFormRemarks(e.target.value)}
                    style={modalInputStyle}
                  />
                </div>

                <div style={{ textAlign: "right", paddingTop: 14 }}>
                  <div style={{ fontSize: 12.5, color: "#6B7280" }}>Grand Total</div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "#0F172A" }}>
                    {getCurrencySymbol(formCurrency)}
                    {modalGrandTotal.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                borderTop: "1px solid #ECEEED",
                paddingTop: 16,
                marginTop: 18,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", gap: 8 }}>
                {formItems.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrintDocPdf}
                      style={outlineFooterBtnStyle}
                    >
                      Download / Print PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadDocExcel}
                      style={outlineFooterBtnStyle}
                    >
                      Download Excel
                    </button>
                  </>
                )}
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={outlineFooterBtnStyle}
                >
                  Cancel
                </button>
                {editingDocId && (
                  <button
                    type="button"
                    onClick={() => handleSaveDocument(true)}
                    style={{
                      ...outlineFooterBtnStyle,
                      borderColor: "#137963",
                      color: "#137963",
                    }}
                  >
                    Save as New Revision (R{formRevision + 1})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSaveDocument(false)}
                  style={{
                    background: "#0B1B2B",
                    color: "#FFFFFF",
                    border: "none",
                    borderRadius: 4,
                    padding: "10px 22px",
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {editingDocId ? "Save Changes" : "Create"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const thInnerPipeStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  borderRight: "1px solid #E5E7EB",
  paddingRight: 12,
};

const modalLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: "#374151",
  marginBottom: 6,
};

const modalInputStyle: React.CSSProperties = {
  width: "100%",
  height: 39,
  border: "1px solid #D1D5DB",
  borderRadius: 5,
  padding: "0 11px",
  fontSize: 13.5,
  color: "#111827",
  outline: "none",
  boxSizing: "border-box",
};

const outlineFooterBtnStyle: React.CSSProperties = {
  background: "#FFFFFF",
  color: "#1F2937",
  border: "1px solid #D1D5DB",
  borderRadius: 4,
  padding: "9px 16px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};
