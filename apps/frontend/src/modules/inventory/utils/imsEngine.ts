import { axiosInstance } from "../../../services/api/axiosInstance";
import { PurchaseItem } from "../../purchase/pages/ItemCreationPage";
import {
  materialInwardApi,
  MaterialInwardRecord,
} from "../../material-inward/api/materialInwardApi";

export interface MaterialIssueRecord {
  id: string;
  issueNo: string;
  issueDate: string;
  itemId: string | null;
  itemCode: string | null;
  materialName: string;
  groupName: string;
  subGroupName: string;
  uom: string;
  quantityIssued: number;
  unitRate: number;
  issueToType: "Contractor" | "Company" | string;
  issueToName: string;
  department: string;
  storeLocation: string;
  workOrderNo: string;
  jobOrderNo: string;
  remarks: string;
  issuedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PurchaseOrderSummary {
  id: string;
  poNo: string;
  poDate?: string;
  isApproved?: boolean;
  items: Array<{
    itemCode?: string;
    itemName?: string;
    qty?: string | number;
    price?: string | number;
  }>;
  createdAt?: string;
}

export type ImsStockZone = "red" | "yellow" | "green" | "purple";

export interface ImsLedgerItem {
  key: string;
  itemId: string | null;
  itemCode: string;
  materialName: string;
  description: string;
  groupName: string;
  subGroupName: string;
  storeLocation: string;
  rackAlmirah: string;
  imageUrl: string | null;
  baseUnit: string;
  packagingUnit: string;
  piecesPerPackaging: number;

  // IMS Control Parameters (Google Sheet Cols D, F, G, H, I, K, L, M, AS, AV)
  avgDailyConsumption: number;
  leadTimeDays: number;
  safetyFactor: number;
  openingStock: number;
  maxLevel: number; // = ADC * LeadTime * SafetyFactor
  totalInQty: number;
  totalOutQty: number;
  currentClosingStock: number; // = Opening + In - Out
  bookedQty: number;
  orderedQty: number; // Approved PO pipeline qty
  availableBaseQty: number; // = CurrentClosingStock - BookedQty
  packagingEquivalent: number | null;
  unitPrice: number; // Rate (Latest PO or Item Purchase Price)
  standardOrderQty: number | null;
  stockValue: number;
  zone: ImsStockZone;

