import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { PurchaseItem } from "./ItemCreationPage";

interface PartyMeta {
  contactPerson?: string;
  emailId?: string;
  state?: string;
  city?: string;
  bankName?: string;
  branch?: string;
  accountNo?: string;
  gstin?: string;
}

interface PartyDetails extends PartyMeta {
  name: string;
  type: "Supplier" | "Vendor";
  address: string;
  contactNo: string;
}

interface LookupRow {
  id: string;
  category: string;
  name: string;
  in_charge?: string | null;
  location?: string | null;
  meta_json?: string | null;
  approval_status?: string | null;
}

interface PoLineItem {
  id: string;
  itemCode: string;
  imageUrl: string;
  subGroup: string;
  itemName: string;
  description: string;
  size: string;
  uom: string;
  qty: string;
  price: string;
  taxPercent: string;
  remarks: string;
}

interface SavedPurchaseOrder {
  id: string;
  poNo: string;
  poDate?: string;
  indentId: string;
  supplierType: string;
  supplierName: string;
  contactNo?: string;
  location?: string;
  issueLocation?: string;
  deliveryLocation?: string;
  partyDetails?: PartyDetails | null;
  deliveryDate?: string;
  items: PoLineItem[];
  grandTotal: number;
  remark?: string;
  madeBy?: string;
  approvedBy?: string;
  isAuthorized?: boolean;
  isApproved?: boolean;
  authorizedBy?: string;
  approvedByUser?: string;
  createdAt?: string;
}

interface ApprovedIndentOption {
  id: string;
  indentNo: string;
  department: string;
  requiredBy?: string;
  remarks?: string;
  items: Array<{
    itemCode?: string;
    itemDescription: string;
    specification?: string;
    uom?: string;
    requiredQty?: string;
    remarks?: string;
  }>;
}

function parseMeta(raw?: string | null): PartyMeta {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function createEmptyRow(): PoLineItem {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    itemCode: "",
    imageUrl: "",
    subGroup: "",
    itemName: "",
    description: "",
    size: "",
    uom: "",
    qty: "",
    price: "",
    taxPercent: "",
    remarks: "",
  };
}

function calcAmount(row: PoLineItem): number {
  return (Number(row.qty) || 0) * (Number(row.price) || 0);
}

function calcTaxAmount(row: PoLineItem): number {
  const amt = calcAmount(row);
  const tax = Number(row.taxPercent) || 0;
  return (amt * tax) / 100;
}

function calcNetAmount(row: PoLineItem): number {
  return calcAmount(row) + calcTaxAmount(row);
}

function getTodayIso(): string {
  return new Date().toISOString().split("T")[0];
}

function generateNextPoNo(existingPos: SavedPurchaseOrder[]): string {
  const now = new Date();
  const y = now.getFullYear() % 100;
  const fyStart = now.getMonth() >= 3 ? y : y - 1;
  const fyEnd = (fyStart + 1) % 100;
  const fy = `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;
  const prefix = `PO/${fy}/`;
  let maxSeq = 0;
  let foundMatch = false;
  for (const po of existingPos) {
    const raw = String(po.poNo || "").trim();
    if (raw.toUpperCase().startsWith(prefix)) {
      const suffix = raw.slice(prefix.length);
      const num = parseInt(suffix, 10);
      if (!Number.isNaN(num) && /^\d+$/.test(suffix)) {
        foundMatch = true;
        if (num > maxSeq) maxSeq = num;
      }
    }
  }
  const nextSeq = (foundMatch ? maxSeq : existingPos.length) + 1;
  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
}

function formatDateDdMmYyyy(iso?: string): string {
  if (!iso) {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}/${d.getFullYear()}`;
  }
  const clean = iso.includes("T") ? iso.split("T")[0] : iso;
  const parts = clean.split("-");
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return iso;
}

