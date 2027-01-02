import React, { useEffect, useMemo, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import {
  FactoryListItem,
  orderInHandApi,
  OrderInHandRecord,
} from "../../ordermanagement/api/orderInHandApi";

interface ContractorMaster {
  name: string;
  department: string;
  processName: string;
}

interface ContractorAllocation {
  type: "Contractor" | "Company Manpower";
  contractorName: string;
  qty: string;
  department: string;
  process: string;
  targetDate: string;
  planned?: boolean;
}

interface JobOrderPlanRow {
  rowKey: string;
  order: OrderInHandRecord;
  item: FactoryListItem;
  itemIndex: number;
}

function getInitialAllocations(item: FactoryListItem): ContractorAllocation[] {
  if (Array.isArray(item.contractorAllocations) && item.contractorAllocations.length > 0) {
    return item.contractorAllocations.map((a) => ({
      type: a.type === "Company Manpower" ? "Company Manpower" : "Contractor",
      contractorName: String(a.contractorName || ""),
      qty: a.qty !== undefined && a.qty !== null && a.qty !== 0 ? String(a.qty) : "",
      department: String(a.department || ""),
      process: String(a.process || ""),
      targetDate: String(a.targetDate || ""),
      planned: a.planned !== undefined ? Boolean(a.planned) : Boolean(item.jobOrderPlanned),
    }));
  }
  if (item.contractorName) {
    return [
      {
        type: "Contractor",
        contractorName: item.contractorName,
        qty: "",
        department: "",
        process: "",
        targetDate: "",
        planned: Boolean(item.jobOrderPlanned),
      },
    ];
  }
  return [
    {
      type: "Contractor",
      contractorName: "",
      qty: "",
      department: "",
      process: "",
      targetDate: "",
      planned: false,
    },
  ];
}

export default function PpicJobOrderPlanningPage() {
  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const [contractors, setContractors] = useState<ContractorMaster[]>([]);
  const [companyManpowers, setCompanyManpowers] = useState<ContractorMaster[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [draftAllocations, setDraftAllocations] = useState<Record<string, ContractorAllocation[]>>({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [contractorFilter, setContractorFilter] = useState("");
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2400);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [ordersData, lookupsRes, deptsRes] = await Promise.all([
        orderInHandApi.getAll().catch(() => []),
        axiosInstance.get("/purchase/lookups").catch(() => ({ data: { data: [] } })),
        axiosInstance.get("/departments").catch(() => ({ data: { data: [] } })),
      ]);
      const list = Array.isArray(ordersData) ? ordersData : [];
      setOrders(list);

      const initialMap: Record<string, ContractorAllocation[]> = {};
      for (const order of list) {
        (order.factoryItems || []).forEach((item, idx) => {
          const key = `${order.id}__${item.id || idx}`;
          initialMap[key] = getInitialAllocations(item);
        });
      }
      setDraftAllocations(initialMap);

      const lookupRows = Array.isArray(lookupsRes.data?.data) ? lookupsRes.data.data : [];
      const contractorMap = new Map<string, ContractorMaster>();
      lookupRows
        .filter((r: any) => r.category === "contractor" && r.name)
        .forEach((r: any) => {
          const cName = String(r.name).trim();
          if (!cName) return;
          contractorMap.set(cName, {
            name: cName,
            department: String(r.department || "").trim(),
            processName: String(r.process_name || "").trim(),
          });
        });
      setContractors(
        Array.from(contractorMap.values()).sort((a, b) => a.name.localeCompare(b.name))
      );

      const manpowerMap = new Map<string, ContractorMaster>();
      lookupRows
        .filter((r: any) => r.category === "company_manpower" && r.name)
        .forEach((r: any) => {
          const mName = String(r.name).trim();
          if (!mName) return;
          manpowerMap.set(mName, {
            name: mName,
            department: String(r.department || "").trim(),
            processName: String(r.process_name || "").trim(),
          });
        });
      setCompanyManpowers(
        Array.from(manpowerMap.values()).sort((a, b) => a.name.localeCompare(b.name))
      );

      const deptRows = Array.isArray(deptsRes.data?.data)
        ? deptsRes.data.data
        : Array.isArray(deptsRes.data)
        ? deptsRes.data
        : [];
      setDepartments(
        Array.from(
          new Set<string>(deptRows.map((d: any) => String(d.name || "").trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Only orders planned in Production Planning
  const plannedOrders = useMemo(
    () => orders.filter((o) => Boolean(o.planningMonth && o.planningMonth.trim())),
    [orders]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    plannedOrders.forEach((o) => {
      if (o.planningMonth?.trim()) set.add(o.planningMonth.trim());
    });
    return Array.from(set).sort();
  }, [plannedOrders]);

  const skuRows = useMemo<JobOrderPlanRow[]>(() => {
    const q = search.trim().toLowerCase();
    const rows: JobOrderPlanRow[] = [];

    for (const order of plannedOrders) {
      if (monthFilter && (order.planningMonth || "").trim() !== monthFilter) continue;
      const items = Array.isArray(order.factoryItems) ? order.factoryItems : [];
      items.forEach((item, idx) => {
        const rowKey = `${order.id}__${item.id || idx}`;
        const allocs = draftAllocations[rowKey] || getInitialAllocations(item);
        const assignedNames = allocs.map((a) => a.contractorName).filter(Boolean);

        if (contractorFilter && !assignedNames.includes(contractorFilter)) return;
        if (q) {
          const hay = [
            order.factoryList,
            order.orderId,
            order.poNumber,
            order.customerName,
            order.planningMonth,
            item.itemCode,
            item.description,
            ...assignedNames,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return;
        }
        rows.push({
          rowKey,
          order,
          item,
          itemIndex: idx,
        });
      });
    }
    return rows;
  }, [plannedOrders, monthFilter, contractorFilter, search, draftAllocations]);

  const handlePlanAllocation = async (
    orderId: string,
    itemIndex: number,
    rowKey: string,
    allocIdx: number,
    orderQty: number,
    allocs: ContractorAllocation[]
  ) => {
    const targetAlloc = allocs[allocIdx];
    const targetQty = Math.max(0, Number(targetAlloc?.qty) || 0);
    if (!targetAlloc || !targetAlloc.contractorName.trim() || targetQty <= 0) {
      alert("Please select Contractor / Company Manpower and enter Qty before clicking Plan.");
      return;
    }

    const totalAssigned = allocs.reduce((s, a) => s + (Number(a.qty) || 0), 0);
    if (totalAssigned > orderQty) {
      alert(
        `Alert: Total assigned quantity (${totalAssigned}) exceeds Order Quantity (${orderQty})! Please reduce the quantity.`
      );
      return;
    }

    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;

    const nowIso = new Date().toISOString();
    const updatedDraft = allocs.map((a, i) =>
      i === allocIdx ? { ...a, planned: true } : a
    );
    const savedAllocs = updatedDraft.map((a, i) => ({
      type: a.type,
      contractorName: a.contractorName.trim(),
      qty: Math.max(0, Number(a.qty) || 0),
      department: a.department.trim(),
      process: a.process.trim(),
      targetDate: a.targetDate.trim(),
      planned: Boolean(a.planned),
      plannedAt: i === allocIdx ? nowIso : undefined,
    }));

    const nextItems = (targetOrder.factoryItems || []).map((it, idx) =>
      idx === itemIndex
        ? {
            ...it,
            contractorName: savedAllocs.find((a) => a.contractorName)?.contractorName || null,
            contractorAllocations: savedAllocs,
            jobOrderPlanned: savedAllocs.some((a) => a.planned),
            jobOrderPlannedAt: nowIso,
          }
        : it
    );

    setDraftAllocations((prev) => ({ ...prev, [rowKey]: updatedDraft }));
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, factoryItems: nextItems } : o))
    );

    const allocSavingKey = `${rowKey}__${allocIdx}`;
    setSavingKey(allocSavingKey);
    try {
      await orderInHandApi.update(orderId, { factoryItems: nextItems });

      // Automatically create / update Job Order voucher for this specific planned quantity row
      const plannedItem = nextItems[itemIndex];
      const todayIso = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })();
      const l = Number(plannedItem?.lengthCm) || 0;
      const w = Number(plannedItem?.widthCm) || 0;
      const h = Number(plannedItem?.heightCm) || 0;
      const sizeStr =
        l > 0 || w > 0 || h > 0
          ? `${l.toFixed(2)}x${w.toFixed(2)}x${h.toFixed(2)} CM`
          : "";
      const cbmVal = Number(plannedItem?.cbmPerPc) || 0;
      const cbmStr = cbmVal > 0 ? `${cbmVal.toFixed(4)} CBM` : "";
      const finishStr =
        [plannedItem?.woodFinish, plannedItem?.metalFinish].filter(Boolean).join(" / ") ||
        plannedItem?.finish ||
        "";
      const aliasStr = [plannedItem?.itemCode, plannedItem?.buyerCode]
        .filter(Boolean)
        .join(" / ");
      const descLines = [
        plannedItem?.material || "",
        sizeStr ? `Size : ${sizeStr}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const alloc = savedAllocs[allocIdx];
      const autoId = `plan__${orderId}__${plannedItem?.id || itemIndex}__${allocIdx}`;
      await axiosInstance.post("/purchase/job-orders", {
        id: autoId,
        keepExistingJobNo: true,
        jobNo: "",
        jobDate: todayIso,
        deliveryDate: alloc.targetDate || targetOrder.exFactoryDate || todayIso,
        contractorName: alloc.contractorName,
        contractorAddress: alloc.department ? `Dept: ${alloc.department}` : "",
        aliasCode: aliasStr,
        description: plannedItem?.description || "",
        size: sizeStr,
        cbm: cbmStr,
        finish: finishStr,
        jobQty: alloc.qty,
        processName: alloc.process || "",
        productImage: plannedItem?.picture || "",
        items: [
          {
            bpo: targetOrder.poNumber || "",
            so: targetOrder.factoryList || targetOrder.orderId || "",
            bsku: plannedItem?.buyerCode
              ? `0 / ${plannedItem.buyerCode}`
              : plannedItem?.itemCode || "",
            description: descLines || plannedItem?.description || "",
            qty: String(alloc.qty),
            rate: "0.00",
          },
        ],
        remarks: alloc.type === "Company Manpower" ? "Company Manpower" : "",
        subTotal: 0,
        grandTotal: 0,
      });

      showToast(`Qty ${alloc.qty} planned & Job Order auto-created!`);
    } catch {
      alert("Failed to save Job Order plan.");
      await loadData();
    } finally {
      setSavingKey(null);
    }
  };

  const updateRowAllocations = (
    rowKey: string,
    nextAllocs: ContractorAllocation[],
    orderQty: number
  ) => {
    const totalAssigned = nextAllocs.reduce((s, a) => s + (Number(a.qty) || 0), 0);
    setDraftAllocations((prev) => ({ ...prev, [rowKey]: nextAllocs }));
    if (totalAssigned > orderQty) {
      alert(
        `Alert: Total assigned quantity (${totalAssigned}) is greater than Order Quantity (${orderQty})!`
      );
    }
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: 1520,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      <style>{`
        input.no-spin::-webkit-outer-spin-button,
        input.no-spin::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input.no-spin[type=number] {
          -moz-appearance: textfield;
        }
      `}</style>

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

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Production / PPIC / Job Order Planning
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
            Job Order Planning ({skuRows.length})
          </h1>
        </div>

        <button
          type="button"
          onClick={loadData}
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
          ↻ Refresh
        </button>
      </div>

      {/* Filters */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "12px 16px",
          marginBottom: 18,
        }}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Factory List, Order No, Buyer, SKU, Contractor..."
          style={{
            height: 36,
            flex: "1 1 240px",
            padding: "0 12px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            fontSize: 13,
            outline: "none",
          }}
        />

        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          style={filterSelectStyle}
        >
          <option value="">All Planned Months</option>
          {availableMonths.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <select
          value={contractorFilter}
          onChange={(e) => setContractorFilter(e.target.value)}
          style={filterSelectStyle}
        >
          <option value="">All Contractors</option>
          {contractors.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* SKU-wise Job Order Planning Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          overflow: "hidden",
          boxShadow: "0 1px 4px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", minWidth: 1680, fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                <th style={thStyle}>Factory List No</th>
                <th style={thStyle}>Order No</th>
                <th style={thStyle}>Buyer Name</th>
                <th style={thStyle}>Planning Month</th>
                <th style={thStyle}>Ex-Factory Date</th>
                <th style={thStyle}>SKU Code</th>
                <th style={thStyle}>Product / Item Name</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Order Qty</th>
                <th style={{ ...thStyle, minWidth: 155 }}>Type</th>
                <th style={{ ...thStyle, minWidth: 195 }}>Contractor / Manpower Name</th>
                <th style={{ ...thStyle, textAlign: "center", minWidth: 115 }}>Assigned Qty</th>
                <th style={{ ...thStyle, minWidth: 150 }}>Department</th>
                <th style={{ ...thStyle, minWidth: 150 }}>Process</th>
                <th style={{ ...thStyle, minWidth: 155 }}>Target Date</th>
                <th style={{ ...thStyle, textAlign: "center", width: 130 }}>Plan</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={15} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    Loading planned orders...
                  </td>
                </tr>
              ) : skuRows.length === 0 ? (
                <tr>
                  <td colSpan={15} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    No planned orders found from Production Planning.
                  </td>
                </tr>
              ) : (
                skuRows.map(({ rowKey, order, item, itemIndex }) => {
                  const isRowSaving = savingKey?.startsWith(`${rowKey}__`) || false;
                  const orderQty = Number(item.qty) || 0;
                  const allocs = draftAllocations[rowKey] || getInitialAllocations(item);
                  const totalAssigned = allocs.reduce((s, a) => s + (Number(a.qty) || 0), 0);
                  const remaining = orderQty - totalAssigned;
                  const isOver = totalAssigned > orderQty;
                  const rowSpan = allocs.length;

                  return (
                    <React.Fragment key={rowKey}>
                      {allocs.map((alloc, aIdx) => {
                        const isFirst = aIdx === 0;
                        const isLast = aIdx === allocs.length - 1;
                        const isSaving = savingKey === `${rowKey}__${aIdx}` || isRowSaving;
                        const skuType = allocs[0]?.type || "Contractor";
                        const activeMasterList =
                          skuType === "Company Manpower" ? companyManpowers : contractors;
                        const options = Array.from(
                          new Set([
                            ...activeMasterList.map((c) => c.name),
                            ...(alloc.contractorName ? [alloc.contractorName] : []),
                          ])
                        ).sort((a, b) => a.localeCompare(b));

                        return (
                          <tr
                            key={`${rowKey}__${aIdx}`}
                            style={{
                              borderBottom: isLast ? "2px solid #E2E8F0" : "1px solid #F1F5F9",
                              background: isOver ? "#FEF2F2" : "#FFFFFF",
                              opacity: isSaving ? 0.65 : 1,
                            }}
                          >
                            {isFirst && (
                              <>
                                <td rowSpan={rowSpan} style={tdStyle}>
                                  <span
                                    style={{
                                      background: "#EFF6FF",
                                      color: "#1D4ED8",
                                      padding: "3px 8px",
                                      borderRadius: 6,
                                      fontSize: 12,
                                      fontWeight: 700,
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {order.factoryList || order.orderId}
                                  </span>
                                </td>
                                <td rowSpan={rowSpan} style={{ ...tdStyle, fontWeight: 700, whiteSpace: "nowrap" }}>
                                  {order.poNumber || "—"}
                                </td>
                                <td rowSpan={rowSpan} style={{ ...tdStyle, fontWeight: 600 }}>
                                  {order.customerName || "—"}
                                </td>
                                <td rowSpan={rowSpan} style={tdStyle}>
                                  <span
                                    style={{
                                      background: "#ECFDF5",
                                      color: "#047857",
                                      border: "1px solid #A7F3D0",
                                      padding: "3px 8px",
                                      borderRadius: 999,
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {order.planningMonth}
                                  </span>
                                </td>
                                <td rowSpan={rowSpan} style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                                  {order.exFactoryDate || "—"}
                                </td>
                                <td
                                  rowSpan={rowSpan}
                                  style={{ ...tdStyle, fontFamily: "monospace", fontWeight: 700, color: "#0F766E" }}
                                >
                                  {item.itemCode || "—"}
                                </td>
                                <td rowSpan={rowSpan} style={{ ...tdStyle, fontWeight: 600 }}>
                                  {item.description || "—"}
                                </td>
                                <td rowSpan={rowSpan} style={{ ...tdStyle, textAlign: "center", fontWeight: 800 }}>
                                  <div>{orderQty}</div>
                                  <div style={{ marginTop: 6 }}>
                                    {isOver ? (
                                      <span style={{ fontSize: 10.5, fontWeight: 800, color: "#DC2626" }}>
                                        ⚠ +{totalAssigned - orderQty} over
                                      </span>
                                    ) : (
                                      <span style={{ fontSize: 10.5, fontWeight: 600, color: "#64748B" }}>
                                        {totalAssigned}/{orderQty}
                                        {remaining > 0 ? ` (Bal ${remaining})` : " (Full)"}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </>
                            )}

                            {/* Separate Column: Type (single selection per SKU) */}
                            {isFirst && (
                              <td rowSpan={rowSpan} style={tdStyle}>
                                <select
                                  disabled={isSaving}
                                  value={allocs[0]?.type || "Contractor"}
                                  onChange={(e) => {
                                    const nextType = e.target.value as
                                      | "Contractor"
                                      | "Company Manpower";
                                    const next = allocs.map((a) => ({
                                      ...a,
                                      type: nextType,
                                      contractorName: "",
                                      department: "",
                                      process: "",
                                    }));
                                    setDraftAllocations((prev) => ({ ...prev, [rowKey]: next }));
                                  }}
                                  style={{
                                    width: "100%",
                                    height: 34,
                                    padding: "0 8px",
                                    borderRadius: 7,
                                    border: "1px solid #CBD5E1",
                                    background:
                                      (allocs[0]?.type || "Contractor") === "Company Manpower"
                                        ? "#EEF2FF"
                                        : "#FFFFFF",
                                    color:
                                      (allocs[0]?.type || "Contractor") === "Company Manpower"
                                        ? "#3730A3"
                                        : "#0F172A",
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    outline: "none",
                                  }}
                                >
                                  <option value="Contractor">Contractor</option>
                                  <option value="Company Manpower">Company Manpower</option>
                                </select>
                              </td>
                            )}

                            {/* Separate Column: Contractor Name / Company Manpower */}
                            <td style={tdStyle}>
                              <select
                                disabled={isSaving}
                                value={alloc.contractorName}
                                onChange={(e) => {
                                  const chosenName = e.target.value;
                                  const matched = activeMasterList.find(
                                    (c) => c.name === chosenName
                                  );
                                  const next = allocs.map((a, i) =>
                                    i === aIdx
                                      ? {
                                          ...a,
                                          type: skuType,
                                          contractorName: chosenName,
                                          department: matched?.department ?? a.department,
                                          process: matched?.processName ?? a.process,
                                        }
                                      : a
                                  );
                                  setDraftAllocations((prev) => ({ ...prev, [rowKey]: next }));
                                }}
                                style={{
                                  width: "100%",
                                  height: 34,
                                  padding: "0 8px",
                                  borderRadius: 7,
                                  border: alloc.contractorName
                                    ? skuType === "Company Manpower"
                                      ? "1px solid #4F46E5"
                                      : "1px solid #0F766E"
                                    : "1px solid #CBD5E1",
                                  background: alloc.contractorName
                                    ? skuType === "Company Manpower"
                                      ? "#EEF2FF"
                                      : "#F0FDFA"
                                    : "#FFFFFF",
                                  color: alloc.contractorName
                                    ? skuType === "Company Manpower"
                                      ? "#3730A3"
                                      : "#0F766E"
                                    : "#334155",
                                  fontSize: 12.5,
                                  fontWeight: alloc.contractorName ? 700 : 500,
                                  outline: "none",
                                }}
                              >
                                <option value="">
                                  {skuType === "Company Manpower"
                                    ? "-- Select Company Manpower --"
                                    : "-- Select Contractor --"}
                                </option>
                                {options.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>

                              {isLast && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next: ContractorAllocation[] = [
                                      ...allocs,
                                      {
                                        type: skuType,
                                        contractorName: "",
                                        qty: "",
                                        department: "",
                                        process: "",
                                        targetDate: "",
                                      },
                                    ];
                                    setDraftAllocations((prev) => ({ ...prev, [rowKey]: next }));
                                  }}
                                  style={{
                                    marginTop: 6,
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    border: "1px dashed #0F766E",
                                    background: "#F0FDFA",
                                    color: "#0F766E",
                                    fontSize: 11,
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                >
                                  {skuType === "Contractor"
                                    ? "+ Add Contractor"
                                    : "+ Add Company Manpower"}
                                </button>
                              )}
                            </td>

                            {/* Separate Column: Assigned Qty */}
                            <td style={{ ...tdStyle, textAlign: "center" }}>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                className="no-spin"
                                placeholder="Qty"
                                disabled={isSaving}
                                value={alloc.qty}
                                onChange={(e) => {
                                  const next = allocs.map((a, i) =>
                                    i === aIdx ? { ...a, qty: e.target.value } : a
                                  );
                                  updateRowAllocations(rowKey, next, orderQty);
                                }}
                                style={{
                                  width: 88,
                                  height: 34,
                                  padding: "0 8px",
                                  borderRadius: 7,
                                  border: isOver ? "1.5px solid #DC2626" : "1px solid #CBD5E1",
                                  background: isOver ? "#FEF2F2" : "#FFFFFF",
                                  color: isOver ? "#B91C1C" : "#0F172A",
                                  fontSize: 13,
                                  fontWeight: 700,
                                  textAlign: "center",
                                  outline: "none",
                                  boxSizing: "border-box",
                                }}
                              />
                            </td>

                            {/* Separate Column: Department */}
                            <td style={tdStyle}>
                              <input
                                type="text"
                                list="job-plan-dept-options"
                                disabled={isSaving}
                                placeholder="Department"
                                value={alloc.department}
                                onChange={(e) => {
                                  const next = allocs.map((a, i) =>
                                    i === aIdx ? { ...a, department: e.target.value } : a
                                  );
                                  setDraftAllocations((prev) => ({ ...prev, [rowKey]: next }));
                                }}
                                style={{
                                  width: "100%",
                                  height: 34,
                                  padding: "0 8px",
                                  borderRadius: 7,
                                  border: "1px solid #CBD5E1",
                                  background: "#FFFFFF",
                                  color: "#0F172A",
                                  fontSize: 12.5,
                                  fontWeight: 600,
                                  outline: "none",
                                  boxSizing: "border-box",
                                }}
                              />
                            </td>

                            {/* Separate Column: Process */}
                            <td style={tdStyle}>
                              <input
                                type="text"
                                disabled={isSaving}
                                placeholder="Process"
                                value={alloc.process}
                                onChange={(e) => {
                                  const next = allocs.map((a, i) =>
                                    i === aIdx ? { ...a, process: e.target.value } : a
                                  );
                                  setDraftAllocations((prev) => ({ ...prev, [rowKey]: next }));
                                }}
                                style={{
                                  width: "100%",
                                  height: 34,
                                  padding: "0 8px",
                                  borderRadius: 7,
                                  border: "1px solid #CBD5E1",
                                  background: "#FFFFFF",
                                  color: "#0F172A",
                                  fontSize: 12.5,
                                  fontWeight: 600,
                                  outline: "none",
                                  boxSizing: "border-box",
                                }}
                              />
                            </td>

                            {/* Separate Column: Target Date (+ Remove Row button) */}
                            <td style={tdStyle}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <input
                                  type="date"
                                  disabled={isSaving}
                                  value={alloc.targetDate}
                                  onChange={(e) => {
                                    const next = allocs.map((a, i) =>
                                      i === aIdx ? { ...a, targetDate: e.target.value } : a
                                    );
                                    setDraftAllocations((prev) => ({ ...prev, [rowKey]: next }));
                                  }}
                                  style={{
                                    flex: 1,
                                    minWidth: 125,
                                    height: 34,
                                    padding: "0 6px",
                                    borderRadius: 7,
                                    border: "1px solid #CBD5E1",
                                    background: "#FFFFFF",
                                    color: "#0F172A",
                                    fontSize: 12,
                                    fontWeight: 600,
                                    outline: "none",
                                    boxSizing: "border-box",
                                  }}
                                />
                                {allocs.length > 1 && (
                                  <button
                                    type="button"
                                    title="Remove row"
                                    onClick={() => {
                                      const next = allocs.filter((_, i) => i !== aIdx);
                                      setDraftAllocations((prev) => ({ ...prev, [rowKey]: next }));
                                    }}
                                    style={{
                                      width: 28,
                                      height: 34,
                                      borderRadius: 6,
                                      border: "1px solid #FECACA",
                                      background: "#FEF2F2",
                                      color: "#DC2626",
                                      fontSize: 15,
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      flexShrink: 0,
                                    }}
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            </td>

                            {/* Separate Column: Plan (per quantity row) */}
                            <td style={{ ...tdStyle, textAlign: "center", whiteSpace: "nowrap" }}>
                              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                                <button
                                  type="button"
                                  disabled={isSaving || isOver}
                                  onClick={() =>
                                    handlePlanAllocation(
                                      order.id,
                                      itemIndex,
                                      rowKey,
                                      aIdx,
                                      orderQty,
                                      allocs
                                    )
                                  }
                                  style={{
                                    height: 34,
                                    padding: "0 16px",
                                    borderRadius: 7,
                                    border: "none",
                                    background: isOver
                                      ? "#CBD5E1"
                                      : alloc.planned
                                        ? "#059669"
                                        : "#0F766E",
                                    color: "#FFFFFF",
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: isSaving || isOver ? "not-allowed" : "pointer",
                                  }}
                                >
                                  {savingKey === `${rowKey}__${aIdx}`
                                    ? "Saving..."
                                    : alloc.planned
                                      ? "✓ Planned"
                                      : "Plan"}
                                </button>
                                {alloc.planned && (
                                  <span style={{ fontSize: 10.5, color: "#047857", fontWeight: 600 }}>
                                    Saved
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
          <datalist id="job-plan-dept-options">
            {departments.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
      </div>
    </div>
  );
}

const filterSelectStyle: React.CSSProperties = {
  height: 36,
  padding: "0 12px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  background: "#FFFFFF",
  color: "#0F172A",
  outline: "none",
};

const thStyle: React.CSSProperties = {
  padding: "11px 14px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 14px",
  verticalAlign: "top",
};