  inwardCount: number;
  outwardCount: number;
  lastInwardDate: string | null;
  lastIssueDate: string | null;
  inwards: MaterialInwardRecord[];
  issues: MaterialIssueRecord[];
}

export interface DailyStockSnapshot {
  day: number;
  isoDate: string;
  opening: number;
  inQty: number;
  outQty: number;
  closing: number;
  zone: ImsStockZone;
  issuesByParty: Array<{
    name: string;
    type: string;
    qty: number;
    workOrderNo?: string;
    jobOrderNo?: string;
  }>;
}

export function normStr(v: any): string {
  return String(v || "").trim().toLowerCase();
}

export function toNum(v: any, fallback = 0): number {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function toIsoDatePart(raw: any): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function formatImsQty(q: number): string {
  if (!Number.isFinite(q)) return "0";
  if (Number.isInteger(q)) return q.toLocaleString("en-IN");
  return q.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

/**
 * Exact 4-Zone Stock Health rule extracted from Google Sheet conditional formatting (`M3:AR312`):
 * - Priority 1 & 2 (Red — Below 33% Stock): stock < 1 OR stock < MAX * 0.33
 * - Priority 3 (Yellow — 33% to 66% Stock): MAX * 0.33 <= stock <= MAX * 0.66
 * - Priority 4 (Green — Normal Stock 66% to 100%): MAX * 0.66 < stock <= MAX
 * - Priority 5 (Purple — Above MAX Level): stock > MAX
 */
export function getImsStockZone(stock: number, maxLevel: number): ImsStockZone {
  if (stock < 1) return "red";
  if (maxLevel <= 0) return "green";
  if (stock < maxLevel * 0.33) return "red";
  if (stock <= maxLevel * 0.66) return "yellow";
  if (stock <= maxLevel) return "green";
  return "purple";
}

export function getZoneStyle(zone: ImsStockZone): {
  bg: string;
  border: string;
  text: string;
  label: string;
} {
  switch (zone) {
    case "red":
      return {
        bg: "#FEE2E2",
        border: "#FCA5A5",
        text: "#991B1B",
        label: "Below 33% Stock",
      };
    case "yellow":
      return {
        bg: "#FEF9C3",
        border: "#FDE047",
        text: "#854D0E",
        label: "33–66% Stock",
      };
    case "purple":
      return {
        bg: "#F3E8FF",
        border: "#D8B4FE",
        text: "#6B21A8",
        label: "Above MAX Level",
      };
    case "green":
    default:
      return {
        bg: "#DCFCE7",
        border: "#86EFAC",
        text: "#166534",
        label: "Normal Stock",
      };
  }
}

export async function fetchAllImsRawData(): Promise<{
  purchaseItems: PurchaseItem[];
  inwards: MaterialInwardRecord[];
  issues: MaterialIssueRecord[];
  purchaseOrders: PurchaseOrderSummary[];
}> {
  const [itemsRes, inwardsList, issuesRes, posRes] = await Promise.all([
    axiosInstance.get("/purchase/items").catch(() => ({ data: { data: [] } })),
    materialInwardApi.list().catch(() => []),
    axiosInstance.get("/purchase/material-issues").catch(() => ({ data: { data: [] } })),
    axiosInstance.get("/purchase/purchase-orders").catch(() => ({ data: { data: [] } })),
  ]);

  return {
    purchaseItems: Array.isArray(itemsRes.data?.data) ? itemsRes.data.data : [],
    inwards: Array.isArray(inwardsList) ? inwardsList : [],
    issues: Array.isArray(issuesRes.data?.data) ? issuesRes.data.data : [],
    purchaseOrders: Array.isArray(posRes.data?.data) ? posRes.data.data : [],
  };
}

export function buildImsLedger(params: {
  purchaseItems: PurchaseItem[];
  inwards: MaterialInwardRecord[];
  issues: MaterialIssueRecord[];
  purchaseOrders: PurchaseOrderSummary[];
}): ImsLedgerItem[] {
  const { purchaseItems, inwards, issues, purchaseOrders } = params;

  const map = new Map<string, ImsLedgerItem>();
  const idIndex = new Map<string, string>();
  const codeIndex = new Map<string, string>();
  const nameIndex = new Map<string, string>();

  // Find latest PO price & Approved PO ordered quantities per item code / name
  const latestPoPriceByCode = new Map<string, number>();
  const latestPoPriceByName = new Map<string, number>();
  const approvedPoQtyByCode = new Map<string, number>();
  const approvedPoQtyByName = new Map<string, number>();

  for (const po of purchaseOrders) {
    const items = Array.isArray(po.items) ? po.items : [];
    for (const line of items) {
      const c = normStr(line.itemCode);
      const n = normStr(line.itemName);
      const p = toNum(line.price, 0);
      const q = toNum(line.qty, 0);

      if (p > 0) {
        if (c && !latestPoPriceByCode.has(c)) latestPoPriceByCode.set(c, p);
        if (n && !latestPoPriceByName.has(n)) latestPoPriceByName.set(n, p);
      }
      if (po.isApproved && q > 0) {
        if (c) approvedPoQtyByCode.set(c, (approvedPoQtyByCode.get(c) || 0) + q);
        else if (n) approvedPoQtyByName.set(n, (approvedPoQtyByName.get(n) || 0) + q);
      }
    }
  }

  // 1. Seed all Item Creation records
  for (const it of purchaseItems) {
    const key = `item:${it.id}`;
    const code = String(it.item_code || "").trim();
    const name = String(it.material_name || "").trim();
    const codeKey = normStr(code);
    const nameKey = normStr(name);

    const baseUnit = String(it.stock_unit || "Pcs").trim();
    const packagingUnit = String(it.packaging_unit || "").trim();
    const ppp = toNum((it as any).pieces_per_packaging, 0);

    const openingStock = toNum((it as any).opening_stock, 0);
    const adc = toNum((it as any).avg_daily_consumption, 0);
    const leadTime =
      (it as any).lead_time_days !== undefined && (it as any).lead_time_days !== null
        ? toNum((it as any).lead_time_days, 7)
        : 7;
    const safety =
      (it as any).safety_factor !== undefined && (it as any).safety_factor !== null
        ? toNum((it as any).safety_factor, 1)
        : 1;
    const maxLevel = Number((adc * leadTime * safety).toFixed(3));
    const bookedQty = toNum((it as any).booked_qty, 0);
    const stdOrderRaw = (it as any).standard_order_qty;
    const standardOrderQty =
      stdOrderRaw !== undefined && stdOrderRaw !== null && stdOrderRaw !== ""
        ? toNum(stdOrderRaw, 0)
        : null;

    const latestPrice =
      (codeKey && latestPoPriceByCode.get(codeKey)) ||
      (nameKey && latestPoPriceByName.get(nameKey)) ||
      toNum((it as any).purchase_price, 0) ||
      toNum(it.price, 0);

    const orderedQty =
      (codeKey ? approvedPoQtyByCode.get(codeKey) || 0 : 0) ||
      (nameKey ? approvedPoQtyByName.get(nameKey) || 0 : 0);

    map.set(key, {
      key,
      itemId: it.id,
      itemCode: code,
      materialName: name,
      description: String(it.description || "").trim(),
      groupName: String(it.group_name || "Unassigned Group").trim(),
      subGroupName: String(it.sub_group_name || "General").trim(),
      storeLocation: String(it.store_location || "").trim(),
      rackAlmirah: String(it.rack_almirah || "").trim(),
      imageUrl: it.image_url || null,
      baseUnit,
      packagingUnit,
      piecesPerPackaging: ppp,
      avgDailyConsumption: adc,
      leadTimeDays: leadTime,
      safetyFactor: safety,
      openingStock,
      maxLevel,
      totalInQty: 0,
      totalOutQty: 0,
      currentClosingStock: openingStock,
      bookedQty,
      orderedQty,
      availableBaseQty: openingStock - bookedQty,
      packagingEquivalent: null,
      unitPrice: latestPrice,
      standardOrderQty,
      stockValue: 0,
      zone: "green",
      inwardCount: 0,
      outwardCount: 0,
      lastInwardDate: null,
      lastIssueDate: null,
      inwards: [],
      issues: [],
    });

    idIndex.set(it.id, key);
    if (codeKey) codeIndex.set(codeKey, key);
    if (nameKey) nameIndex.set(nameKey, key);
  }

  // 2. Aggregate non-rejected Material Inwards (In Stock)
  for (const rec of inwards) {
    if (rec.status === "Rejected") continue;
    const recCode = normStr(rec.itemCode);
    const recName = normStr(rec.materialName);

    let targetKey =
      (recCode && codeIndex.get(recCode)) ||
      (recName && nameIndex.get(recName)) ||
      "";

    if (!targetKey) {
      targetKey = `unmatched:${recCode || recName || rec.id}`;
      if (!map.has(targetKey)) {
        map.set(targetKey, {
          key: targetKey,
          itemId: null,
          itemCode: String(rec.itemCode || "").trim(),
          materialName: String(rec.materialName || "Unnamed Material").trim(),
          description: "",
          groupName: "Unassigned Group",
          subGroupName: "General",
          storeLocation: "",
          rackAlmirah: "",
          imageUrl: rec.photoUrl || null,
          baseUnit: String(rec.uom || "Pcs").trim(),
          packagingUnit: "",
          piecesPerPackaging: 0,
          avgDailyConsumption: 0,
          leadTimeDays: 7,
          safetyFactor: 1,
          openingStock: 0,
          maxLevel: 0,
          totalInQty: 0,
          totalOutQty: 0,
          currentClosingStock: 0,
          bookedQty: 0,
          orderedQty: 0,
          availableBaseQty: 0,
          packagingEquivalent: null,
          unitPrice: 0,
          standardOrderQty: null,
          stockValue: 0,
          zone: "green",
          inwardCount: 0,
          outwardCount: 0,
          lastInwardDate: null,
          lastIssueDate: null,
          inwards: [],
          issues: [],
        });
        if (recCode) codeIndex.set(recCode, targetKey);
        if (recName) nameIndex.set(recName, targetKey);
      }
    }

    const entry = map.get(targetKey)!;
    const rawQty = toNum(rec.quantityReceived, 0);
    const recUom = normStr(rec.uom);
    const pkgUom = normStr(entry.packagingUnit);
    const convertedBaseQty =
      pkgUom && recUom === pkgUom && entry.piecesPerPackaging > 0
        ? rawQty * entry.piecesPerPackaging
        : rawQty;

    entry.totalInQty += convertedBaseQty;
    entry.inwardCount += 1;
    entry.inwards.push(rec);
    if (!entry.storeLocation && rec.storeName) {
      entry.storeLocation = String(rec.storeName).trim();
    }
    if (!entry.imageUrl && rec.photoUrl) entry.imageUrl = rec.photoUrl;
    if (rec.inwardDate) {
      if (!entry.lastInwardDate || new Date(rec.inwardDate) > new Date(entry.lastInwardDate)) {
        entry.lastInwardDate = rec.inwardDate;
      }
    }
  }

  // 3. Aggregate Material Issues (Out Stock)
  for (const iss of issues) {
    const issId = iss.itemId ? idIndex.get(iss.itemId) : undefined;
    const issCode = normStr(iss.itemCode);
    const issName = normStr(iss.materialName);

    let targetKey =
      issId ||
      (issCode && codeIndex.get(issCode)) ||
      (issName && nameIndex.get(issName)) ||
      "";

    if (!targetKey) {
      targetKey = `unmatched:${issCode || issName || iss.id}`;
      if (!map.has(targetKey)) {
        map.set(targetKey, {
          key: targetKey,
          itemId: null,
          itemCode: String(iss.itemCode || "").trim(),
          materialName: String(iss.materialName || "Unnamed Material").trim(),
          description: "",
          groupName: iss.groupName || "Unassigned Group",
          subGroupName: iss.subGroupName || "General",
          storeLocation: iss.storeLocation || "",
          rackAlmirah: "",
          imageUrl: null,
          baseUnit: String(iss.uom || "Pcs").trim(),
          packagingUnit: "",
          piecesPerPackaging: 0,
          avgDailyConsumption: 0,
          leadTimeDays: 7,
          safetyFactor: 1,
          openingStock: 0,
          maxLevel: 0,
          totalInQty: 0,
          totalOutQty: 0,
          currentClosingStock: 0,
          bookedQty: 0,
          orderedQty: 0,
          availableBaseQty: 0,
          packagingEquivalent: null,
          unitPrice: toNum(iss.unitRate, 0),
          standardOrderQty: null,
          stockValue: 0,
          zone: "red",
          inwardCount: 0,
          outwardCount: 0,
          lastInwardDate: null,
          lastIssueDate: null,
          inwards: [],
          issues: [],
        });
      }
    }

    const entry = map.get(targetKey)!;
    entry.totalOutQty += toNum(iss.quantityIssued, 0);
    entry.outwardCount += 1;
    entry.issues.push(iss);
    if (iss.issueDate) {
      if (!entry.lastIssueDate || iss.issueDate > entry.lastIssueDate) {
        entry.lastIssueDate = iss.issueDate;
      }
    }
  }

  // 4. Finalize Closing Stock, Available Stock, Zone & Value
  const result = Array.from(map.values())
    .map((entry) => {
      const currentClosingStock = Number(
        (entry.openingStock + entry.totalInQty - entry.totalOutQty).toFixed(3)
      );
      const availableBaseQty = Number((currentClosingStock - entry.bookedQty).toFixed(3));
      const zone = getImsStockZone(availableBaseQty, entry.maxLevel);
      const packagingEquivalent =
        entry.packagingUnit && entry.piecesPerPackaging > 0
          ? availableBaseQty / entry.piecesPerPackaging
          : null;
      const stockValue =
        entry.unitPrice > 0 ? Math.max(0, currentClosingStock) * entry.unitPrice : 0;

      return {
        ...entry,
        currentClosingStock,
        availableBaseQty,
        zone,
        packagingEquivalent,
        stockValue,
      };
    })
    .sort(
      (a, b) =>
        a.groupName.localeCompare(b.groupName) ||
        a.subGroupName.localeCompare(b.subGroupName) ||
        a.materialName.localeCompare(b.materialName)
    );

  return result;
}

/**
 * Computes day-by-day rolling Opening, In, Out, and Closing stock (`1..daysInMonth`)
 * for a given `YYYY-MM` month — replicating the `1 Dec`..`31 Dec` -> `IMS` cols `1..31` chain!
 */
export function computeMonthlyRollingDays(
  item: ImsLedgerItem,
  yearMonth: string
): { monthOpening: number; days: DailyStockSnapshot[] } {
  const [yStr, mStr] = yearMonth.split("-");
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || new Date().getMonth() + 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthStartIso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;

  let priorIn = 0;
  const inByDay = new Map<string, number>();

  for (const rec of item.inwards) {
    if (rec.status === "Rejected") continue;
    const dIso = toIsoDatePart(rec.inwardDate || rec.createdAt);
    const rawQty = toNum(rec.quantityReceived, 0);
    const recUom = normStr(rec.uom);
    const pkgUom = normStr(item.packagingUnit);
    const baseQty =
      pkgUom && recUom === pkgUom && item.piecesPerPackaging > 0
        ? rawQty * item.piecesPerPackaging
        : rawQty;

    if (!dIso || dIso < monthStartIso) {
      priorIn += baseQty;
    } else if (dIso.startsWith(yearMonth)) {
      inByDay.set(dIso, (inByDay.get(dIso) || 0) + baseQty);
    }
  }

  let priorOut = 0;
  const outByDay = new Map<string, number>();
  const partiesByDay = new Map<string, DailyStockSnapshot["issuesByParty"]>();

  for (const iss of item.issues) {
    const dIso = toIsoDatePart(iss.issueDate || iss.createdAt);
    const q = toNum(iss.quantityIssued, 0);
    if (!dIso || dIso < monthStartIso) {
      priorOut += q;
    } else if (dIso.startsWith(yearMonth)) {
      outByDay.set(dIso, (outByDay.get(dIso) || 0) + q);
      const list = partiesByDay.get(dIso) || [];
      list.push({
        name: iss.issueToName,
        type: iss.issueToType,
        qty: q,
        workOrderNo: iss.workOrderNo || undefined,
        jobOrderNo: iss.jobOrderNo || undefined,
      });
      partiesByDay.set(dIso, list);
    }
  }

  const monthOpening = Number((item.openingStock + priorIn - priorOut).toFixed(3));
  const days: DailyStockSnapshot[] = [];
  let runningOpening = monthOpening;

  for (let d = 1; d <= daysInMonth; d++) {
    const isoDate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(
      d
    ).padStart(2, "0")}`;
    const inQty = Number((inByDay.get(isoDate) || 0).toFixed(3));
    const outQty = Number((outByDay.get(isoDate) || 0).toFixed(3));
    const closing = Number((runningOpening + inQty - outQty).toFixed(3));
    days.push({
      day: d,
      isoDate,
      opening: runningOpening,
      inQty,
      outQty,
      closing,
      zone: getImsStockZone(closing - item.bookedQty, item.maxLevel),
      issuesByParty: partiesByDay.get(isoDate) || [],
    });
    runningOpening = closing;
  }

  return { monthOpening, days };
}
