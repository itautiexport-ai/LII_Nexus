import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import {
  buildImsLedger,
  fetchAllImsRawData,
  formatImsQty,
  ImsLedgerItem,
  MaterialIssueRecord,
} from "../utils/imsEngine";

function getMonthBounds(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const first = `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const lastDay = new Date(y, m + 1, 0).getDate();
  const last = `${y}-${String(m + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { from: first, to: last };
}

function escapeHtml(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function InventoryDebitNotePage() {
  const bounds = useMemo(() => getMonthBounds(), []);
  const [issues, setIssues] = useState<MaterialIssueRecord[]>([]);
  const [ledger, setLedger] = useState<ImsLedgerItem[]>([]);
  const [lookups, setLookups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<"datewise" | "consolidated">("datewise");
  const [partyFilter, setPartyFilter] = useState<string>("");
  const [fromDate, setFromDate] = useState<string>(bounds.from);
  const [toDate, setToDate] = useState<string>(bounds.to);
  const [storeFilter, setStoreFilter] = useState<string>("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [raw, lookupsRes] = await Promise.all([
        fetchAllImsRawData(),
        axiosInstance.get("/purchase/lookups").catch(() => ({ data: { data: [] } })),
      ]);
      setIssues(raw.issues);
      setLedger(buildImsLedger(raw));
      const lks = Array.isArray(lookupsRes.data?.data) ? lookupsRes.data.data : [];
      setLookups(lks);
      if (!partyFilter && raw.issues.length > 0) {
        setPartyFilter(raw.issues[0].issueToName);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rateByCodeOrName = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of ledger) {
      if (it.itemCode) m.set(it.itemCode.toLowerCase(), it.unitPrice);
      if (it.materialName) m.set(it.materialName.toLowerCase(), it.unitPrice);
    }
    return m;
  }, [ledger]);

  const partyOptions = useMemo(() => {
    const set = new Set<string>();
    lookups
      .filter((l) => l.category === "contractor" || l.category === "company_manpower")
      .forEach((l) => {
        if (l.name?.trim()) set.add(l.name.trim());
      });
    issues.forEach((iss) => {
      if (iss.issueToName?.trim()) set.add(iss.issueToName.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [lookups, issues]);

  const storeOptions = useMemo(() => {
    const set = new Set<string>();
    issues.forEach((iss) => {
      if (iss.storeLocation?.trim()) set.add(iss.storeLocation.trim());
    });
    return Array.from(set).sort();
  }, [issues]);

  const filteredIssues = useMemo(() => {
    return issues
      .filter((iss) => {
        if (partyFilter && iss.issueToName !== partyFilter) return false;
        if (storeFilter && iss.storeLocation !== storeFilter) return false;
        if (fromDate && iss.issueDate < fromDate) return false;
        if (toDate && iss.issueDate > toDate) return false;
        return true;
      })
      .sort((a, b) => a.issueDate.localeCompare(b.issueDate));
  }, [issues, partyFilter, storeFilter, fromDate, toDate]);

  const resolvedRows = useMemo(() => {
    const resolveRate = (iss: MaterialIssueRecord): number => {
      if (iss.unitRate > 0) return iss.unitRate;
      const byCode = iss.itemCode ? rateByCodeOrName.get(iss.itemCode.toLowerCase()) : 0;
      if (byCode && byCode > 0) return byCode;
      return rateByCodeOrName.get(iss.materialName.toLowerCase()) || 0;
    };

    if (mode === "datewise") {
      return filteredIssues.map((iss) => {
        const rate = resolveRate(iss);
        const qty = Number(iss.quantityIssued) || 0;
        return {
          key: iss.id,
          itemCode: iss.itemCode || "",
          description: iss.materialName,
          issueDate: iss.issueDate,
          uom: iss.uom,
          partyName: iss.issueToName,
          qty,
          rate,
          amount: qty * rate,
        };
      });
    }

    // Consolidated Total Debit Note (grouped by Item Code + Description, exact Sheet 35 logic)
    const grouped = new Map<
      string,
      {
        key: string;
        itemCode: string;
        description: string;
        issueDate: string;
        uom: string;
        partyName: string;
        qty: number;
        rate: number;
        amount: number;
      }
    >();

    for (const iss of filteredIssues) {
      const k = `${(iss.itemCode || "").toLowerCase()}__${iss.materialName.toLowerCase()}`;
      const rate = resolveRate(iss);
      const qty = Number(iss.quantityIssued) || 0;
      const existing = grouped.get(k);
      if (existing) {
        existing.qty = Number((existing.qty + qty).toFixed(3));
        if (rate > 0) existing.rate = rate;
        existing.amount = existing.qty * existing.rate;
      } else {
        grouped.set(k, {
          key: k,
          itemCode: iss.itemCode || "",
          description: iss.materialName,
          issueDate: `${fromDate} to ${toDate}`,
          uom: iss.uom,
          partyName: partyFilter || "All Contractors",
          qty,
          rate,
          amount: qty * rate,
        });
      }
    }
    return Array.from(grouped.values());
  }, [filteredIssues, mode, rateByCodeOrName, fromDate, toDate, partyFilter]);

  const activeDepartment = useMemo(() => {
    const fromIssue = filteredIssues.find((i) => i.department)?.department;
    if (fromIssue) return fromIssue;
    const lk = lookups.find((l) => l.name === partyFilter && l.department);
    return lk?.department || "—";
  }, [filteredIssues, lookups, partyFilter]);

  const activeStore = useMemo(() => {
    if (storeFilter) return storeFilter;
    return filteredIssues.find((i) => i.storeLocation)?.storeLocation || "All Stores";
  }, [filteredIssues, storeFilter]);

  const grandTotalQty = useMemo(
    () => resolvedRows.reduce((s, r) => s + r.qty, 0),
    [resolvedRows]
  );
  const grandTotalAmt = useMemo(
    () => resolvedRows.reduce((s, r) => s + r.amount, 0),
    [resolvedRows]
  );

  const handlePrint = () => {
    const logoUrl = `${window.location.origin}/logo.jpg`;
    const bodyRows = resolvedRows
      .map(
        (r, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="text-align:center;">${escapeHtml(r.itemCode || "—")}</td>
        <td>${escapeHtml(r.description)}</td>
        <td style="text-align:center;">${escapeHtml(
          mode === "datewise" ? r.issueDate : r.uom
        )}</td>
        <td style="text-align:right;">${formatImsQty(r.qty)}</td>
        <td style="text-align:right;">${r.rate.toFixed(2)}</td>
        <td style="text-align:right;font-weight:700;">${r.amount.toFixed(2)}</td>
      </tr>`
      )
      .join("");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Debit Note - ${escapeHtml(partyFilter || "All")}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; font-family: Arial, sans-serif; color: #111; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border: 1px solid #111; padding: 6px 8px; }
    th { background: #E2E8F0; font-weight: 700; }
  </style>
</head>
<body>
  <div style="border:1.5px solid #111;padding:12px;">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid #111;padding-bottom:8px;margin-bottom:10px;">
      <div>
        <img src="${logoUrl}" style="height:38px;" onerror="this.style.display='none'" />
        <div style="font-size:15px;font-weight:800;">LAXMI IDEAL INTERIORS</div>
        <div style="font-size:11px;">PA 012-004, Handicraft Zone, Mahindra World City SEZ, Vill. Kalwara, Off Ajmer Road, Jaipur Rajasthan 302037</div>
      </div>
      <div style="text-align:right;font-size:12px;line-height:1.6;">
        <div style="font-size:15px;font-weight:800;">${
          mode === "consolidated" ? "TOTAL DEBIT NOTE" : "DEBIT NOTE"
        }</div>
        <div><strong>Period:</strong> ${escapeHtml(fromDate)} to ${escapeHtml(toDate)}</div>
        <div><strong>Contractor / Party:</strong> ${escapeHtml(partyFilter || "All")}</div>
        <div><strong>Department:</strong> ${escapeHtml(activeDepartment)} | <strong>Store:</strong> ${escapeHtml(activeStore)}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:6%;">S No.</th>
          <th style="width:12%;">Item Code</th>
          <th>Description</th>
          <th style="width:14%;">${mode === "datewise" ? "Issue Date" : "Unit"}</th>
          <th style="width:12%;">Qty</th>
          <th style="width:12%;">Rate</th>
          <th style="width:14%;">Amount (Rs.)</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
      <tfoot>
        <tr style="background:#F8FAFC;font-weight:800;">
          <td colspan="4" style="text-align:right;">Grand Total</td>
          <td style="text-align:right;">${formatImsQty(grandTotalQty)}</td>
          <td></td>
          <td style="text-align:right;">${grandTotalAmt.toFixed(2)}</td>
        </tr>
      </tfoot>
    </table>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const w = window.open("", "_blank", "width=900,height=950");
    if (!w) {
      alert("Please allow popups to print Debit Note.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const handleExportExcel = () => {
    const rows = resolvedRows.map((r, i) => ({
      "S No.": i + 1,
      "Item Code": r.itemCode,
      Description: r.description,
      ...(mode === "datewise" ? { "Issues Date": r.issueDate } : { Unit: r.uom }),
      "Contractor / Party": r.partyName,
      Qty: r.qty,
      Rate: r.rate,
      "Amounts (Rs.)": Number(r.amount.toFixed(2)),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Debit_Note");
    XLSX.writeFile(
      wb,
      `Debit_Note_${(partyFilter || "All").replace(/\s+/g, "_")}_${fromDate}_to_${toDate}.xlsx`
    );
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "20px 26px 60px",
        maxWidth: 1380,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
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
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Inventory / Contractor Debit Note &amp; Consumption Statement
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>
            Contractor Issue &amp; Debit Note
          </h1>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link
            to="/admin/inventory/stock-list"
            style={{
              padding: "7px 13px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            ← IMS Sheet
          </Link>
          <div style={{ display: "inline-flex", background: "#F1F5F9", padding: 3, borderRadius: 8 }}>
            <button
              type="button"
              onClick={() => setMode("datewise")}
              style={tabStyle(mode === "datewise")}
            >
              Date-Wise Debit Note
            </button>
            <button
              type="button"
              onClick={() => setMode("consolidated")}
              style={tabStyle(mode === "consolidated")}
            >
              Total Debit Note (Item Summary)
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportExcel}
            style={{
              height: 35,
              padding: "0 13px",
              borderRadius: 8,
              border: "none",
              background: "#10B981",
              color: "#FFFFFF",
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ↓ Export Excel
          </button>
          <button
            type="button"
            onClick={handlePrint}
            style={{
              height: 35,
              padding: "0 14px",
              borderRadius: 8,
              border: "none",
              background: "#0F172A",
              color: "#FFFFFF",
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Print / PDF
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 12,
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "14px 16px",
          marginBottom: 18,
        }}
      >
        <div>
          <label style={labelStyle}>Contractor / Company Name</label>
          <select
            value={partyFilter}
            onChange={(e) => setPartyFilter(e.target.value)}
            style={{ ...inputStyle, fontWeight: 700 }}
          >
            <option value="">All Contractors &amp; Company</option>
            {partyOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={labelStyle}>From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            style={inputStyle}
          />
        </div>

        <div>
          <label style={labelStyle}>To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            style={inputStyle}
          />
        </div>

        <div>
          <label style={labelStyle}>Store</label>
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            style={inputStyle}
          >
            <option value="">All Stores</option>
            {storeOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Laxmi Ideal Interiors Debit Note Voucher Sheet */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1.5px solid #1E293B",
          borderRadius: 10,
          overflow: "hidden",
          boxShadow: "0 4px 14px rgba(15, 23, 42, 0.06)",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.2fr 1fr",
            borderBottom: "1.5px solid #1E293B",
            padding: "14px 18px",
            gap: 16,
            background: "#F8FAFC",
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 900, color: "#0F172A" }}>
              LAXMI IDEAL INTERIORS
            </div>
            <div style={{ fontSize: 12, color: "#334155", lineHeight: 1.45, marginTop: 3 }}>
              PA 012-004, Handicraft Zone, Mahindra World City SEZ,
              <br />
              Vill. Kalwara, Off Ajmer Road, Jaipur Rajasthan 302037
            </div>
          </div>
          <div style={{ fontSize: 12.5, lineHeight: 1.65, textAlign: "right" }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: "#0F766E" }}>
              {mode === "consolidated" ? "TOTAL DEBIT NOTE" : "DEBIT NOTE"}
            </div>
            <div>
              <strong>Period:</strong> {fromDate} to {toDate}
            </div>
            <div>
              <strong>Contractor Name:</strong> {partyFilter || "All Contractors / Company"}
            </div>
            <div>
              <strong>Department:</strong> {activeDepartment} &nbsp;|&nbsp;{" "}
              <strong>Store:</strong> {activeStore}
            </div>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table
            data-no-enhance="true"
            style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}
          >
            <thead>
              <tr style={{ background: "#E2E8F0", borderBottom: "1.5px solid #1E293B" }}>
                <th style={{ ...thStyle, width: 60, textAlign: "center" }}>S No.</th>
                <th style={{ ...thStyle, width: 130 }}>Item Code</th>
                <th style={thStyle}>Description</th>
                {!partyFilter && <th style={thStyle}>Contractor / Party</th>}
                <th style={{ ...thStyle, width: 140, textAlign: "center" }}>
                  {mode === "datewise" ? "Issues Date" : "Unit"}
                </th>
                <th style={{ ...thStyle, width: 120, textAlign: "right" }}>Qty</th>
                <th style={{ ...thStyle, width: 120, textAlign: "right" }}>Rate (₹)</th>
                <th style={{ ...thStyle, width: 150, textAlign: "right" }}>Amounts (Rs.)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ padding: 34, textAlign: "center", color: "#64748B" }}>
                    Loading Debit Note...
                  </td>
                </tr>
              ) : resolvedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: 34, textAlign: "center", color: "#64748B" }}>
                    No material issues found for the selected contractor and date range.
                  </td>
                </tr>
              ) : (
                resolvedRows.map((r, idx) => (
                  <tr key={r.key} style={{ borderBottom: "1px solid #E2E8F0" }}>
                    <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700 }}>{idx + 1}</td>
                    <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: 700 }}>
                      {r.itemCode || "—"}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 700 }}>{r.description}</td>
                    {!partyFilter && <td style={tdStyle}>{r.partyName}</td>}
                    <td style={{ ...tdStyle, textAlign: "center" }}>
                      {mode === "datewise" ? r.issueDate : r.uom}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                      {formatImsQty(r.qty)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right" }}>{r.rate.toFixed(2)}</td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                      {r.amount.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {resolvedRows.length > 0 && (
              <tfoot>
                <tr style={{ background: "#F8FAFC", borderTop: "1.5px solid #1E293B" }}>
                  <td
                    colSpan={partyFilter ? 4 : 5}
                    style={{ padding: "10px 14px", textAlign: "right", fontWeight: 900 }}
                  >
                    Grand Total
                  </td>
                  <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 900 }}>
                    {formatImsQty(grandTotalQty)}
                  </td>
                  <td />
                  <td
                    style={{
                      padding: "10px 12px",
                      textAlign: "right",
                      fontWeight: 900,
                      color: "#0F766E",
                    }}
                  >
                    ₹ {grandTotalAmt.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}

const tabStyle = (active: boolean): React.CSSProperties => ({
  padding: "6px 12px",
  borderRadius: 6,
  border: "none",
  background: active ? "#0F766E" : "transparent",
  color: active ? "#FFFFFF" : "#475569",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
});

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#334155",
  marginBottom: 4,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 35,
  padding: "0 10px",
  borderRadius: 7,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  background: "#FFFFFF",
  boxSizing: "border-box",
};

const thStyle: React.CSSProperties = {
  padding: "9px 12px",
  textAlign: "left",
  fontSize: 11.5,
  fontWeight: 800,
  color: "#0F172A",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "9px 12px",
  verticalAlign: "middle",
};