function numberToIndianWords(num: number): string {
  const n = Math.round(Number(num) || 0);
  if (n === 0) return "Zero Rupees Only";
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const twoDigits = (x: number): string => {
    if (x < 20) return ones[x];
    const t = Math.floor(x / 10);
    const o = x % 10;
    return `${tens[t]}${o ? ` ${ones[o]}` : ""}`;
  };

  const threeDigits = (x: number): string => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? `${ones[h]} Hundred` : ""}${h && rem ? " " : ""}${rem ? twoDigits(rem) : ""}`;
  };

  let rem = n;
  const parts: string[] = [];
  const crore = Math.floor(rem / 10000000);
  if (crore) {
    parts.push(`${twoDigits(crore)} Crore`);
    rem %= 10000000;
  }
  const lakh = Math.floor(rem / 100000);
  if (lakh) {
    parts.push(`${twoDigits(lakh)} Lakh`);
    rem %= 100000;
  }
  const thousand = Math.floor(rem / 1000);
  if (thousand) {
    parts.push(`${twoDigits(thousand)} Thousand`);
    rem %= 1000;
  }
  if (rem) {
    parts.push(threeDigits(rem));
  }
  return `${parts.join(" ").trim()} Rupees Only`;
}

function escapeHtml(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export default function PurchasePoCreationPage({
  mode = "create",
}: {
  mode?: "create" | "list";
}) {
  const isListMode = mode === "list";
  const navigate = useNavigate();
  const { id: routeEditId } = useParams<{ id?: string }>();
  const currentUser = useAuthStore((s) => s.user) as any;
  const defaultUserName =
    currentUser?.fullName || currentUser?.name || currentUser?.email || "";

  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [lookups, setLookups] = useState<LookupRow[]>([]);
  const [approvedIndents, setApprovedIndents] = useState<ApprovedIndentOption[]>([]);
  const [savedPos, setSavedPos] = useState<SavedPurchaseOrder[]>([]);

  const [saving, setSaving] = useState(false);
  const [busyWorkflowId, setBusyWorkflowId] = useState("");
  const [toast, setToast] = useState("");
  const [viewingPo, setViewingPo] = useState<SavedPurchaseOrder | null>(null);
  const [search, setSearch] = useState("");

  // PO Header
  const [editingId, setEditingId] = useState("");
  const [editingPoNo, setEditingPoNo] = useState("");
  const [poDate, setPoDate] = useState<string>(() => getTodayIso());
  const [poMode, setPoMode] = useState<"Fresh PO" | "Against Indent">("Fresh PO");
  const [selectedIndentId, setSelectedIndentId] = useState("");
  const [partyType, setPartyType] = useState<"Supplier" | "Vendor">("Supplier");
  const [partyName, setPartyName] = useState("");
  const [deliveryDate, setDeliveryDate] = useState<string>(() => getTodayIso());
  const [factoryOptions, setFactoryOptions] = useState<string[]>([]);
  const [issueLocation, setIssueLocation] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState("");

  const displayPoNo = useMemo(
    () => (editingId ? editingPoNo : generateNextPoNo(savedPos)),
    [editingId, editingPoNo, savedPos]
  );

  // Line Items
  const [rows, setRows] = useState<PoLineItem[]>(() => [createEmptyRow()]);

  // Bottom Sign-off (Made By defaults to logged-in user, editable)
  const [madeBy, setMadeBy] = useState(defaultUserName);
  const [approvedBy, setApprovedBy] = useState("");

  useEffect(() => {
    if (defaultUserName && !madeBy) {
      setMadeBy(defaultUserName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultUserName]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadMasterData = async () => {
    const [itemsRes, lookupsRes, indentsRes, posRes, factoriesRes] = await Promise.all([
      axiosInstance.get("/purchase/items").catch(() => ({ data: { data: [] } })),
      axiosInstance.get("/purchase/lookups").catch(() => ({ data: { data: [] } })),
      axiosInstance.get("/purchase/indents").catch(() => ({ data: { data: [] } })),
      axiosInstance.get("/purchase/purchase-orders").catch(() => ({ data: { data: [] } })),
      axiosInstance.get("/factories").catch(() => ({ data: { data: [] } })),
    ]);

    setPurchaseItems(Array.isArray(itemsRes.data?.data) ? itemsRes.data.data : []);
    setLookups(Array.isArray(lookupsRes.data?.data) ? lookupsRes.data.data : []);
    const allFactories = Array.isArray(factoriesRes.data?.data) ? factoriesRes.data.data : [];
    const activeFactories = Array.from(
      new Set<string>(
        allFactories
          .filter((f: any) => String(f.status || "active").toLowerCase() === "active")
          .map((f: any) => String(f.name || "").trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));
    setFactoryOptions(activeFactories);
    const allIndents = Array.isArray(indentsRes.data?.data) ? indentsRes.data.data : [];
    setApprovedIndents(allIndents.filter((i: any) => i.approvalStatus === "Approved"));
    const fetchedPos: SavedPurchaseOrder[] = Array.isArray(posRes.data?.data) ? posRes.data.data : [];
    setSavedPos(fetchedPos);

    if (!isListMode && routeEditId) {
      const target = fetchedPos.find((p) => p.id === routeEditId);
      if (target) {
        setEditingId(target.id);
        setEditingPoNo(target.poNo || "");
        setPoDate(
          target.poDate ||
            (target.createdAt ? String(target.createdAt).split("T")[0] : getTodayIso())
        );
        setPoMode(target.indentId ? "Against Indent" : "Fresh PO");
        setSelectedIndentId(target.indentId || "");
        setPartyType(target.supplierType === "Vendor" ? "Vendor" : "Supplier");
        setPartyName(target.supplierName || "");
        setDeliveryDate(target.deliveryDate || getTodayIso());
        setIssueLocation(target.issueLocation || "");
        setDeliveryLocation(target.deliveryLocation || "");
        const mappedRows: PoLineItem[] = (Array.isArray(target.items) ? target.items : []).map((it) => ({
          id: it.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          itemCode: it.itemCode || "",
          imageUrl: it.imageUrl || "",
          subGroup: it.subGroup || "",
          itemName: it.itemName || "",
          description: it.description || "",
          size: it.size || "",
          uom: it.uom || "",
          qty: it.qty !== undefined && it.qty !== null ? String(it.qty) : "",
          price: it.price !== undefined && it.price !== null ? String(it.price) : "",
          taxPercent: it.taxPercent !== undefined && it.taxPercent !== null ? String(it.taxPercent) : "",
          remarks: it.remarks || "",
        }));
        setRows(mappedRows.length > 0 ? mappedRows : [createEmptyRow()]);
        setMadeBy(target.madeBy || defaultUserName);
        setApprovedBy(target.approvedBy || "");
      }
    }
  };

  const refreshLookups = async () => {
    try {
      const lookupsRes = await axiosInstance.get("/purchase/lookups");
      setLookups(Array.isArray(lookupsRes.data?.data) ? lookupsRes.data.data : []);
    } catch {
      // Keep existing lookups on transient failure
    }
  };

  useEffect(() => {
    loadMasterData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeEditId, isListMode]);

  useEffect(() => {
    if (isListMode) return;
    const onFocus = () => {
      refreshLookups();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [isListMode]);

  const unapprovedSupplierCount = useMemo(
    () =>
      lookups.filter(
        (l) =>
          l.category === "supplier" &&
          String(l.approval_status || "").trim() !== "Approved"
      ).length,
    [lookups]
  );

  const unapprovedVendorCount = useMemo(
    () =>
      lookups.filter(
        (l) =>
          l.category === "vendor" &&
          String(l.approval_status || "").trim() !== "Approved"
      ).length,
    [lookups]
  );

  const storeLocationRecords = useMemo(
    () => lookups.filter((l) => l.category === "store_location"),
    [lookups]
  );

  const locationOptions = useMemo(() => {
    const set = new Set<string>(["SEZ"]);
    factoryOptions.forEach((n) => {
      if (n.trim()) set.add(n.trim());
    });
    storeLocationRecords.forEach((s) => {
      if (s.name?.trim()) set.add(s.name.trim());
    });
    savedPos.forEach((po) => {
      if (po.issueLocation?.trim()) set.add(po.issueLocation.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [factoryOptions, storeLocationRecords, savedPos]);

  const deliveryLocationOptions = useMemo(() => {
    const set = new Set<string>(["PA 012-004 Handicraft Zone, Mahindra World City, SEZ"]);
    storeLocationRecords.forEach((s) => {
      if (s.location?.trim()) set.add(s.location.trim());
    });
    savedPos.forEach((po) => {
      if (po.deliveryLocation?.trim()) set.add(po.deliveryLocation.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [storeLocationRecords, savedPos]);

  const handleLocationChange = (val: string) => {
    setIssueLocation(val);
    const trimmed = val.trim().toLowerCase();
    const matchedStore = storeLocationRecords.find(
      (s) => s.name?.trim().toLowerCase() === trimmed && s.location?.trim()
    );
    if (matchedStore?.location?.trim()) {
      setDeliveryLocation(matchedStore.location.trim());
    } else if (trimmed === "sez" && !deliveryLocation.trim()) {
      setDeliveryLocation("PA 012-004 Handicraft Zone, Mahindra World City, SEZ");
    }
  };

  const supplierRecords = useMemo(
    () =>
      lookups.filter(
        (l) =>
          l.category === "supplier" &&
          String(l.approval_status || "").trim() === "Approved"
      ),
    [lookups]
  );

  const vendorRecords = useMemo(
    () =>
      lookups.filter(
        (l) =>
          l.category === "vendor" &&
          String(l.approval_status || "").trim() === "Approved"
      ),
    [lookups]
  );

  const supplierOptions = useMemo(
    () =>
      Array.from(new Set(supplierRecords.map((r) => r.name))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [supplierRecords]
  );

  const vendorOptions = useMemo(
    () =>
      Array.from(new Set(vendorRecords.map((r) => r.name))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [vendorRecords]
  );

  const activePartyDetails = useMemo<PartyDetails | null>(() => {
    const cleanName = partyName.trim();
    if (!cleanName) return null;
    const poolList = partyType === "Vendor" ? vendorRecords : supplierRecords;
    const rec = poolList.find((r) => r.name === cleanName);
    const m = parseMeta(rec?.meta_json);
    return {
      type: partyType,
      name: cleanName,
      address: rec?.location || "",
      contactNo: rec?.in_charge || "",
      ...m,
    };
  }, [partyType, partyName, supplierRecords, vendorRecords]);

  // Pick the latest PO's price for a given Item Code / Material Name (fallback to Item Creation price)
  const getLatestPoPrice = (itemCode?: string | null, itemName?: string | null): string => {
    const codeNorm = String(itemCode || "").trim().toLowerCase();
    const nameNorm = String(itemName || "").trim().toLowerCase();

    for (const po of savedPos) {
      const poItems = Array.isArray(po.items) ? po.items : [];
      for (const it of poItems) {
        const itCode = String(it.itemCode || "").trim().toLowerCase();
        const itName = String(it.itemName || (it as any).materialName || "").trim().toLowerCase();
        const matched =
          (codeNorm && itCode && codeNorm === itCode) ||
          (nameNorm && itName && nameNorm === itName);
        if (matched) {
          const rawPrice = it.price !== undefined && it.price !== "" ? it.price : (it as any).rate;
          if (rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== "") {
            return String(rawPrice);
          }
        }
      }
    }

    const masterItem = purchaseItems.find(
      (p) =>
        (codeNorm && String(p.item_code || "").trim().toLowerCase() === codeNorm) ||
        (nameNorm && String(p.material_name || "").trim().toLowerCase() === nameNorm)
    );
    if (masterItem) {
      if (masterItem.purchase_price !== null && masterItem.purchase_price !== undefined) {
        return String(masterItem.purchase_price);
      }
      if (masterItem.price !== null && masterItem.price !== undefined) {
        return String(masterItem.price);
      }
    }
    return "";
  };

  const handleSelectItemCode = (rowId: string, code: string) => {
    const matched = purchaseItems.find(
      (it) => String(it.item_code || "").trim() === code.trim()
    );
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        if (!matched) {
          return { ...row, itemCode: code };
        }
        const latestPrice = getLatestPoPrice(matched.item_code, matched.material_name);
        return {
          ...row,
          itemCode: matched.item_code || code,
          imageUrl: matched.image_url || "",
          subGroup: matched.sub_group_name || "",
          itemName: matched.material_name || "",
          description: matched.description || "",
          size: matched.size || "",
          uom: matched.billing_unit || matched.stock_unit || matched.packaging_unit || "",
          price: latestPrice,
          taxPercent:
            matched.gst_percent !== null && matched.gst_percent !== undefined
              ? String(matched.gst_percent)
              : row.taxPercent,
        };
      })
    );
  };

  const handleLoadApprovedIndent = (indentId: string) => {
    setSelectedIndentId(indentId);
    const found = approvedIndents.find((i) => i.id === indentId);
    if (!found) {
      setRows([createEmptyRow()]);
      return;
    }
    if (found.requiredBy) setDeliveryDate(found.requiredBy);

    const mapped: PoLineItem[] = (found.items || []).map((it) => {
      const matched = purchaseItems.find(
        (p) =>
          (it.itemCode && String(p.item_code || "").trim() === String(it.itemCode).trim()) ||
          String(p.material_name || "").trim().toLowerCase() ===
            String(it.itemDescription || "").trim().toLowerCase()
      );
      const code = matched?.item_code || it.itemCode || "";
      const name = matched?.material_name || it.itemDescription || "";
      const latestPrice = getLatestPoPrice(code, name);

      return {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        itemCode: code,
        imageUrl: matched?.image_url || "",
        subGroup: matched?.sub_group_name || "",
        itemName: name,
        description: it.specification || matched?.description || "",
        size: matched?.size || "",
        uom: it.uom || matched?.billing_unit || matched?.stock_unit || "",
        qty: it.requiredQty || "",
        price: latestPrice,
        taxPercent:
          matched?.gst_percent !== null && matched?.gst_percent !== undefined
            ? String(matched.gst_percent)
            : "",
        remarks: it.remarks || "",
      };
    });

    setRows(mapped.length > 0 ? mapped : [createEmptyRow()]);
    showToast(`Loaded ${mapped.length} item(s) from Indent ${found.indentNo}`);
  };

  const updateRowField = (rowId: string, field: keyof PoLineItem, val: string) => {
    setRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, [field]: val } : row))
    );
  };

  const addRow = () => setRows((prev) => [...prev, createEmptyRow()]);

  const removeRow = (rowId: string) => {
    setRows((prev) => (prev.length <= 1 ? [createEmptyRow()] : prev.filter((r) => r.id !== rowId)));
  };

  const totalQty = useMemo(
    () => rows.reduce((sum, r) => sum + (Number(r.qty) || 0), 0),
    [rows]
  );

  const totalAmount = useMemo(
    () => rows.reduce((sum, r) => sum + calcAmount(r), 0),
    [rows]
  );

  const grandNetAmount = useMemo(
    () => rows.reduce((sum, r) => sum + calcNetAmount(r), 0),
    [rows]
  );

  const handleSave = async () => {
    if (!activePartyDetails) {
      alert("Please select Supplier Name or Vendor Name.");
      return;
    }

    const filledRows = rows.filter(
      (r) => r.itemCode.trim() || r.itemName.trim() || (Number(r.qty) || 0) > 0
    );
    if (filledRows.length === 0) {
      alert("Please select at least one item before saving the Purchase Order.");
      return;
    }

    setSaving(true);
    try {
      const payloadItems = filledRows.map((r) => ({
        ...r,
        amount: Number(calcAmount(r).toFixed(2)),
        netAmount: Number(calcNetAmount(r).toFixed(2)),
      }));

      const res = await axiosInstance.post("/purchase/purchase-orders", {
        id: editingId || undefined,
        poNo: displayPoNo,
        poDate: poDate || getTodayIso(),
        indentId: poMode === "Against Indent" ? selectedIndentId || undefined : undefined,
        supplierType: partyType,
        supplierName: activePartyDetails.name,
        contactNo: activePartyDetails.contactNo || "",
        location: activePartyDetails.address || "",
        issueLocation: issueLocation.trim(),
        deliveryLocation: deliveryLocation.trim(),
        deliveryDate: deliveryDate || "",
        partyDetails: activePartyDetails,
        items: payloadItems,
        grandTotal: Number(grandNetAmount.toFixed(2)),
        madeBy: madeBy.trim() || defaultUserName,
        approvedBy: approvedBy.trim(),
      });

      const saved: SavedPurchaseOrder = res.data?.data;
      showToast(
        editingId
          ? `Purchase Order ${saved?.poNo || editingPoNo} updated!`
          : `Purchase Order ${saved?.poNo || displayPoNo} saved! Authorize & Approve in List of PO to print/download.`
      );

      if (editingId) {
        setTimeout(() => navigate("/admin/purchase/list-po"), 450);
        return;
      }

      // Reset form for next PO and reload saved POs so latest prices & PO number update immediately
      setEditingId("");
      setEditingPoNo("");
      setPoDate(getTodayIso());
      setPoMode("Fresh PO");
      setSelectedIndentId("");
      setPartyType("Supplier");
      setPartyName("");
      setDeliveryDate(getTodayIso());
      setIssueLocation("");
      setDeliveryLocation("");
      setRows([createEmptyRow()]);
      setMadeBy(defaultUserName);
      setApprovedBy("");
      await loadMasterData();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save Purchase Order.");
    } finally {
      setSaving(false);
    }
  };

  const resolvePartyForPo = (po: SavedPurchaseOrder): PartyDetails => {
    if (po.partyDetails) return po.partyDetails;
    const targetCategory = po.supplierType === "Vendor" ? "vendor" : "supplier";
    const poolList = po.supplierType === "Vendor" ? vendorRecords : supplierRecords;
    const rec =
      poolList.find((r) => r.name === po.supplierName) ||
      lookups.find((r) => r.category === targetCategory && r.name === po.supplierName);
    const m = parseMeta(rec?.meta_json);
    return {
      type: po.supplierType === "Vendor" ? "Vendor" : "Supplier",
      name: po.supplierName || "",
      address: rec?.location || po.location || "",
      contactNo: rec?.in_charge || po.contactNo || "",
      ...m,
    };
  };

  const handlePrintPo = (po: SavedPurchaseOrder) => {
    const party = resolvePartyForPo(po);
    const poItems = Array.isArray(po.items) ? po.items : [];
    const sumQty = poItems.reduce((s, r) => s + (Number(r.qty) || 0), 0);
    const sumAmt = poItems.reduce((s, r) => s + calcAmount(r), 0);
    const sumTax = poItems.reduce((s, r) => s + calcTaxAmount(r), 0);
    const sumNet = poItems.reduce((s, r) => s + calcNetAmount(r), 0);
    const sgst = sumTax / 2;
    const cgst = sumTax / 2;
    const logoUrl = `${window.location.origin}/logo.jpg`;

    const rowsHtml = poItems
      .map((r, i) => {
        const amt = calcAmount(r);
        const taxAmt = calcTaxAmount(r);
        const net = amt + taxAmt;
        const desc = [r.itemName, r.description].filter(Boolean).join(" / ");
        return `
          <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td style="text-align:center;">${
              r.imageUrl ? `<img src="${r.imageUrl}" style="width:36px;height:36px;object-fit:cover;" />` : ""
            }</td>
            <td style="text-align:center;">${escapeHtml(r.subGroup)}</td>
            <td>${escapeHtml(desc)}</td>
            <td style="text-align:center;">${escapeHtml(r.itemCode)}</td>
            <td style="text-align:center;">${escapeHtml(r.size)}</td>
            <td style="text-align:center;">${escapeHtml(r.uom)}</td>
            <td style="text-align:right;">${(Number(r.qty) || 0).toFixed(3)}</td>
            <td style="text-align:right;">${(Number(r.price) || 0).toFixed(2)}</td>
            <td style="text-align:right;">${amt.toFixed(2)}</td>
            <td style="text-align:right;">${taxAmt.toFixed(2)}</td>
            <td style="text-align:right;">${net.toFixed(2)}</td>
            <td>${escapeHtml(r.remarks)}</td>
          </tr>
        `;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Purchase Order - ${escapeHtml(po.poNo)}</title>
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; color: #111; }
    body { margin: 0; padding: 8px; background: #fff; }
    .sheet { border: 1.5px solid #111; width: 100%; min-height: 1020px; display: flex; flex-direction: column; font-size: 11px; }
    .top { display: flex; border-bottom: 1.5px solid #111; }
    .top-left { width: 42%; border-right: 1.5px solid #111; padding: 8px 10px; }
    .top-right { width: 58%; display: flex; flex-direction: column; }
    .date-strip { display: flex; border-bottom: 1px solid #111; }
    .date-strip div { flex: 1; padding: 5px 8px; font-weight: 700; border-right: 1px solid #111; }
    .date-strip div:last-child { border-right: none; }
    .party-box { padding: 8px 10px; flex: 1; border-bottom: 1px solid #111; line-height: 1.45; }
    .party-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 12px; margin-top: 6px; }
    .loc-box { padding: 5px 10px; line-height: 1.5; }
    .intro { padding: 6px 10px; border-bottom: 1.5px solid #111; font-size: 10.5px; }
    .items-wrap { flex: 1; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th { background: #E2E8F0; border-bottom: 1.5px solid #111; border-right: 1px solid #111; padding: 5px 4px; font-weight: 700; text-align: center; }
    td { border-bottom: 1px solid #111; border-right: 1px solid #111; padding: 5px 4px; vertical-align: top; }
    th:last-child, td:last-child { border-right: none; }
    .totals-strip { border-top: 1.5px solid #111; border-bottom: 1.5px solid #111; }
    .bottom { display: flex; border-bottom: 1.5px solid #111; }
    .bottom-left { width: 65%; border-right: 1.5px solid #111; padding: 8px 10px; display: flex; flex-direction: column; gap: 8px; }
    .bottom-right { width: 35%; padding: 8px 10px; }
    .sum-row { display: flex; justify-content: space-between; padding: 2px 0; font-weight: 700; }
    .sign-bar { padding: 10px 12px 12px; }
    .sign-top { text-align: right; font-weight: 700; margin-bottom: 24px; }
    .sign-cols { display: flex; justify-content: space-between; font-weight: 700; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div class="top-left">
        <img src="${logoUrl}" alt="Laxmi Ideal Interiors" style="height:40px;object-fit:contain;margin-bottom:4px;" onerror="this.style.display='none'" />
        <div style="font-weight:800;font-size:12px;">LAXMI IDEAL INTERIORS</div>
        <div style="font-size:10px;line-height:1.35;margin-top:2px;">
          PA 012-004, HANDICRAFT ZONE, MAHINDRA WORLD CITY SEZ,<br/>
          VILL. KALWARA, AJMER ROAD<br/>
          Rajasthan JAIPUR 302037
        </div>
        <div style="margin-top:6px;line-height:1.45;">
          <div><strong>State :</strong> Rajasthan &nbsp;&nbsp; 08</div>
          <div><strong>PAN :</strong> AADFL5515C</div>
          <div><strong>GST NO :</strong> 08AADFL5515C1ZO</div>
        </div>
      </div>
      <div class="top-right">
        <div class="date-strip">
          <div>PO No : ${escapeHtml(po.poNo)}</div>
          <div>PO Date : ${escapeHtml(formatDateDdMmYyyy(po.poDate || po.createdAt))}</div>
          <div>Delivery Date : ${escapeHtml(po.deliveryDate ? formatDateDdMmYyyy(po.deliveryDate) : "—")}</div>
        </div>
        <div class="party-box">
          <div><strong>${escapeHtml(party.type)} :- ${escapeHtml(party.name)}</strong></div>
          <div>${escapeHtml(party.address || "—")}</div>
          <div class="party-grid">
            <div><strong>Cont. Person :</strong> ${escapeHtml(party.contactPerson || "—")}</div>
            <div><strong>Email Id :</strong> ${escapeHtml(party.emailId || "—")}</div>
            <div><strong>Contact No :</strong> ${escapeHtml(party.contactNo || "—")}</div>
            <div><strong>City :</strong> ${escapeHtml(party.city || "—")}</div>
            <div><strong>State :</strong> ${escapeHtml(party.state || "—")}</div>
            <div><strong>Branch :</strong> ${escapeHtml(party.branch || "—")}</div>
            <div><strong>Bank Name :</strong> ${escapeHtml(party.bankName || "—")}</div>
            <div><strong>GSTIN/UIN :</strong> ${escapeHtml(party.gstin || "—")}</div>
            <div><strong>Account No. :</strong> ${escapeHtml(party.accountNo || "—")}</div>
          </div>
        </div>
        <div class="loc-box">
          <div><strong>Location :</strong> ${escapeHtml(po.issueLocation || "—")}</div>
          <div><strong>Deliver To :</strong> ${escapeHtml(po.deliveryLocation || "—")}</div>
        </div>
      </div>
    </div>

    <div class="intro">
      We are pleased to place an order for supply of the material as per desired specifications and quantity as given below. Kindly ensure the supply of material on time.
    </div>

    <div class="items-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:4%;">S.No</th>
            <th style="width:7%;">Image</th>
            <th style="width:9%;">Mat S. Group</th>
            <th style="width:20%;">Description of Goods</th>
            <th style="width:8%;">Order/ItemCd</th>
            <th style="width:8%;">Size</th>
            <th style="width:5%;">P.Unit</th>
            <th style="width:7%;">Qty</th>
            <th style="width:7%;">Rate</th>
            <th style="width:7%;">Amount</th>
            <th style="width:5%;">Tax</th>
            <th style="width:7%;">Net Amt.</th>
            <th style="width:6%;">Comment</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>

    <table class="totals-strip">
      <tr>
        <td style="width:61%;text-align:center;font-weight:800;">Total</td>
        <td style="width:7%;text-align:right;font-weight:800;">${sumQty.toFixed(3)}</td>
        <td style="width:7%;"></td>
        <td style="width:7%;text-align:right;font-weight:800;">${sumAmt.toFixed(2)}</td>
        <td style="width:5%;text-align:right;font-weight:800;">${sumTax.toFixed(2)}</td>
        <td style="width:7%;text-align:right;font-weight:800;">${sumNet.toFixed(2)}</td>
        <td style="width:6%;"></td>
      </tr>
    </table>

    <div class="bottom">
      <div class="bottom-left">
        <div><strong>Remark :</strong> ${escapeHtml(po.remark || "—")}</div>
        <div style="border-top:1px solid #111;padding-top:6px;">
          <div>Amount Chargeable (in words) :</div>
          <div style="font-weight:800;margin-top:4px;">${escapeHtml(numberToIndianWords(sumNet))}</div>
        </div>
        <div style="font-size:10px;line-height:1.4;margin-top:auto;">
          <div style="text-decoration:underline;font-weight:700;">Declaration</div>
          <div>1. We declare that this Purchase Order shows the actual price of the goods described and that all particulars are true and correct.</div>
          <div>2. Subject to JAIPUR Jurisdiction.</div>
          <div>3. Goods Without PO. NO. will not be accepted.</div>
        </div>
      </div>
      <div class="bottom-right">
        <div class="sum-row"><span>Total Amount :</span><span>${sumAmt.toFixed(2)}</span></div>
        <div class="sum-row"><span>SGST :</span><span>${sgst.toFixed(2)}</span></div>
        <div class="sum-row"><span>CGST :</span><span>${cgst.toFixed(2)}</span></div>
        <div class="sum-row"><span>Cartage :</span><span>0.00</span></div>
        <div class="sum-row"><span>Loading :</span><span>0.00</span></div>
        <div class="sum-row" style="border-top:1px solid #111;padding-top:4px;margin-top:4px;"><span>Net Amount :</span><span>${sumNet.toFixed(2)}</span></div>
      </div>
    </div>

    <div class="sign-bar">
      <div class="sign-top">For LAXMI IDEAL INTERIORS</div>
      <div class="sign-cols">
        <div>Made By : ${escapeHtml(po.madeBy || "")}</div>
        <div>Approved By : ${escapeHtml(po.isApproved ? po.approvedBy || po.approvedByUser || "" : "")}</div>
        <div>Authorised Signatory</div>
      </div>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const w = window.open("", "_blank", "width=950,height=1050");
    if (!w) {
      alert("Popup blocked. Please allow popups to print.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const filteredPos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return savedPos;
    return savedPos.filter((po) => {
      const itemsText = (Array.isArray(po.items) ? po.items : [])
        .map((it) => `${it.itemCode || ""} ${it.itemName || ""}`)
        .join(" ");
      return [
        po.poNo,
        po.supplierName,
        po.supplierType,
        po.madeBy,
        po.approvedBy,
        itemsText,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [savedPos, search]);

  const handleDeletePo = async (po: SavedPurchaseOrder) => {
    if (!window.confirm(`Delete Purchase Order "${po.poNo}"?`)) return;
    try {
      await axiosInstance.delete(`/purchase/purchase-orders/${encodeURIComponent(po.id)}`);
      showToast(`Deleted ${po.poNo}`);
      await loadMasterData();
    } catch {
      alert("Failed to delete Purchase Order.");
    }
  };

  const handleWorkflowAction = async (po: SavedPurchaseOrder, action: "authorize" | "approve") => {
    if (action === "approve" && !po.isAuthorized) return;
    setBusyWorkflowId(`${po.id}:${action}`);
    try {
      const res = await axiosInstance.patch(
        `/purchase/purchase-orders/${encodeURIComponent(po.id)}/workflow`,
        { action, actorName: defaultUserName }
      );
      const updated: SavedPurchaseOrder | null = res.data?.data || null;
      if (updated) {
        setSavedPos((prev) => prev.map((item) => (item.id === po.id ? updated : item)));
        if (viewingPo?.id === po.id) setViewingPo(updated);
      } else {
        await loadMasterData();
      }
      showToast(
        action === "authorize"
          ? `${po.poNo} authorized! You can now approve it.`
          : `${po.poNo} approved! Print / Download is now unlocked.`
      );
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || `Failed to ${action} Purchase Order.`);
    } finally {
      setBusyWorkflowId("");
    }
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "20px 24px 60px",
        maxWidth: 1580,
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
            zIndex: 1300,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "10px 18px",
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.22)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "20px 24px 26px",
          boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
        }}
      >
        {/* Heading */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingBottom: 14,
            marginBottom: 16,
            borderBottom: "1px solid #E2E8F0",
          }}
        >
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "#0F172A" }}>
            {isListMode
              ? `List of PO (${filteredPos.length})`
              : editingId
              ? `Edit Purchase Order — ${editingPoNo}`
              : "Purchase Order"}
          </h1>

          {isListMode && (
            <button
              type="button"
              onClick={loadMasterData}
              style={{
                height: 34,
                padding: "0 14px",
                borderRadius: 7,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#334155",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ↻ Refresh
            </button>
          )}
        </div>

        {isListMode ? (
          <>
            <div style={{ marginBottom: 14 }}>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PO No., Supplier / Vendor, Item Code, Item Name, Made By..."
                style={{
                  ...fieldStyle,
                  maxWidth: 460,
                }}
              />
            </div>

            <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 10 }}>
              <table
                data-no-enhance="true"
                style={{ width: "100%", borderCollapse: "collapse", minWidth: 1040, fontSize: 13 }}
              >
                <thead>
                  <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                    <th style={thStyle}>PO No.</th>
                    <th style={thStyle}>PO Date</th>
                    <th style={thStyle}>Delivery Date</th>
                    <th style={thStyle}>Type</th>
                    <th style={thStyle}>Supplier / Vendor</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Items</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Net Amount</th>
                    <th style={thStyle}>Made By</th>
                    <th style={thStyle}>Approved By</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Actions</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Authorize</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Approve</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Print / Download</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPos.length === 0 ? (
                    <tr>
                      <td colSpan={13} style={{ padding: 34, textAlign: "center", color: "#64748B" }}>
                        No Purchase Orders created yet.
                      </td>
                    </tr>
                  ) : (
                    filteredPos.map((po) => {
                      const isAuth = Boolean(po.isAuthorized);
                      const isApp = Boolean(po.isApproved);
                      const authBusy = busyWorkflowId === `${po.id}:authorize`;
                      const appBusy = busyWorkflowId === `${po.id}:approve`;

                      return (
                        <tr key={po.id} style={{ borderBottom: "1px solid #E2E8F0" }}>
                          <td style={{ padding: "10px 12px", fontWeight: 700, whiteSpace: "nowrap" }}>
                            {po.poNo}
                          </td>
                          <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                            {formatDateDdMmYyyy(po.poDate || po.createdAt)}
                          </td>
                          <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                            {po.deliveryDate ? formatDateDdMmYyyy(po.deliveryDate) : "—"}
                          </td>
                          <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                padding: "3px 8px",
                                borderRadius: 999,
                                fontSize: 11.5,
                                fontWeight: 700,
                                background: po.indentId ? "#F0FDFA" : "#F1F5F9",
                                color: po.indentId ? "#0F766E" : "#334155",
                              }}
                            >
                              {po.indentId ? "Against Indent" : "Fresh PO"}
                            </span>
                          </td>
                          <td style={{ padding: "10px 12px", fontWeight: 600 }}>
                            {po.supplierName}{" "}
                            <span style={{ fontSize: 11, color: "#64748B" }}>({po.supplierType})</span>
                          </td>
                          <td style={{ padding: "10px 12px", textAlign: "center", fontWeight: 700 }}>
                            {po.items?.length || 0}
                          </td>
                          <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 700 }}>
                            {Number(po.grandTotal || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: "10px 12px" }}>{po.madeBy || "—"}</td>
                          <td style={{ padding: "10px 12px" }}>
                            {po.isApproved ? po.approvedBy || po.approvedByUser || "—" : "—"}
                          </td>

                          {/* Actions: View, Edit, Delete */}
                          <td style={{ padding: "10px 12px", textAlign: "center", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => setViewingPo(po)}
                                style={{
                                  padding: "4px 10px",
                                  borderRadius: 6,
                                  border: "1px solid #93C5FD",
                                  background: "#EFF6FF",
                                  color: "#1D4ED8",
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}
                              >
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/admin/purchase/po-creation/${encodeURIComponent(po.id)}`)
                                }
                                style={{
                                  padding: "4px 10px",
                                  borderRadius: 6,
                                  border: "1px solid #CBD5E1",
                                  background: "#F8FAFC",
                                  color: "#0F172A",
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePo(po)}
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
                                Delete
                              </button>
                            </div>
                          </td>

                          {/* Authorize */}
                          <td style={{ padding: "10px 12px", textAlign: "center", whiteSpace: "nowrap" }}>
                            {isAuth ? (
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "4px 10px",
                                  borderRadius: 999,
                                  background: "#DCFCE7",
                                  border: "1px solid #86EFAC",
                                  color: "#166534",
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                }}
                              >
                                ✓ Authorized
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={authBusy}
                                onClick={() => handleWorkflowAction(po, "authorize")}
                                style={{
                                  padding: "5px 12px",
                                  borderRadius: 6,
                                  border: "none",
                                  background: authBusy ? "#94A3B8" : "#2563EB",
                                  color: "#FFFFFF",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: authBusy ? "not-allowed" : "pointer",
                                }}
                              >
                                {authBusy ? "..." : "Authorize"}
                              </button>
                            )}
                          </td>

                          {/* Approve (locked until Authorized) */}
                          <td style={{ padding: "10px 12px", textAlign: "center", whiteSpace: "nowrap" }}>
                            {isApp ? (
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "4px 10px",
                                  borderRadius: 999,
                                  background: "#DCFCE7",
                                  border: "1px solid #86EFAC",
                                  color: "#166534",
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                }}
                              >
                                ✓ Approved
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={!isAuth || appBusy}
                                onClick={() => handleWorkflowAction(po, "approve")}
                                title={
                                  isAuth
                                    ? "Approve Purchase Order"
                                    : "Locked: Authorize this PO first"
                                }
                                style={{
                                  padding: "5px 12px",
                                  borderRadius: 6,
                                  border: isAuth ? "none" : "1px solid #CBD5E1",
                                  background: !isAuth
                                    ? "#F1F5F9"
                                    : appBusy
                                    ? "#94A3B8"
                                    : "#059669",
                                  color: isAuth ? "#FFFFFF" : "#94A3B8",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: !isAuth || appBusy ? "not-allowed" : "pointer",
                                }}
                              >
                                {!isAuth ? "🔒 Approve" : appBusy ? "..." : "Approve"}
                              </button>
                            )}
                          </td>

                          {/* Print / Download (ONLY visible once Approved) */}
                          <td style={{ padding: "10px 12px", textAlign: "center", whiteSpace: "nowrap" }}>
                            {isApp ? (
                              <button
                                type="button"
                                onClick={() => handlePrintPo(po)}
                                style={{
                                  padding: "5px 12px",
                                  borderRadius: 6,
                                  border: "1px solid #0F766E",
                                  background: "#F0FDFA",
                                  color: "#0F766E",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                Print / Download
                              </button>
                            ) : (
                              <span style={{ fontSize: 11.5, color: "#94A3B8", fontWeight: 600 }}>
                                Pending Approval
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            {/* Top Bar: PO Number, PO Date, PO Type & Select Indent */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: 14,
                padding: "12px 14px",
                borderRadius: 8,
                background: "#F8FAFC",
                border: "1px solid #CBD5E1",
                marginBottom: 16,
                flexWrap: "wrap",
              }}
            >
              <div style={{ minWidth: 185 }}>
                <label style={miniLabelStyle}>PO Number</label>
                <input
                  type="text"
                  readOnly
                  value={displayPoNo}
                  style={{
                    ...fieldStyle,
                    fontFamily: "monospace",
                    fontWeight: 800,
                    background: "#EFF6FF",
                    borderColor: "#BFDBFE",
                    color: "#1E3A8A",
                  }}
                />
              </div>

              <div style={{ minWidth: 165 }}>
                <label style={miniLabelStyle}>PO Date</label>
                <input
                  type="date"
                  value={poDate}
                  onChange={(e) => setPoDate(e.target.value)}
                  style={{ ...fieldStyle, fontWeight: 600 }}
                />
              </div>

              <div style={{ minWidth: 185 }}>
                <label style={miniLabelStyle}>PO Type</label>
                <select
                  value={poMode}
                  onChange={(e) => {
                    const nextMode =
                      e.target.value === "Against Indent" ? "Against Indent" : "Fresh PO";
                    setPoMode(nextMode);
                    if (nextMode === "Fresh PO") {
                      setSelectedIndentId("");
                    }
                  }}
                  style={{ ...fieldStyle, fontWeight: 700 }}
                >
                  <option value="Fresh PO">Fresh PO</option>
                  <option value="Against Indent">Against Indent</option>
                </select>
              </div>

              {poMode === "Against Indent" && (
                <>
                  <div style={{ flex: 1, minWidth: 280, maxWidth: 460 }}>
                    <label style={miniLabelStyle}>
                      Select Indent <span style={{ color: "#DC2626" }}>*</span>
                    </label>
                    <div style={{ display: "flex", gap: 6 }}>
                      <select
                        value={selectedIndentId}
                        onChange={(e) => handleLoadApprovedIndent(e.target.value)}
                        style={{
                          ...fieldStyle,
                          flex: 1,
                          borderColor: selectedIndentId ? "#0F766E" : "#CBD5E1",
                          background: selectedIndentId ? "#F0FDFA" : "#FFFFFF",
                          fontWeight: selectedIndentId ? 700 : 500,
                        }}
                      >
                        <option value="">
                          {approvedIndents.length > 0
                            ? "-- Select Approved Indent Number --"
                            : "-- No Approved Indents Available --"}
                        </option>
                        {approvedIndents.map((ind) => (
                          <option key={ind.id} value={ind.id}>
                            {ind.indentNo} — {ind.department || "General"} ({ind.items?.length || 0}{" "}
                            items)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        title="Refresh Approved Indents"
                        onClick={loadMasterData}
                        style={{
                          height: 36,
                          padding: "0 10px",
                          borderRadius: 6,
                          border: "1px solid #CBD5E1",
                          background: "#FFFFFF",
                          color: "#334155",
                          fontSize: 13,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        ↻
                      </button>
                    </div>
                  </div>

                  {approvedIndents.length === 0 && (
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#B45309",
                        background: "#FEF3C7",
                        border: "1px solid #FDE68A",
                        padding: "7px 12px",
                        borderRadius: 6,
                      }}
                    >
                      Approve an Indent in <strong>List of Indent</strong> to select it here.
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Mutually Exclusive Supplier / Vendor Selection + Delivery Date */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(170px, 210px) minmax(240px, 380px) minmax(180px, 220px)",
                gap: 14,
                alignItems: "start",
                marginBottom: 14,
              }}
            >
              <div>
                <label style={miniLabelStyle}>Supplier / Vendor</label>
                <select
                  value={partyType}
                  onChange={(e) => {
                    const nextType = e.target.value === "Vendor" ? "Vendor" : "Supplier";
                    setPartyType(nextType);
                    setPartyName("");
                  }}
                  style={{ ...fieldStyle, fontWeight: 700 }}
                >
                  <option value="Supplier">Supplier</option>
                  <option value="Vendor">Vendor</option>
                </select>
              </div>

              <div>
                <label style={miniLabelStyle}>{partyType} Name</label>
                {(() => {
                  const activeOptions =
                    partyType === "Vendor" ? vendorOptions : supplierOptions;
                  const unapprovedCount =
                    partyType === "Vendor"
                      ? unapprovedVendorCount
                      : unapprovedSupplierCount;
                  const bpBase =
                    partyType === "Vendor"
                      ? "/admin/business-partner/vendors"
                      : "/admin/business-partner/suppliers";
                  return (
                    <>
                      <div style={{ display: "flex", gap: 6 }}>
                        <select
                          value={partyName}
                          onChange={(e) => setPartyName(e.target.value)}
                          style={{ ...fieldStyle, flex: 1 }}
                        >
                          <option value="">
                            {activeOptions.length > 0
                              ? `-- Select ${partyType} --`
                              : `-- No Approved ${partyType}s --`}
                          </option>
                          {activeOptions.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={refreshLookups}
                          title="Refresh from Business Partner Management"
                          style={{
                            height: 36,
                            padding: "0 10px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            background: "#FFFFFF",
                            color: "#334155",
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          ↻
                        </button>
                      </div>
                      {activeOptions.length === 0 && (
                        <div
                          style={{
                            fontSize: 11.5,
                            marginTop: 5,
                            color: "#64748B",
                            lineHeight: 1.4,
                          }}
                        >
                          {unapprovedCount > 0 ? (
                            <>
                              {unapprovedCount} {partyType.toLowerCase()}(s) pending approval —{" "}
                              <Link
                                to={`${bpBase}/list`}
                                style={{ color: "#2563EB", fontWeight: 600, textDecoration: "none" }}
                              >
                                Approve in Business Partner Management →
                              </Link>
                            </>
                          ) : (
                            <>
                              No {partyType.toLowerCase()}s created yet —{" "}
                              <Link
                                to={`${bpBase}/add`}
                                style={{ color: "#2563EB", fontWeight: 600, textDecoration: "none" }}
                              >
                                Add in Business Partner Management →
                              </Link>
                            </>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              <div>
                <label style={miniLabelStyle}>Delivery Date</label>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  style={fieldStyle}
                />
              </div>
            </div>

            {/* Location & Delivery Location */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(200px, 280px) minmax(280px, 560px)",
                gap: 14,
                alignItems: "start",
                marginBottom: activePartyDetails ? 10 : 18,
              }}
            >
              <div>
                <label style={miniLabelStyle}>Location</label>
                <input
                  type="text"
                  list="po-location-options"
                  value={issueLocation}
                  onChange={(e) => handleLocationChange(e.target.value)}
                  style={fieldStyle}
                />
                <datalist id="po-location-options">
                  {locationOptions.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </div>

              <div>
                <label style={miniLabelStyle}>Delivery Location</label>
                <input
                  type="text"
                  list="po-delivery-location-options"
                  value={deliveryLocation}
                  onChange={(e) => setDeliveryLocation(e.target.value)}
                  style={fieldStyle}
                />
                <datalist id="po-delivery-location-options">
                  {deliveryLocationOptions.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Auto-Fetched Master Details Preview for Selected Supplier / Vendor */}
            {activePartyDetails && (
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #CBD5E1",
                  borderRadius: 8,
                  padding: "10px 14px",
                  marginBottom: 18,
                  fontSize: 12,
                  color: "#334155",
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                  gap: "6px 14px",
                }}
              >
                <div>
                  <strong>{activePartyDetails.type}:</strong> {activePartyDetails.name}
                </div>
                <div>
                  <strong>Address:</strong> {activePartyDetails.address || "—"}
                </div>
                <div>
                  <strong>Contact Person:</strong> {activePartyDetails.contactPerson || "—"}
                </div>
                <div>
                  <strong>Contact No:</strong> {activePartyDetails.contactNo || "—"}
                </div>
                <div>
                  <strong>Email Id:</strong> {activePartyDetails.emailId || "—"}
                </div>
                <div>
                  <strong>State / City:</strong>{" "}
                  {[activePartyDetails.state, activePartyDetails.city].filter(Boolean).join(", ") ||
                    "—"}
                </div>
                <div>
                  <strong>Bank / Branch:</strong>{" "}
                  {[activePartyDetails.bankName, activePartyDetails.branch]
                    .filter(Boolean)
                    .join(" / ") || "—"}
                </div>
                <div>
                  <strong>Account No:</strong> {activePartyDetails.accountNo || "—"}
                </div>
                <div>
                  <strong>GSTIN/UIN:</strong> {activePartyDetails.gstin || "—"}
                </div>
              </div>
            )}

            {/* PO LINE ITEMS TABLE */}
            <div
              style={{
                border: "1px solid #CBD5E1",
                borderRadius: 10,
                overflow: "hidden",
                marginBottom: 20,
              }}
            >
              <div style={{ overflowX: "auto" }}>
                <table
                  data-no-enhance="true"
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    minWidth: 1480,
                    fontSize: 12.5,
                  }}
                >
                  <thead>
                    <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                      <th style={{ ...thStyle, width: 52, textAlign: "center" }}>S.No</th>
                      <th style={{ ...thStyle, width: 155 }}>Item Code</th>
                      <th style={{ ...thStyle, width: 68, textAlign: "center" }}>Image</th>
                      <th style={{ ...thStyle, minWidth: 120 }}>Sub Group</th>
                      <th style={{ ...thStyle, minWidth: 165 }}>Item Name</th>
                      <th style={{ ...thStyle, minWidth: 165 }}>Description</th>
                      <th style={{ ...thStyle, minWidth: 110 }}>Size</th>
                      <th style={{ ...thStyle, width: 82, textAlign: "center" }}>UOM</th>
                      <th style={{ ...thStyle, width: 92, textAlign: "center" }}>Qty</th>
                      <th style={{ ...thStyle, width: 105, textAlign: "right" }}>Price</th>
                      <th style={{ ...thStyle, width: 110, textAlign: "right" }}>Amount</th>
                      <th style={{ ...thStyle, width: 82, textAlign: "right" }}>Tax %</th>
                      <th style={{ ...thStyle, width: 118, textAlign: "right" }}>Net Amount</th>
                      <th style={{ ...thStyle, minWidth: 150 }}>Remarks</th>
                      <th style={{ ...thStyle, width: 38 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, idx) => {
                      const amount = calcAmount(row);
                      const netAmount = calcNetAmount(row);
                      return (
                        <tr key={row.id} style={{ borderBottom: "1px solid #E2E8F0" }}>
                          <td
                            style={{
                              ...tdStyle,
                              textAlign: "center",
                              fontWeight: 700,
                              color: "#334155",
                              background: "#F8FAFC",
                            }}
                          >
                            {idx + 1}
                          </td>
                          <td style={tdStyle}>
                            <select
                              value={row.itemCode}
                              onChange={(e) => handleSelectItemCode(row.id, e.target.value)}
                              style={{ ...cellInput, fontFamily: "monospace", fontWeight: 700 }}
                            >
                              <option value="">-- Select --</option>
                              {purchaseItems
                                .filter((it) => it.item_code)
                                .map((it) => (
                                  <option key={it.id} value={it.item_code || ""}>
                                    {it.item_code} — {it.material_name}
                                  </option>
                                ))}
                              {row.itemCode &&
                                !purchaseItems.some((it) => it.item_code === row.itemCode) && (
                                  <option value={row.itemCode}>{row.itemCode}</option>
                                )}
                            </select>
                          </td>
                          <td style={{ ...tdStyle, textAlign: "center" }}>
                            {row.imageUrl ? (
                              <img
                                src={row.imageUrl}
                                alt={row.itemName || "Item"}
                                style={{
                                  width: 40,
                                  height: 40,
                                  objectFit: "cover",
                                  borderRadius: 5,
                                  border: "1px solid #CBD5E1",
                                }}
                              />
                            ) : (
                              <span style={{ color: "#94A3B8", fontSize: 11 }}>—</span>
                            )}
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              value={row.subGroup}
                              onChange={(e) => updateRowField(row.id, "subGroup", e.target.value)}
                              style={cellInput}
                            />
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              value={row.itemName}
                              onChange={(e) => updateRowField(row.id, "itemName", e.target.value)}
                              style={{ ...cellInput, fontWeight: 600 }}
                            />
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              value={row.description}
                              onChange={(e) =>
                                updateRowField(row.id, "description", e.target.value)
                              }
                              style={cellInput}
                            />
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              value={row.size}
                              onChange={(e) => updateRowField(row.id, "size", e.target.value)}
                              style={cellInput}
                            />
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              value={row.uom}
                              onChange={(e) => updateRowField(row.id, "uom", e.target.value)}
                              style={{ ...cellInput, textAlign: "center" }}
                            />
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.qty}
                              onChange={(e) => {
                                const v = e.target.value.replace(/[^0-9.]/g, "");
                                updateRowField(row.id, "qty", v);
                              }}
                              style={{ ...cellInput, textAlign: "center", fontWeight: 700 }}
                            />
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.price}
                              onChange={(e) => {
                                const v = e.target.value.replace(/[^0-9.]/g, "");
                                updateRowField(row.id, "price", v);
                              }}
                              style={{ ...cellInput, textAlign: "right", fontWeight: 600 }}
                            />
                          </td>
                          <td
                            style={{
                              ...tdStyle,
                              textAlign: "right",
                              fontWeight: 700,
                              color: "#0F172A",
                              background: "#F8FAFC",
                            }}
                          >
                            {amount.toFixed(2)}
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.taxPercent}
                              onChange={(e) => {
                                const v = e.target.value.replace(/[^0-9.]/g, "");
                                updateRowField(row.id, "taxPercent", v);
                              }}
                              style={{ ...cellInput, textAlign: "right" }}
                            />
                          </td>
                          <td
                            style={{
                              ...tdStyle,
                              textAlign: "right",
                              fontWeight: 800,
                              color: "#0F766E",
                              background: "#F0FDFA",
                            }}
                          >
                            {netAmount.toFixed(2)}
                          </td>
                          <td style={tdStyle}>
                            <input
                              type="text"
                              value={row.remarks}
                              onChange={(e) => updateRowField(row.id, "remarks", e.target.value)}
                              style={cellInput}
                            />
                          </td>
                          <td style={{ padding: 6, textAlign: "center" }}>
                            <button
                              type="button"
                              onClick={() => removeRow(row.id)}
                              title="Remove row"
                              style={{
                                border: "none",
                                background: "transparent",
                                color: "#DC2626",
                                fontSize: 16,
                                fontWeight: 700,
                                cursor: "pointer",
                                lineHeight: 1,
                              }}
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: "#F8FAFC", borderTop: "1.5px solid #CBD5E1" }}>
                      <td
                        colSpan={8}
                        style={{ padding: "9px 12px", textAlign: "right", fontWeight: 800 }}
                      >
                        Total
                      </td>
                      <td style={{ padding: "9px 10px", textAlign: "center", fontWeight: 800 }}>
                        {totalQty}
                      </td>
                      <td />
                      <td style={{ padding: "9px 10px", textAlign: "right", fontWeight: 800 }}>
                        {totalAmount.toFixed(2)}
                      </td>
                      <td />
                      <td
                        style={{
                          padding: "9px 10px",
                          textAlign: "right",
                          fontWeight: 800,
                          color: "#0F766E",
                        }}
                      >
                        {grandNetAmount.toFixed(2)}
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div
                style={{
                  padding: "10px 14px",
                  background: "#F8FAFC",
                  borderTop: "1px solid #E2E8F0",
                }}
              >
                <button
                  type="button"
                  onClick={addRow}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 6,
                    border: "1px dashed #1E293B",
                    background: "#FFFFFF",
                    color: "#1E293B",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  + Add Row
                </button>
              </div>
            </div>

            {/* Bottom Made By + Save Button */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(220px, 340px) 1fr",
                gap: 16,
                alignItems: "end",
                paddingTop: 14,
                borderTop: "1px solid #E2E8F0",
              }}
            >
              <div>
                <label style={miniLabelStyle}>Made By</label>
                <input
                  type="text"
                  value={madeBy}
                  onChange={(e) => setMadeBy(e.target.value)}
                  style={fieldStyle}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  style={{
                    height: 38,
                    padding: "0 26px",
                    borderRadius: 8,
                    border: "none",
                    background: saving ? "#94A3B8" : "#1E293B",
                    color: "#FFFFFF",
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: saving ? "not-allowed" : "pointer",
                  }}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Purchase Order"
                    : "Save Purchase Order"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Generated PO Document Preview Modal (Matches Attached Reference Format) */}
      {viewingPo && (() => {
        const party = resolvePartyForPo(viewingPo);
        const poItems = Array.isArray(viewingPo.items) ? viewingPo.items : [];
        const sumQty = poItems.reduce((s, r) => s + (Number(r.qty) || 0), 0);
        const sumAmt = poItems.reduce((s, r) => s + calcAmount(r), 0);
        const sumTax = poItems.reduce((s, r) => s + calcTaxAmount(r), 0);
        const sumNet = poItems.reduce((s, r) => s + calcNetAmount(r), 0);
        const sgst = sumTax / 2;
        const cgst = sumTax / 2;

        return (
          <div
            onClick={() => setViewingPo(null)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 1450,
              background: "rgba(15, 23, 42, 0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 18,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#FFFFFF",
                borderRadius: 12,
                width: "100%",
                maxWidth: 980,
                maxHeight: "94vh",
                overflowY: "auto",
                padding: "16px 20px 22px",
                boxShadow: "0 20px 55px rgba(15, 23, 42, 0.35)",
              }}
            >
              {/* Modal Toolbar */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <div style={{ fontSize: 16, fontWeight: 800, color: "#0F172A" }}>
                  Purchase Order — {viewingPo.poNo}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {Boolean(viewingPo.isApproved) && (
                    <button
                      type="button"
                      onClick={() => handlePrintPo(viewingPo)}
                      style={{
                        padding: "6px 14px",
                        borderRadius: 7,
                        border: "1px solid #0F766E",
                        background: "#0F766E",
                        color: "#FFFFFF",
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Print / Download PDF
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingPo(null)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 7,
                      border: "1px solid #CBD5E1",
                      background: "#F8FAFC",
                      color: "#334155",
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>

              {/* Exact PO Voucher Sheet */}
              <div style={{ border: "2px solid #1E293B", fontSize: 12, color: "#0F172A" }}>
                {/* Top Header */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "42% 58%",
                    borderBottom: "1.5px solid #1E293B",
                  }}
                >
                  <div style={{ padding: "10px 12px", borderRight: "1.5px solid #1E293B" }}>
                    <img
                      src="/logo.jpg"
                      alt="Laxmi Ideal Interiors"
                      style={{ height: 38, objectFit: "contain", marginBottom: 4 }}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                    <div style={{ fontWeight: 800, fontSize: 13 }}>LAXMI IDEAL INTERIORS</div>
                    <div style={{ fontSize: 11, lineHeight: 1.4, marginTop: 2 }}>
                      PA 012-004, HANDICRAFT ZONE, MAHINDRA WORLD CITY SEZ,
                      <br />
                      VILL. KALWARA, AJMER ROAD
                      <br />
                      Rajasthan JAIPUR 302037
                    </div>
                    <div style={{ marginTop: 6, lineHeight: 1.5, fontSize: 11.5 }}>
                      <div>
                        <strong>State :</strong> Rajasthan &nbsp;&nbsp; 08
                      </div>
                      <div>
                        <strong>PAN :</strong> AADFL5515C
                      </div>
                      <div>
                        <strong>GST NO :</strong> 08AADFL5515C1ZO
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr 1fr",
                        borderBottom: "1px solid #1E293B",
                        fontWeight: 700,
                        fontSize: 11.5,
                      }}
                    >
                      <div style={{ padding: "5px 8px", borderRight: "1px solid #1E293B" }}>
                        PO No : {viewingPo.poNo}
                      </div>
                      <div style={{ padding: "5px 8px", borderRight: "1px solid #1E293B" }}>
                        PO Date : {formatDateDdMmYyyy(viewingPo.poDate || viewingPo.createdAt)}
                      </div>
                      <div style={{ padding: "5px 8px" }}>
                        Delivery Date :{" "}
                        {viewingPo.deliveryDate ? formatDateDdMmYyyy(viewingPo.deliveryDate) : "—"}
                      </div>
                    </div>

                    <div
                      style={{
                        padding: "8px 10px",
                        borderBottom: "1px solid #1E293B",
                        flex: 1,
                        lineHeight: 1.45,
                      }}
                    >
                      <div style={{ fontWeight: 800 }}>
                        {party.type} :- {party.name}
                      </div>
                      <div>{party.address || "—"}</div>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "3px 12px",
                          marginTop: 6,
                          fontSize: 11.5,
                        }}
                      >
                        <div>
                          <strong>Cont. Person :</strong> {party.contactPerson || "—"}
                        </div>
                        <div>
                          <strong>Email Id :</strong> {party.emailId || "—"}
                        </div>
                        <div>
                          <strong>Contact No :</strong> {party.contactNo || "—"}
                        </div>
                        <div>
                          <strong>City :</strong> {party.city || "—"}
                        </div>
                        <div>
                          <strong>State :</strong> {party.state || "—"}
                        </div>
                        <div>
                          <strong>Branch :</strong> {party.branch || "—"}
                        </div>
                        <div>
                          <strong>Bank Name :</strong> {party.bankName || "—"}
                        </div>
                        <div>
                          <strong>GSTIN/UIN :</strong> {party.gstin || "—"}
                        </div>
                        <div>
                          <strong>Account No. :</strong> {party.accountNo || "—"}
                        </div>
                      </div>
                    </div>

                    <div style={{ padding: "5px 10px", fontSize: 11.5, lineHeight: 1.45 }}>
                      <div>
                        <strong>Location :</strong> {viewingPo.issueLocation || "—"}
                      </div>
                      <div>
                        <strong>Deliver To :</strong> {viewingPo.deliveryLocation || "—"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Intro line */}
                <div
                  style={{
                    padding: "6px 10px",
                    borderBottom: "1.5px solid #1E293B",
                    fontSize: 11.5,
                  }}
                >
                  We are pleased to place an order for supply of the material as per desired
                  specifications and quantity as given below. Kindly ensure the supply of material
                  on time.
                </div>

                {/* Items Table */}
                <div style={{ minHeight: 180, overflowX: "auto" }}>
                  <table
                    data-no-enhance="true"
                    style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}
                  >
                    <thead>
                      <tr style={{ background: "#E2E8F0", borderBottom: "1.5px solid #1E293B" }}>
                        {[
                          "S.No",
                          "Image",
                          "Mat S. Group",
                          "Description of Goods",
                          "Order/ItemCd",
                          "Size",
                          "P.Unit",
                          "Qty",
                          "Rate",
                          "Amount",
                          "Tax",
                          "Net Amt.",
                          "Comment",
                        ].map((h) => (
                          <th
                            key={h}
                            style={{
                              padding: "6px 5px",
                              borderRight: "1px solid #1E293B",
                              fontWeight: 700,
                              textAlign: "center",
                            }}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {poItems.map((r, idx) => {
                        const amt = calcAmount(r);
                        const taxAmt = calcTaxAmount(r);
                        const net = amt + taxAmt;
                        return (
                          <tr key={idx} style={{ borderBottom: "1px solid #1E293B" }}>
                            <td style={printCellCenter}>{idx + 1}</td>
                            <td style={printCellCenter}>
                              {r.imageUrl ? (
                                <img
                                  src={r.imageUrl}
                                  alt=""
                                  style={{ width: 34, height: 34, objectFit: "cover" }}
                                />
                              ) : (
                                ""
                              )}
                            </td>
                            <td style={printCellCenter}>{r.subGroup || "—"}</td>
                            <td style={printCellLeft}>
                              {[r.itemName, r.description].filter(Boolean).join(" / ")}
                            </td>
                            <td style={printCellCenter}>{r.itemCode || "—"}</td>
                            <td style={printCellCenter}>{r.size || "—"}</td>
                            <td style={printCellCenter}>{r.uom || "—"}</td>
                            <td style={printCellRight}>{(Number(r.qty) || 0).toFixed(3)}</td>
                            <td style={printCellRight}>{(Number(r.price) || 0).toFixed(2)}</td>
                            <td style={printCellRight}>{amt.toFixed(2)}</td>
                            <td style={printCellRight}>{taxAmt.toFixed(2)}</td>
                            <td style={{ ...printCellRight, fontWeight: 700 }}>{net.toFixed(2)}</td>
                            <td style={printCellLeft}>{r.remarks || ""}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: "#F8FAFC", borderTop: "1.5px solid #1E293B" }}>
                        <td
                          colSpan={7}
                          style={{
                            padding: "6px 8px",
                            textAlign: "center",
                            fontWeight: 800,
                            borderRight: "1px solid #1E293B",
                          }}
                        >
                          Total
                        </td>
                        <td style={{ ...printCellRight, fontWeight: 800 }}>{sumQty.toFixed(3)}</td>
                        <td style={printCellRight} />
                        <td style={{ ...printCellRight, fontWeight: 800 }}>{sumAmt.toFixed(2)}</td>
                        <td style={{ ...printCellRight, fontWeight: 800 }}>{sumTax.toFixed(2)}</td>
                        <td style={{ ...printCellRight, fontWeight: 800 }}>{sumNet.toFixed(2)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Bottom Declaration & Totals */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "65% 35%",
                    borderTop: "1.5px solid #1E293B",
                    borderBottom: "1.5px solid #1E293B",
                  }}
                >
                  <div
                    style={{
                      padding: "8px 10px",
                      borderRight: "1.5px solid #1E293B",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong>Remark :</strong> {viewingPo.remark || "—"}
                    </div>
                    <div style={{ borderTop: "1px solid #1E293B", paddingTop: 6 }}>
                      <div>Amount Chargeable (in words) :</div>
                      <div style={{ fontWeight: 800, marginTop: 3 }}>
                        {numberToIndianWords(sumNet)}
                      </div>
                    </div>
                    <div style={{ fontSize: 10.5, lineHeight: 1.45 }}>
                      <div style={{ textDecoration: "underline", fontWeight: 700 }}>Declaration</div>
                      <div>
                        1. We declare that this Purchase Order shows the actual price of the goods
                        described and that all particulars are true and correct.
                      </div>
                      <div>2. Subject to JAIPUR Jurisdiction.</div>
                      <div>3. Goods Without PO. NO. will not be accepted.</div>
                    </div>
                  </div>

                  <div style={{ padding: "8px 12px", fontWeight: 700, lineHeight: 1.8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Total Amount :</span>
                      <span>{sumAmt.toFixed(2)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>SGST :</span>
                      <span>{sgst.toFixed(2)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>CGST :</span>
                      <span>{cgst.toFixed(2)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Cartage :</span>
                      <span>0.00</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Loading :</span>
                      <span>0.00</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        borderTop: "1px solid #1E293B",
                        marginTop: 4,
                        paddingTop: 4,
                      }}
                    >
                      <span>Net Amount :</span>
                      <span>{sumNet.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Sign-Off Footer */}
                <div style={{ padding: "10px 14px 14px" }}>
                  <div style={{ textAlign: "right", fontWeight: 800, marginBottom: 24 }}>
                    For LAXMI IDEAL INTERIORS
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontWeight: 700,
                    }}
                  >
                    <div>Made By : {viewingPo.madeBy || "—"}</div>
                    <div>
                      Approved By :{" "}
                      {viewingPo.isApproved
                        ? viewingPo.approvedBy || viewingPo.approvedByUser || "—"
                        : "—"}
                    </div>
                    <div>Authorised Signatory</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

const miniLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 700,
  color: "#334155",
  marginBottom: 4,
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  height: 36,
  padding: "0 10px",
  borderRadius: 7,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const thStyle: React.CSSProperties = {
  padding: "10px 8px",
  textAlign: "left",
  fontSize: 11.5,
  fontWeight: 700,
  borderRight: "1px solid #334155",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "6px",
  borderRight: "1px solid #E2E8F0",
  verticalAlign: "middle",
};

const cellInput: React.CSSProperties = {
  width: "100%",
  height: 32,
  padding: "0 8px",
  borderRadius: 5,
  border: "1px solid #CBD5E1",
  fontSize: 12.5,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const printCellCenter: React.CSSProperties = {
  padding: "5px 4px",
  borderRight: "1px solid #1E293B",
  textAlign: "center",
  verticalAlign: "top",
};

const printCellLeft: React.CSSProperties = {
  padding: "5px 6px",
  borderRight: "1px solid #1E293B",
  textAlign: "left",
  verticalAlign: "top",
};

const printCellRight: React.CSSProperties = {
  padding: "5px 6px",
  borderRight: "1px solid #1E293B",
  textAlign: "right",
  verticalAlign: "top",
};

export function ListOfPoPage() {
  return <PurchasePoCreationPage mode="list" />;
}
