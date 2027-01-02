import React, { useEffect, useMemo, useRef, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import {
  FactoryListItem,
  orderInHandApi,
  OrderInHandRecord,
} from "../../ordermanagement/api/orderInHandApi";

interface JobOrderLineItem {
  bpo: string;
  so: string;
  bsku: string;
  description: string;
  qty: string;
  rate: string;
}

interface JobOrderRecord {
  id: string;
  jobNo: string;
  jobDate: string;
  deliveryDate: string;
  contractorName: string;
  contractorAddress: string;
  batchNo: string;
  contactNo: string;
  aliasCode: string;
  description: string;
  size: string;
  cbm: string;
  finish: string;
  jobQty: number;
  processName: string;
  productImage: string;
  floorManager: string;
  supervisor: string;
  deliveryAddress: string;
  items: JobOrderLineItem[];
  remarks: string;
  subTotal: number;
  grandTotal: number;
  createdAt?: string;
}

interface PlannedOption {
  key: string;
  label: string;
  order: OrderInHandRecord;
  item: FactoryListItem;
  contractorName: string;
  qty: number;
  process?: string;
  targetDate?: string;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(iso: string): string {
  if (!iso) return "";
  const parts = iso.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return iso;
}

function generateDefaultJobNo(existingCount: number): string {
  const now = new Date();
  const y = now.getFullYear() % 100;
  const fyStart = now.getMonth() >= 3 ? y : y - 1;
  const fyEnd = (fyStart + 1) % 100;
  const fy = `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;
  const seq = String(existingCount + 1).padStart(4, "0");
  return `JW/${fy}/${seq}`;
}

function createEmptyLine(): JobOrderLineItem {
  return {
    bpo: "",
    so: "",
    bsku: "",
    description: "",
    qty: "",
    rate: "0.00",
  };
}

function escapeHtml(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export default function PpicJobOrderPage() {
  const [savedOrders, setSavedOrders] = useState<JobOrderRecord[]>([]);
  const [plannedOrders, setPlannedOrders] = useState<OrderInHandRecord[]>([]);
  const [contractors, setContractors] = useState<string[]>([]);
  const [showSavedList, setShowSavedList] = useState(true);
  const [viewingOrder, setViewingOrder] = useState<JobOrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [selectedPlanKey, setSelectedPlanKey] = useState("");

  // Form state
  const [editingId, setEditingId] = useState<string>("");
  const [contractorName, setContractorName] = useState("");
  const [contractorAddress, setContractorAddress] = useState("");
  const [batchNo, setBatchNo] = useState("");
  const [contactNo, setContactNo] = useState("");

  const [aliasCode, setAliasCode] = useState("");
  const [description, setDescription] = useState("");
  const [size, setSize] = useState("");
  const [cbm, setCbm] = useState("");
  const [finish, setFinish] = useState("");
  const [jobQty, setJobQty] = useState("");
  const [processName, setProcessName] = useState("");
  const [productImage, setProductImage] = useState("");

  const [jobNo, setJobNo] = useState(() => generateDefaultJobNo(0));
  const [jobDate, setJobDate] = useState(() => getTodayIso());
  const [deliveryDate, setDeliveryDate] = useState(() => getTodayIso());
  const [floorManager, setFloorManager] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");

  const [items, setItems] = useState<JobOrderLineItem[]>([createEmptyLine()]);
  const [remarks, setRemarks] = useState("");

  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [joRes, ordersData, lookupsRes] = await Promise.all([
        axiosInstance.get("/purchase/job-orders").catch(() => ({ data: { data: [] } })),
        orderInHandApi.getAll().catch(() => []),
        axiosInstance.get("/purchase/lookups").catch(() => ({ data: { data: [] } })),
      ]);

      let joList: JobOrderRecord[] = Array.isArray(joRes.data?.data) ? joRes.data.data : [];

      const oList = Array.isArray(ordersData) ? ordersData : [];
      const activePlannedOrders = oList.filter((o) =>
        Boolean(o.planningMonth && o.planningMonth.trim())
      );
      setPlannedOrders(activePlannedOrders);

      // Auto-sync any already-planned Job Order Planning rows that don't have a Job Order yet
      const existingIds = new Set(joList.map((j) => j.id));
      let createdAny = false;
      const todayIso = getTodayIso();

      for (const order of activePlannedOrders) {
        const fItems = Array.isArray(order.factoryItems) ? order.factoryItems : [];
        for (let idx = 0; idx < fItems.length; idx++) {
          const item = fItems[idx];
          if (!item.jobOrderPlanned) continue;
          const allocs = Array.isArray(item.contractorAllocations)
            ? item.contractorAllocations
            : [];
          for (let aIdx = 0; aIdx < allocs.length; aIdx++) {
            const alloc = allocs[aIdx];
            const isAllocPlanned =
              alloc.planned !== undefined ? Boolean(alloc.planned) : Boolean(item.jobOrderPlanned);
            if (!isAllocPlanned || !alloc.contractorName || !(Number(alloc.qty) > 0)) continue;
            const autoId = `plan__${order.id}__${item.id || idx}__${aIdx}`;
            if (existingIds.has(autoId)) continue;

            const l = Number(item.lengthCm) || 0;
            const w = Number(item.widthCm) || 0;
            const h = Number(item.heightCm) || 0;
            const sizeStr =
              l > 0 || w > 0 || h > 0
                ? `${l.toFixed(2)}x${w.toFixed(2)}x${h.toFixed(2)} CM`
                : "";
            const cbmVal = Number(item.cbmPerPc) || 0;
            const cbmStr = cbmVal > 0 ? `${cbmVal.toFixed(4)} CBM` : "";
            const finishStr =
              [item.woodFinish, item.metalFinish].filter(Boolean).join(" / ") ||
              item.finish ||
              "";
            const aliasStr = [item.itemCode, item.buyerCode].filter(Boolean).join(" / ");
            const descLines = [
              item.material || "",
              sizeStr ? `Size : ${sizeStr}` : "",
            ]
              .filter(Boolean)
              .join("\n");

            try {
              await axiosInstance.post("/purchase/job-orders", {
                id: autoId,
                keepExistingJobNo: true,
                jobNo: "",
                jobDate: todayIso,
                deliveryDate: alloc.targetDate || order.exFactoryDate || todayIso,
                contractorName: alloc.contractorName,
                contractorAddress: alloc.department ? `Dept: ${alloc.department}` : "",
                aliasCode: aliasStr,
                description: item.description || "",
                size: sizeStr,
                cbm: cbmStr,
                finish: finishStr,
                jobQty: Number(alloc.qty) || 0,
                processName: alloc.process || "",
                productImage: item.picture || "",
                items: [
                  {
                    bpo: order.poNumber || "",
                    so: order.factoryList || order.orderId || "",
                    bsku: item.buyerCode
                      ? `0 / ${item.buyerCode}`
                      : item.itemCode || "",
                    description: descLines || item.description || "",
                    qty: String(alloc.qty),
                    rate: "0.00",
                  },
                ],
                remarks: alloc.type === "Company Manpower" ? "Company Manpower" : "",
                subTotal: 0,
                grandTotal: 0,
              });
              existingIds.add(autoId);
              createdAny = true;
            } catch {
              // ignore individual auto-sync failure
            }
          }
        }
      }

      if (createdAny) {
        const refreshed = await axiosInstance
          .get("/purchase/job-orders")
          .catch(() => ({ data: { data: joList } }));
        joList = Array.isArray(refreshed.data?.data) ? refreshed.data.data : joList;
      }

      setSavedOrders(joList);
      if (!editingId) {
        setJobNo((prev) =>
          prev === generateDefaultJobNo(0) ? generateDefaultJobNo(joList.length) : prev
        );
      }

      const lookupRows = Array.isArray(lookupsRes.data?.data) ? lookupsRes.data.data : [];
      const cList = Array.from(
        new Set<string>(
          lookupRows
            .filter(
              (r: any) =>
                (r.category === "contractor" || r.category === "company_manpower") && r.name
            )
            .map((r: any) => String(r.name).trim())
        )
      ).sort((a, b) => a.localeCompare(b));
      setContractors(cList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const plannedOptions = useMemo<PlannedOption[]>(() => {
    const opts: PlannedOption[] = [];
    for (const order of plannedOrders) {
      const fItems = Array.isArray(order.factoryItems) ? order.factoryItems : [];
      fItems.forEach((item, idx) => {
        const allocs =
          Array.isArray(item.contractorAllocations) && item.contractorAllocations.length > 0
            ? item.contractorAllocations
            : item.contractorName
            ? [{ contractorName: item.contractorName, qty: Number(item.qty) || 0 }]
            : [];

        if (allocs.length > 0) {
          allocs.forEach((alloc: any, aIdx) => {
            if (!alloc.contractorName) return;
            const skuLabel = item.itemCode || item.buyerCode || `SKU-${idx + 1}`;
            const orderRef = order.factoryList || order.orderId || order.poNumber || "Order";
            const qtyVal = Number(alloc.qty) || Number(item.qty) || 0;
            opts.push({
              key: `${order.id}__${item.id || idx}__${aIdx}`,
              label: `${orderRef} | ${skuLabel} (${item.description || "Item"}) → ${alloc.contractorName} — Qty: ${qtyVal}`,
              order,
              item,
              contractorName: alloc.contractorName,
              qty: qtyVal,
              process: alloc.process || "",
              targetDate: alloc.targetDate || "",
            });
          });
        } else {
          const skuLabel = item.itemCode || item.buyerCode || `SKU-${idx + 1}`;
          const orderRef = order.factoryList || order.orderId || order.poNumber || "Order";
          const qtyVal = Number(item.qty) || 0;
          opts.push({
            key: `${order.id}__${item.id || idx}__unassigned`,
            label: `${orderRef} | ${skuLabel} (${item.description || "Item"}) — Qty: ${qtyVal}`,
            order,
            item,
            contractorName: "",
            qty: qtyVal,
          });
        }
      });
    }
    return opts;
  }, [plannedOrders]);

  const handleSelectPlannedOption = (key: string) => {
    setSelectedPlanKey(key);
    const found = plannedOptions.find((o) => o.key === key);
    if (!found) return;

    const { order, item, contractorName: cName, qty } = found;
    if (cName) setContractorName(cName);

    const aliasStr = [item.itemCode, item.buyerCode].filter(Boolean).join(" / ");
    setAliasCode(aliasStr);
    setDescription(item.description || "");

    const l = Number(item.lengthCm) || 0;
    const w = Number(item.widthCm) || 0;
    const h = Number(item.heightCm) || 0;
    const sizeStr =
      l > 0 || w > 0 || h > 0
        ? `${l.toFixed(2)}x${w.toFixed(2)}x${h.toFixed(2)} CM`
        : "";
    setSize(sizeStr);

    const cbmVal = Number(item.cbmPerPc) || 0;
    setCbm(cbmVal > 0 ? `${cbmVal.toFixed(4)} CBM` : "");

    const finishStr =
      [item.woodFinish, item.metalFinish].filter(Boolean).join(" / ") ||
      item.finish ||
      "";
    setFinish(finishStr);
    setJobQty(qty > 0 ? String(qty) : "");
    setProcessName(found.process || "");
    setProductImage(item.picture || "");

    if (found.targetDate) {
      setDeliveryDate(found.targetDate);
    } else if (order.exFactoryDate) {
      const parsed = new Date(order.exFactoryDate);
      if (!Number.isNaN(parsed.getTime())) {
        const y = parsed.getFullYear();
        const m = String(parsed.getMonth() + 1).padStart(2, "0");
        const d = String(parsed.getDate()).padStart(2, "0");
        setDeliveryDate(`${y}-${m}-${d}`);
      }
    }

    const descLines = [
      item.material || "",
      sizeStr ? `Size : ${sizeStr}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    setItems([
      {
        bpo: order.poNumber || "",
        so: order.factoryList || order.orderId || "",
        bsku: item.buyerCode ? `0 / ${item.buyerCode}` : item.itemCode || "",
        description: descLines || item.description || "",
        qty: qty > 0 ? String(qty) : "",
        rate: "0.00",
      },
    ]);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProductImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateLineItem = (idx: number, field: keyof JobOrderLineItem, value: string) => {
    setItems((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const addLineItem = () => {
    setItems((prev) => [...prev, createEmptyLine()]);
  };

  const removeLineItem = (idx: number) => {
    setItems((prev) => {
      if (prev.length <= 1) return [createEmptyLine()];
      return prev.filter((_, i) => i !== idx);
    });
  };

  const subTotal = useMemo(() => {
    return items.reduce((sum, row) => {
      const q = Number(row.qty) || 0;
      const r = Number(row.rate) || 0;
      return sum + q * r;
    }, 0);
  }, [items]);

  const grandTotal = subTotal;

  const resetForm = (nextCount?: number) => {
    setEditingId("");
    setSelectedPlanKey("");
    setContractorName("");
    setContractorAddress("");
    setBatchNo("");
    setContactNo("");
    setAliasCode("");
    setDescription("");
    setSize("");
    setCbm("");
    setFinish("");
    setJobQty("");
    setProcessName("");
    setProductImage("");
    setJobNo(generateDefaultJobNo(nextCount ?? savedOrders.length));
    setJobDate(getTodayIso());
    setDeliveryDate(getTodayIso());
    setFloorManager("");
    setSupervisor("");
    setDeliveryAddress("");
    setItems([createEmptyLine()]);
    setRemarks("");
  };

  const handleSave = async () => {
    if (!jobNo.trim()) {
      alert("Please enter Job No.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        id: editingId || undefined,
        jobNo: jobNo.trim(),
        jobDate,
        deliveryDate,
        contractorName: contractorName.trim(),
        contractorAddress: contractorAddress.trim(),
        batchNo: batchNo.trim(),
        contactNo: contactNo.trim(),
        aliasCode: aliasCode.trim(),
        description: description.trim(),
        size: size.trim(),
        cbm: cbm.trim(),
        finish: finish.trim(),
        jobQty: Number(jobQty) || 0,
        processName: processName.trim(),
        productImage,
        floorManager: floorManager.trim(),
        supervisor: supervisor.trim(),
        deliveryAddress: deliveryAddress.trim(),
        items,
        remarks: remarks.trim(),
        subTotal,
        grandTotal,
      };

      const res = await axiosInstance.post("/purchase/job-orders", payload);
      const saved: JobOrderRecord = res.data?.data;
      if (saved?.id) {
        setEditingId(saved.id);
      }
      await loadData();
      showToast(`Job Order "${jobNo.trim()}" saved successfully.`);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save Job Order.");
    } finally {
      setSaving(false);
    }
  };

  const handleEditSaved = (rec: JobOrderRecord) => {
    setEditingId(rec.id);
    setJobNo(rec.jobNo || "");
    setJobDate(rec.jobDate || getTodayIso());
    setDeliveryDate(rec.deliveryDate || "");
    setContractorName(rec.contractorName || "");
    setContractorAddress(rec.contractorAddress || "");
    setBatchNo(rec.batchNo || "");
    setContactNo(rec.contactNo || "");
    setAliasCode(rec.aliasCode || "");
    setDescription(rec.description || "");
    setSize(rec.size || "");
    setCbm(rec.cbm || "");
    setFinish(rec.finish || "");
    setJobQty(rec.jobQty ? String(rec.jobQty) : "");
    setProcessName(rec.processName || "");
    setProductImage(rec.productImage || "");
    setFloorManager(rec.floorManager || "");
    setSupervisor(rec.supervisor || "");
    setDeliveryAddress(rec.deliveryAddress || "");
    setItems(
      Array.isArray(rec.items) && rec.items.length > 0
        ? rec.items.map((r) => ({
            bpo: r.bpo || "",
            so: r.so || "",
            bsku: r.bsku || "",
            description: r.description || "",
            qty: r.qty !== undefined && r.qty !== null ? String(r.qty) : "",
            rate: r.rate !== undefined && r.rate !== null ? String(r.rate) : "0.00",
          }))
        : [createEmptyLine()]
    );
    setRemarks(rec.remarks || "");
    setShowSavedList(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteSaved = async (rec: JobOrderRecord) => {
    if (!window.confirm(`Delete Job Order ${rec.jobNo}?`)) return;
    try {
      await axiosInstance.delete(`/purchase/job-orders/${rec.id}`);
      if (editingId === rec.id) {
        resetForm(Math.max(0, savedOrders.length - 1));
      }
      await loadData();
      showToast(`Deleted ${rec.jobNo}`);
    } catch {
      alert("Failed to delete Job Order.");
    }
  };

  const handlePrintVoucher = (record?: JobOrderRecord) => {
    const data = record
      ? {
          jobNo: record.jobNo,
          jobDate: record.jobDate,
          deliveryDate: record.deliveryDate,
          contractorName: record.contractorName,
          contractorAddress: record.contractorAddress,
          batchNo: record.batchNo,
          contactNo: record.contactNo,
          aliasCode: record.aliasCode,
          description: record.description,
          size: record.size,
          cbm: record.cbm,
          finish: record.finish,
          jobQty: String(record.jobQty || ""),
          processName: record.processName,
          productImage: record.productImage,
          floorManager: record.floorManager,
          supervisor: record.supervisor,
          deliveryAddress: record.deliveryAddress,
          items: record.items || [],
          remarks: record.remarks,
          subTotal: record.subTotal,
          grandTotal: record.grandTotal,
        }
      : {
          jobNo,
          jobDate,
          deliveryDate,
          contractorName,
          contractorAddress,
          batchNo,
          contactNo,
          aliasCode,
          description,
          size,
          cbm,
          finish,
          jobQty,
          processName,
          productImage,
          floorManager,
          supervisor,
          deliveryAddress,
          items,
          remarks,
          subTotal,
          grandTotal,
        };

    const logoUrl = `${window.location.origin}/logo.jpg`;
    const rowsHtml = (data.items.length > 0 ? data.items : [createEmptyLine()])
      .map((row) => {
        const q = Number(row.qty) || 0;
        const r = Number(row.rate) || 0;
        const tot = (q * r).toFixed(2);
        return `
          <tr>
            <td style="text-align:center;">${escapeHtml(row.bpo)}</td>
            <td style="text-align:center;">${escapeHtml(row.so)}</td>
            <td style="text-align:center;">${escapeHtml(row.bsku)}</td>
            <td style="white-space:pre-line;">${escapeHtml(row.description)}</td>
            <td style="text-align:center;">${escapeHtml(String(row.qty || ""))}</td>
            <td style="text-align:right;">${r.toFixed(2)}</td>
            <td style="text-align:right;">${tot}</td>
          </tr>
        `;
      })
      .join("");

    const rightHeaderAddr = [data.contractorName, data.contractorAddress]
      .filter(Boolean)
      .join(" — ");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Job Order - ${escapeHtml(data.jobNo)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; color: #111; }
    body { margin: 0; padding: 12px; background: #fff; }
    .sheet {
      width: 100%;
      max-width: 780px;
      min-height: 1020px;
      margin: 0 auto;
      border: 1.5px solid #111;
      display: flex;
      flex-direction: column;
    }
    .top-header {
      display: flex;
      border-bottom: 1.5px solid #111;
    }
    .top-left {
      width: 50%;
      padding: 8px 10px;
      border-right: 1.5px solid #111;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .top-left img {
      height: 36px;
      object-fit: contain;
      object-position: left;
      margin-bottom: 4px;
    }
    .company-name {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.3px;
    }
    .top-right {
      width: 50%;
      padding: 6px 10px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      font-size: 11px;
    }
    .top-right-addr {
      text-align: right;
      font-weight: 700;
      font-size: 11px;
      margin-bottom: 10px;
    }
    .top-right-meta div {
      margin-top: 3px;
      font-weight: 600;
    }
    .info-section {
      display: flex;
      border-bottom: 1.5px solid #111;
      font-size: 11px;
    }
    .info-left {
      width: 48%;
      padding: 6px 10px;
      border-right: 1px solid #111;
    }
    .info-mid {
      width: 18%;
      padding: 6px;
      border-right: 1px solid #111;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .info-mid img {
      max-width: 100%;
      max-height: 110px;
      object-fit: contain;
    }
    .info-right {
      width: 34%;
      padding: 6px 10px;
    }
    .kv-table {
      width: 100%;
      border-collapse: collapse;
    }
    .kv-table td {
      padding: 2px 3px;
      vertical-align: top;
      font-size: 11px;
    }
    .kv-label {
      width: 92px;
      font-weight: 600;
      white-space: nowrap;
    }
    .kv-colon {
      width: 10px;
      font-weight: 700;
    }
    .kv-val {
      font-weight: 700;
    }
    .items-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    table.items-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    table.items-table th {
      background: #DCE4F0;
      border-bottom: 1.5px solid #111;
      border-right: 1px solid #111;
      padding: 5px 6px;
      font-weight: 700;
      text-align: center;
    }
    table.items-table th:last-child,
    table.items-table td:last-child {
      border-right: none;
    }
    table.items-table td {
      border-bottom: 1px solid #111;
      border-right: 1px solid #111;
      padding: 6px;
      vertical-align: top;
    }
    .footer-bar {
      border-top: 1.5px solid #111;
      padding: 6px 10px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      font-size: 11px;
      margin-top: auto;
    }
    .totals-box {
      text-align: right;
      font-weight: 700;
      line-height: 1.6;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-header">
      <div class="top-left">
        <img src="${logoUrl}" alt="Laxmi Ideal Interiors" onerror="this.style.display='none'" />
        <div class="company-name">LAXMI IDEAL INTERIORS</div>
      </div>
      <div class="top-right">
        <div class="top-right-addr">${escapeHtml(rightHeaderAddr)}</div>
        <div class="top-right-meta">
          <div>Batch No. : ${escapeHtml(data.batchNo)}</div>
          <div>Contact No : ${escapeHtml(data.contactNo)}</div>
        </div>
      </div>
    </div>

    <div class="info-section">
      <div class="info-left">
        <table class="kv-table">
          <tr><td class="kv-label">Alias Code</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(data.aliasCode)}</td></tr>
          <tr><td class="kv-label">Description</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(data.description)}</td></tr>
          <tr>
            <td class="kv-label">Size</td><td class="kv-colon">:</td>
            <td class="kv-val">
              <span>${escapeHtml(data.size)}</span>
              ${data.cbm ? `<span style="margin-left:14px;">CBM ${escapeHtml(data.cbm)}</span>` : ""}
            </td>
          </tr>
          <tr><td class="kv-label">Finish</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(data.finish)}</td></tr>
          <tr><td class="kv-label">Job Qty</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(data.jobQty)}</td></tr>
          <tr><td class="kv-label">Process</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(data.processName)}</td></tr>
        </table>
      </div>
      <div class="info-mid">
        ${data.productImage ? `<img src="${data.productImage}" alt="Product" />` : `<span style="color:#94A3B8;font-size:10px;">No Image</span>`}
      </div>
      <div class="info-right">
        <table class="kv-table">
          <tr><td class="kv-label">Job No</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(data.jobNo)}</td></tr>
          <tr><td class="kv-label">Job Date</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(formatDisplayDate(data.jobDate))}</td></tr>
          <tr><td class="kv-label">Delivery Date</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(formatDisplayDate(data.deliveryDate))}</td></tr>
          <tr><td class="kv-label">Floor Manager</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(data.floorManager)}</td></tr>
          <tr><td class="kv-label">Supervisor</td><td class="kv-colon">:</td><td class="kv-val">${escapeHtml(data.supervisor)}</td></tr>
          <tr><td colspan="3" style="padding-top:4px;text-align:center;font-weight:600;">Delivery Address</td></tr>
          <tr><td colspan="3" style="font-weight:700;">${escapeHtml(data.deliveryAddress)}</td></tr>
        </table>
      </div>
    </div>

    <div class="items-wrap">
      <table class="items-table">
        <thead>
          <tr>
            <th style="width:10%;">BPO#</th>
            <th style="width:16%;">SO#</th>
            <th style="width:14%;">BSKU#</th>
            <th style="width:34%;">Description</th>
            <th style="width:8%;">Qty</th>
            <th style="width:9%;">Rate</th>
            <th style="width:9%;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>

    <div class="footer-bar">
      <div><strong>Remarks :</strong> ${escapeHtml(data.remarks)}</div>
      <div class="totals-box">
        <div>${Number(data.subTotal || 0).toFixed(2)}</div>
        <div>${Number(data.grandTotal || 0).toFixed(2)}</div>
      </div>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const w = window.open("", "_blank", "width=900,height=1050");
    if (!w) {
      alert("Popup blocked. Please allow popups to print the Job Order.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const inlineInputStyle: React.CSSProperties = {
    width: "100%",
    padding: "4px 8px",
    border: "1px solid #CBD5E1",
    borderRadius: 4,
    fontSize: 12.5,
    fontWeight: 600,
    color: "#0F172A",
    background: "#FFFFFF",
    outline: "none",
  };

  const tableInputStyle: React.CSSProperties = {
    width: "100%",
    padding: "6px 8px",
    border: "1px solid #CBD5E1",
    borderRadius: 4,
    fontSize: 12.5,
    color: "#0F172A",
    background: "#FFFFFF",
    outline: "none",
    boxSizing: "border-box",
  };

  return (
    <div style={{ padding: "20px 28px", maxWidth: 1280, margin: "0 auto" }}>
      {/* Top Page Header & Action Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 12, color: "#64748B", fontWeight: 600, marginBottom: 2 }}>
            Production / PPIC / JOB Order
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#0F172A" }}>
            JOB Order
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => {
              if (showSavedList) {
                resetForm();
                setShowSavedList(false);
              } else {
                setShowSavedList(true);
              }
            }}
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: showSavedList ? "#0D9488" : "#FFFFFF",
              color: showSavedList ? "#FFFFFF" : "#1E293B",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {showSavedList ? "+ New Job Order" : `Job Orders List (${savedOrders.length})`}
          </button>

          {!showSavedList && (
            <>
              <button
                type="button"
                onClick={() => resetForm()}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#334155",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => handlePrintVoucher()}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "1px solid #0F766E",
                  background: "#F0FDFA",
                  color: "#0F766E",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Print / PDF
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  padding: "8px 18px",
                  borderRadius: 8,
                  border: "none",
                  background: saving ? "#94A3B8" : "#0D9488",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: saving ? "not-allowed" : "pointer",
                }}
              >
                {saving ? "Saving..." : editingId ? "Update Job Order" : "Save Job Order"}
              </button>
            </>
          )}
        </div>
      </div>

      {toast && (
        <div
          style={{
            marginBottom: 14,
            padding: "10px 14px",
            borderRadius: 8,
            background: "#ECFDF5",
            border: "1px solid #6EE7B7",
            color: "#065F46",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {toast}
        </div>
      )}

      {showSavedList ? (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            overflow: "hidden",
            boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
          }}
        >
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={{ padding: "11px 14px", textAlign: "left", color: "#475569", fontWeight: 700 }}>Job No</th>
                  <th style={{ padding: "11px 14px", textAlign: "left", color: "#475569", fontWeight: 700 }}>Job Date</th>
                  <th style={{ padding: "11px 14px", textAlign: "left", color: "#475569", fontWeight: 700 }}>Delivery Date</th>
                  <th style={{ padding: "11px 14px", textAlign: "left", color: "#475569", fontWeight: 700 }}>Contractor</th>
                  <th style={{ padding: "11px 14px", textAlign: "left", color: "#475569", fontWeight: 700 }}>Alias Code</th>
                  <th style={{ padding: "11px 14px", textAlign: "left", color: "#475569", fontWeight: 700 }}>Description</th>
                  <th style={{ padding: "11px 14px", textAlign: "right", color: "#475569", fontWeight: 700 }}>Job Qty</th>
                  <th style={{ padding: "11px 14px", textAlign: "right", color: "#475569", fontWeight: 700 }}>Grand Total</th>
                  <th style={{ padding: "11px 14px", textAlign: "center", color: "#475569", fontWeight: 700 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} style={{ padding: 32, textAlign: "center", color: "#64748B" }}>
                      Loading saved Job Orders...
                    </td>
                  </tr>
                ) : savedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: 32, textAlign: "center", color: "#64748B" }}>
                      No Job Orders saved yet.
                    </td>
                  </tr>
                ) : (
                  savedOrders.map((rec) => (
                    <tr key={rec.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: "#0F172A" }}>{rec.jobNo}</td>
                      <td style={{ padding: "10px 14px", color: "#334155" }}>{formatDisplayDate(rec.jobDate)}</td>
                      <td style={{ padding: "10px 14px", color: "#334155" }}>{formatDisplayDate(rec.deliveryDate)}</td>
                      <td style={{ padding: "10px 14px", color: "#334155" }}>{rec.contractorName || "—"}</td>
                      <td style={{ padding: "10px 14px", color: "#334155" }}>{rec.aliasCode || "—"}</td>
                      <td style={{ padding: "10px 14px", color: "#334155" }}>{rec.description || "—"}</td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 600 }}>{rec.jobQty}</td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 700 }}>
                        {Number(rec.grandTotal || 0).toFixed(2)}
                      </td>
                      <td style={{ padding: "10px 14px", textAlign: "center" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => setViewingOrder(rec)}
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
                            onClick={() => handleEditSaved(rec)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 6,
                              border: "1px solid #CBD5E1",
                              background: "#FFFFFF",
                              color: "#1E293B",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintVoucher(rec)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 6,
                              border: "1px solid #0F766E",
                              background: "#F0FDFA",
                              color: "#0F766E",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Print
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSaved(rec)}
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
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Optional Auto-Fill Bar from Job Order Planning */}
          <div
            style={{
              background: "#F8FAFC",
              border: "1px solid #E2E8F0",
              borderRadius: 10,
              padding: "12px 16px",
              marginBottom: 16,
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <label
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: "#334155",
                whiteSpace: "nowrap",
              }}
            >
              Load from Job Order Planning:
            </label>
            <select
              value={selectedPlanKey}
              onChange={(e) => handleSelectPlannedOption(e.target.value)}
              style={{
                flex: 1,
                minWidth: 260,
                padding: "7px 10px",
                borderRadius: 6,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                fontSize: 13,
                color: "#0F172A",
              }}
            >
              <option value="">-- Select Planned Order / SKU / Contractor --</option>
              {plannedOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Exact Laxmi Ideal Interiors Job Order Voucher Form */}
          <div
            style={{
              background: "#FFFFFF",
              border: "2px solid #1E293B",
              borderRadius: 4,
              boxShadow: "0 4px 16px rgba(15, 23, 42, 0.06)",
              overflow: "hidden",
            }}
          >
            {/* TOP HEADER: Left Company Logo & Name | Right Contractor/Address + Batch No + Contact No */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                borderBottom: "1.5px solid #1E293B",
              }}
            >
              {/* Left */}
              <div
                style={{
                  padding: "14px 18px",
                  borderRight: "1.5px solid #1E293B",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <img
                  src="/logo.jpg"
                  alt="Laxmi Ideal Interiors"
                  style={{ height: 42, width: "fit-content", objectFit: "contain" }}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    color: "#0F172A",
                    letterSpacing: "0.4px",
                  }}
                >
                  LAXMI IDEAL INTERIORS
                </div>
              </div>

              {/* Right */}
              <div
                style={{
                  padding: "12px 18px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 8 }}>
                  <select
                    value={contractorName}
                    onChange={(e) => setContractorName(e.target.value)}
                    style={inlineInputStyle}
                    aria-label="Contractor Name"
                  >
                    <option value="">-- Contractor Name --</option>
                    {contractors.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    {contractorName && !contractors.includes(contractorName) && (
                      <option value={contractorName}>{contractorName}</option>
                    )}
                  </select>
                  <input
                    type="text"
                    value={contractorAddress}
                    onChange={(e) => setContractorAddress(e.target.value)}
                    placeholder="Contractor / Factory Address"
                    style={{ ...inlineInputStyle, textAlign: "right" }}
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: 6, alignItems: "center" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Batch No. :</span>
                  <input
                    type="text"
                    value={batchNo}
                    onChange={(e) => setBatchNo(e.target.value)}
                    style={inlineInputStyle}
                  />
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Contact No :</span>
                  <input
                    type="text"
                    value={contactNo}
                    onChange={(e) => setContactNo(e.target.value)}
                    style={inlineInputStyle}
                  />
                </div>
              </div>
            </div>

            {/* MIDDLE 3-COLUMN INFO BLOCK */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1.35fr 0.65fr 1fr",
                borderBottom: "1.5px solid #1E293B",
              }}
            >
              {/* Left Column: Alias Code, Description, Size + CBM, Finish, Job Qty, Process */}
              <div
                style={{
                  padding: "12px 16px",
                  borderRight: "1.5px solid #1E293B",
                  display: "grid",
                  gridTemplateColumns: "100px 1fr",
                  gap: "7px 8px",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Alias Code :</span>
                <input
                  type="text"
                  value={aliasCode}
                  onChange={(e) => setAliasCode(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Description :</span>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Size :</span>
                <div style={{ display: "grid", gridTemplateColumns: "1.2fr auto 0.8fr", gap: 6, alignItems: "center" }}>
                  <input
                    type="text"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    style={inlineInputStyle}
                  />
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#1E293B" }}>CBM</span>
                  <input
                    type="text"
                    value={cbm}
                    onChange={(e) => setCbm(e.target.value)}
                    style={inlineInputStyle}
                  />
                </div>

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Finish :</span>
                <input
                  type="text"
                  value={finish}
                  onChange={(e) => setFinish(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Job Qty :</span>
                <input
                  type="number"
                  min={0}
                  value={jobQty}
                  onChange={(e) => setJobQty(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Process :</span>
                <input
                  type="text"
                  value={processName}
                  onChange={(e) => setProcessName(e.target.value)}
                  style={inlineInputStyle}
                />
              </div>

              {/* Center Column: Product Image */}
              <div
                style={{
                  padding: 12,
                  borderRight: "1.5px solid #1E293B",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <div
                  onClick={() => imageInputRef.current?.click()}
                  style={{
                    width: "100%",
                    height: 150,
                    border: "1px dashed #94A3B8",
                    borderRadius: 6,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    overflow: "hidden",
                    background: "#F8FAFC",
                  }}
                  title="Click to upload product image"
                >
                  {productImage ? (
                    <img
                      src={productImage}
                      alt="Product"
                      style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                    />
                  ) : (
                    <span style={{ fontSize: 12, color: "#64748B", fontWeight: 600, textAlign: "center", padding: 8 }}>
                      Click to Upload Image
                    </span>
                  )}
                </div>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  style={{ display: "none" }}
                />
                {productImage && (
                  <button
                    type="button"
                    onClick={() => setProductImage("")}
                    style={{
                      fontSize: 11,
                      padding: "2px 8px",
                      borderRadius: 4,
                      border: "1px solid #CBD5E1",
                      background: "#FFFFFF",
                      color: "#64748B",
                      cursor: "pointer",
                    }}
                  >
                    Remove Image
                  </button>
                )}
              </div>

              {/* Right Column: Job No, Job Date, Delivery Date, Floor Manager, Supervisor, Delivery Address */}
              <div
                style={{
                  padding: "12px 16px",
                  display: "grid",
                  gridTemplateColumns: "105px 1fr",
                  gap: "7px 8px",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Job No :</span>
                <input
                  type="text"
                  value={jobNo}
                  onChange={(e) => setJobNo(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Job Date :</span>
                <input
                  type="date"
                  value={jobDate}
                  onChange={(e) => setJobDate(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Delivery Date :</span>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Floor Manager :</span>
                <input
                  type="text"
                  value={floorManager}
                  onChange={(e) => setFloorManager(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Supervisor :</span>
                <input
                  type="text"
                  value={supervisor}
                  onChange={(e) => setSupervisor(e.target.value)}
                  style={inlineInputStyle}
                />

                <span style={{ fontSize: 12.5, fontWeight: 700, color: "#1E293B" }}>Delivery Address :</span>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  style={inlineInputStyle}
                />
              </div>
            </div>

            {/* LINE ITEMS TABLE */}
            <div style={{ minHeight: 280, display: "flex", flexDirection: "column" }}>
              <div style={{ overflowX: "auto" }}>
                <table
                  data-no-enhance="true"
                  style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}
                >
                  <thead>
                    <tr style={{ background: "#DCE4F0", borderBottom: "1.5px solid #1E293B" }}>
                      <th
                        style={{
                          padding: "8px 10px",
                          borderRight: "1px solid #1E293B",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#0F172A",
                          width: "11%",
                        }}
                      >
                        BPO#
                      </th>
                      <th
                        style={{
                          padding: "8px 10px",
                          borderRight: "1px solid #1E293B",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#0F172A",
                          width: "15%",
                        }}
                      >
                        SO#
                      </th>
                      <th
                        style={{
                          padding: "8px 10px",
                          borderRight: "1px solid #1E293B",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#0F172A",
                          width: "13%",
                        }}
                      >
                        BSKU#
                      </th>
                      <th
                        style={{
                          padding: "8px 10px",
                          borderRight: "1px solid #1E293B",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#0F172A",
                          width: "33%",
                        }}
                      >
                        Description
                      </th>
                      <th
                        style={{
                          padding: "8px 10px",
                          borderRight: "1px solid #1E293B",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#0F172A",
                          width: "8%",
                        }}
                      >
                        Qty
                      </th>
                      <th
                        style={{
                          padding: "8px 10px",
                          borderRight: "1px solid #1E293B",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#0F172A",
                          width: "9%",
                        }}
                      >
                        Rate
                      </th>
                      <th
                        style={{
                          padding: "8px 10px",
                          borderRight: "1px solid #1E293B",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#0F172A",
                          width: "9%",
                        }}
                      >
                        Total
                      </th>
                      <th style={{ width: 38 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row, idx) => {
                      const rowTotal = ((Number(row.qty) || 0) * (Number(row.rate) || 0)).toFixed(2);
                      return (
                        <tr key={idx} style={{ borderBottom: "1px solid #1E293B" }}>
                          <td style={{ padding: 6, borderRight: "1px solid #1E293B", verticalAlign: "top" }}>
                            <input
                              type="text"
                              value={row.bpo}
                              onChange={(e) => updateLineItem(idx, "bpo", e.target.value)}
                              style={{ ...tableInputStyle, textAlign: "center" }}
                            />
                          </td>
                          <td style={{ padding: 6, borderRight: "1px solid #1E293B", verticalAlign: "top" }}>
                            <input
                              type="text"
                              value={row.so}
                              onChange={(e) => updateLineItem(idx, "so", e.target.value)}
                              style={{ ...tableInputStyle, textAlign: "center" }}
                            />
                          </td>
                          <td style={{ padding: 6, borderRight: "1px solid #1E293B", verticalAlign: "top" }}>
                            <input
                              type="text"
                              value={row.bsku}
                              onChange={(e) => updateLineItem(idx, "bsku", e.target.value)}
                              style={{ ...tableInputStyle, textAlign: "center" }}
                            />
                          </td>
                          <td style={{ padding: 6, borderRight: "1px solid #1E293B", verticalAlign: "top" }}>
                            <textarea
                              rows={3}
                              value={row.description}
                              onChange={(e) => updateLineItem(idx, "description", e.target.value)}
                              style={{ ...tableInputStyle, resize: "vertical", fontFamily: "inherit" }}
                            />
                          </td>
                          <td style={{ padding: 6, borderRight: "1px solid #1E293B", verticalAlign: "top" }}>
                            <input
                              type="number"
                              min={0}
                              value={row.qty}
                              onChange={(e) => updateLineItem(idx, "qty", e.target.value)}
                              style={{ ...tableInputStyle, textAlign: "center" }}
                            />
                          </td>
                          <td style={{ padding: 6, borderRight: "1px solid #1E293B", verticalAlign: "top" }}>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={row.rate}
                              onChange={(e) => updateLineItem(idx, "rate", e.target.value)}
                              style={{ ...tableInputStyle, textAlign: "right" }}
                            />
                          </td>
                          <td
                            style={{
                              padding: "10px 8px",
                              borderRight: "1px solid #1E293B",
                              verticalAlign: "top",
                              textAlign: "right",
                              fontWeight: 700,
                              color: "#0F172A",
                            }}
                          >
                            {rowTotal}
                          </td>
                          <td style={{ padding: 6, textAlign: "center", verticalAlign: "top" }}>
                            <button
                              type="button"
                              onClick={() => removeLineItem(idx)}
                              title="Remove row"
                              style={{
                                border: "none",
                                background: "transparent",
                                color: "#DC2626",
                                fontWeight: 800,
                                fontSize: 16,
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
                </table>
              </div>

              <div style={{ padding: "10px 14px" }}>
                <button
                  type="button"
                  onClick={addLineItem}
                  style={{
                    padding: "5px 12px",
                    borderRadius: 6,
                    border: "1px dashed #0D9488",
                    background: "#F0FDFA",
                    color: "#0F766E",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  + Add Row
                </button>
              </div>
            </div>

            {/* FOOTER BAR: Remarks on Left | Sub Total & Grand Total on Right */}
            <div
              style={{
                borderTop: "1.5px solid #1E293B",
                padding: "10px 16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 20,
                background: "#FFFFFF",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}>
                  Remarks :
                </span>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  style={{ ...inlineInputStyle, maxWidth: 460 }}
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "auto 100px",
                  gap: "4px 14px",
                  textAlign: "right",
                  fontSize: 13,
                  fontWeight: 700,
                  color: "#0F172A",
                }}
              >
                <span style={{ color: "#475569", fontWeight: 600 }}>Sub Total</span>
                <span>{subTotal.toFixed(2)}</span>
                <span>Grand Total</span>
                <span>{grandTotal.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* View Job Order Voucher Modal */}
      {viewingOrder && (
        <div
          onClick={() => setViewingOrder(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1400,
            background: "rgba(15, 23, 42, 0.55)",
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
              borderRadius: 12,
              width: "100%",
              maxWidth: 920,
              maxHeight: "92vh",
              overflowY: "auto",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.3)",
              padding: "18px 22px 24px",
            }}
          >
            {/* Modal Toolbar */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                marginBottom: 14,
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 800, color: "#0F172A" }}>
                Job Order — {viewingOrder.jobNo}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingOrder;
                    setViewingOrder(null);
                    handleEditSaved(target);
                  }}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 7,
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    color: "#1E293B",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintVoucher(viewingOrder)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 7,
                    border: "1px solid #0F766E",
                    background: "#F0FDFA",
                    color: "#0F766E",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setViewingOrder(null)}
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

            {/* Read-only Voucher Preview */}
            <div style={{ border: "2px solid #1E293B", borderRadius: 2, background: "#FFFFFF" }}>
              {/* Top Header */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  borderBottom: "1.5px solid #1E293B",
                }}
              >
                <div
                  style={{
                    padding: "12px 16px",
                    borderRight: "1.5px solid #1E293B",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    gap: 4,
                  }}
                >
                  <img
                    src="/logo.jpg"
                    alt="Laxmi Ideal Interiors"
                    style={{ height: 38, width: "fit-content", objectFit: "contain" }}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#0F172A" }}>
                    LAXMI IDEAL INTERIORS
                  </div>
                </div>
                <div
                  style={{
                    padding: "10px 16px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ textAlign: "right", fontWeight: 700, color: "#0F172A" }}>
                    {[viewingOrder.contractorName, viewingOrder.contractorAddress]
                      .filter(Boolean)
                      .join(" — ") || "—"}
                  </div>
                  <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 3 }}>
                    <div>
                      <strong>Batch No. :</strong> {viewingOrder.batchNo || "—"}
                    </div>
                    <div>
                      <strong>Contact No :</strong> {viewingOrder.contactNo || "—"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Middle 3-Column Section */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1.35fr 0.65fr 1fr",
                  borderBottom: "1.5px solid #1E293B",
                  fontSize: 12.5,
                }}
              >
                <div
                  style={{
                    padding: "10px 14px",
                    borderRight: "1.5px solid #1E293B",
                    display: "grid",
                    gridTemplateColumns: "95px 1fr",
                    gap: "5px 8px",
                  }}
                >
                  <span style={{ fontWeight: 600 }}>Alias Code :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.aliasCode || "—"}</span>
                  <span style={{ fontWeight: 600 }}>Description :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.description || "—"}</span>
                  <span style={{ fontWeight: 600 }}>Size :</span>
                  <span style={{ fontWeight: 700 }}>
                    {viewingOrder.size || "—"}
                    {viewingOrder.cbm ? `   CBM ${viewingOrder.cbm}` : ""}
                  </span>
                  <span style={{ fontWeight: 600 }}>Finish :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.finish || "—"}</span>
                  <span style={{ fontWeight: 600 }}>Job Qty :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.jobQty}</span>
                  <span style={{ fontWeight: 600 }}>Process :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.processName || "—"}</span>
                </div>

                <div
                  style={{
                    padding: 10,
                    borderRight: "1.5px solid #1E293B",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {viewingOrder.productImage ? (
                    <img
                      src={viewingOrder.productImage}
                      alt="Product"
                      style={{ maxWidth: "100%", maxHeight: 130, objectFit: "contain" }}
                    />
                  ) : (
                    <span style={{ fontSize: 11.5, color: "#94A3B8" }}>No Image</span>
                  )}
                </div>

                <div
                  style={{
                    padding: "10px 14px",
                    display: "grid",
                    gridTemplateColumns: "105px 1fr",
                    gap: "5px 8px",
                  }}
                >
                  <span style={{ fontWeight: 600 }}>Job No :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.jobNo}</span>
                  <span style={{ fontWeight: 600 }}>Job Date :</span>
                  <span style={{ fontWeight: 700 }}>{formatDisplayDate(viewingOrder.jobDate) || "—"}</span>
                  <span style={{ fontWeight: 600 }}>Delivery Date :</span>
                  <span style={{ fontWeight: 700 }}>
                    {formatDisplayDate(viewingOrder.deliveryDate) || "—"}
                  </span>
                  <span style={{ fontWeight: 600 }}>Floor Manager :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.floorManager || "—"}</span>
                  <span style={{ fontWeight: 600 }}>Supervisor :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.supervisor || "—"}</span>
                  <span style={{ fontWeight: 600 }}>Delivery Address :</span>
                  <span style={{ fontWeight: 700 }}>{viewingOrder.deliveryAddress || "—"}</span>
                </div>
              </div>

              {/* Line Items Table */}
              <div style={{ minHeight: 200 }}>
                <table
                  data-no-enhance="true"
                  style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}
                >
                  <thead>
                    <tr style={{ background: "#DCE4F0", borderBottom: "1.5px solid #1E293B" }}>
                      <th style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center" }}>BPO#</th>
                      <th style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center" }}>SO#</th>
                      <th style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center" }}>BSKU#</th>
                      <th style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center" }}>Description</th>
                      <th style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center" }}>Qty</th>
                      <th style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "right" }}>Rate</th>
                      <th style={{ padding: "7px 8px", textAlign: "right" }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(viewingOrder.items && viewingOrder.items.length > 0
                      ? viewingOrder.items
                      : [createEmptyLine()]
                    ).map((row, idx) => {
                      const q = Number(row.qty) || 0;
                      const r = Number(row.rate) || 0;
                      return (
                        <tr key={idx} style={{ borderBottom: "1px solid #1E293B" }}>
                          <td style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center" }}>
                            {row.bpo || "—"}
                          </td>
                          <td style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center" }}>
                            {row.so || "—"}
                          </td>
                          <td style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center" }}>
                            {row.bsku || "—"}
                          </td>
                          <td
                            style={{
                              padding: "7px 8px",
                              borderRight: "1px solid #1E293B",
                              whiteSpace: "pre-line",
                            }}
                          >
                            {row.description || "—"}
                          </td>
                          <td style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "center", fontWeight: 700 }}>
                            {row.qty || "0"}
                          </td>
                          <td style={{ padding: "7px 8px", borderRight: "1px solid #1E293B", textAlign: "right" }}>
                            {r.toFixed(2)}
                          </td>
                          <td style={{ padding: "7px 8px", textAlign: "right", fontWeight: 700 }}>
                            {(q * r).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Footer */}
              <div
                style={{
                  borderTop: "1.5px solid #1E293B",
                  padding: "8px 14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 12.5,
                }}
              >
                <div>
                  <strong>Remarks :</strong> {viewingOrder.remarks || "—"}
                </div>
                <div style={{ textAlign: "right", fontWeight: 700, lineHeight: 1.6 }}>
                  <div>{Number(viewingOrder.subTotal || 0).toFixed(2)}</div>
                  <div>{Number(viewingOrder.grandTotal || 0).toFixed(2)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
