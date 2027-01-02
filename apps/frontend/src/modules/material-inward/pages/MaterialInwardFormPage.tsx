import React, { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { materialInwardApi, MaterialInwardRecord } from "../api/materialInwardApi";
import {
  employeesApi,
  EmployeeRecord,
} from "../../admin/organization/employees/api/employeesApi";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { compressImage } from "../../../shared/utils/imageCompressor";
import { PurchaseItem } from "../../purchase/pages/ItemCreationPage";

const UOM_OPTIONS = ["Pcs", "Sqft", "Nos", "Kg", "Mtr", "CBM", "CFT", "Bags", "Set", "Ltr"];

interface StoreLookupRow {
  id: string;
  category: string;
  name: string;
  code?: string | null;
  location?: string | null;
  in_charge?: string | null;
  approval_status?: string | null;
}

function getTodayString() { return new Date().toISOString().slice(0, 10); }

export default function MaterialInwardFormPage() {
  const { storeSlot } = useParams<{ storeSlot?: string }>();
  const slotNum = useMemo(() => {
    const n = Number(storeSlot);
    return Number.isInteger(n) && n >= 1 && n <= 7 ? n : 1;
  }, [storeSlot]);

  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [storeLookups, setStoreLookups] = useState<StoreLookupRow[]>([]);
  const [approvedSuppliers, setApprovedSuppliers] = useState<string[]>([]);
  const [recentRecords, setRecentRecords] = useState<MaterialInwardRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Resolve the 7 Store slots linked directly to Master Data (Store Creation)
  const sevenStores = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const slot = idx + 1;
      const defaultName = `Store ${slot}`;
      const defaultCode = `STORE-${slot}`;
      const matched =
        storeLookups.find((s) => String(s.code || "").trim().toUpperCase() === defaultCode) ||
        storeLookups.find(
          (s) => String(s.name || "").trim().toLowerCase() === defaultName.toLowerCase()
        );
      return {
        slot,
        name: matched?.name?.trim() || defaultName,
        code: matched?.code || defaultCode,
        location: matched?.location || "",
        inCharge: matched?.in_charge || "",
      };
    });
  }, [storeLookups]);

  const activeSlotStore = useMemo(
    () => sevenStores.find((s) => s.slot === slotNum) || sevenStores[0],
    [sevenStores, slotNum]
  );

  const allMasterStoreNames = useMemo(() => {
    const set = new Set<string>(sevenStores.map((s) => s.name));
    storeLookups.forEach((s) => {
      if (s.name?.trim()) set.add(s.name.trim());
    });
    return Array.from(set);
  }, [sevenStores, storeLookups]);

  const [selectedStoreName, setSelectedStoreName] = useState<string>(`Store ${slotNum}`);

  useEffect(() => {
    setSelectedStoreName(activeSlotStore.name);
    setError(null);
    setSuccess(null);
  }, [activeSlotStore.name, slotNum]);

  const [form, setForm] = useState({
    itemCode: "",
    supplierName: "",
    invoiceNumber: "",
    invoiceChallanNo: "",
    vehicleNumber: "",
    driverName: "",
    driverContact: "",
    materialName: "",
    quantityReceived: "",
    uom: "Pcs",
    purchasedBy: "",
    receivedBy: "",
    remarks: "",
    photoUrl: "" as string | null,
    status: "Pending" as const,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const loadInwards = async () => {
    try {
      const list = await materialInwardApi.list();
      setRecentRecords(Array.isArray(list) ? list : []);
    } catch {
      setRecentRecords([]);
    }
  };

  useEffect(() => {
    employeesApi
      .listForDropdown()
      .then((empList) => {
        setEmployees(empList.filter((e) => e.status === "active"));
      })
      .catch(() => {});

    axiosInstance
      .get("/purchase/items")
      .then((res) => {
        setPurchaseItems(Array.isArray(res.data?.data) ? res.data.data : []);
      })
      .catch(() => setPurchaseItems([]));

    axiosInstance
      .get("/purchase/lookups")
      .then((res) => {
        const all: StoreLookupRow[] = Array.isArray(res.data?.data) ? res.data.data : [];
        setStoreLookups(all.filter((l) => l.category === "store_location"));
        const supps = all
          .filter(
            (l) =>
              (l.category === "supplier" || l.category === "vendor") &&
              String(l.approval_status || "").trim() === "Approved"
          )
          .map((l) => l.name.trim())
          .filter(Boolean);
        setApprovedSuppliers(Array.from(new Set(supps)).sort((a, b) => a.localeCompare(b)));
      })
      .catch(() => {
        setStoreLookups([]);
        setApprovedSuppliers([]);
      });

    loadInwards();
  }, []);

  const activeStoreMeta = useMemo(
    () =>
      storeLookups.find(
        (s) => s.name.trim().toLowerCase() === selectedStoreName.trim().toLowerCase()
      ) || null,
    [storeLookups, selectedStoreName]
  );

  // Put items configured for this store at the top of the dropdown while keeping all items selectable
  const orderedPurchaseItems = useMemo(() => {
    const target = selectedStoreName.trim().toLowerCase();
    return [...purchaseItems].sort((a, b) => {
      const aMatch = String(a.store_location || "").trim().toLowerCase() === target ? 0 : 1;
      const bMatch = String(b.store_location || "").trim().toLowerCase() === target ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return String(a.material_name || "").localeCompare(String(b.material_name || ""));
    });
  }, [purchaseItems, selectedStoreName]);

  const storeInwards = useMemo(
    () =>
      recentRecords.filter(
        (r) =>
          String(r.storeName || "").trim().toLowerCase() ===
          selectedStoreName.trim().toLowerCase()
      ),
    [recentRecords, selectedStoreName]
  );

  const handleItemCodeChange = (selectedCodeOrId: string) => {
    if (!selectedCodeOrId) {
      setForm((f) => ({ ...f, itemCode: "" }));
      return;
    }
    const found = purchaseItems.find((it) => (it.item_code || it.id) === selectedCodeOrId);
    if (found) {
      setForm((f) => ({
        ...f,
        itemCode: found.item_code || found.id,
        materialName: found.material_name || f.materialName,
        uom: found.stock_unit || f.uom,
        photoUrl: found.image_url || f.photoUrl,
      }));
      if (found.image_url) {
        setPhotoPreview(found.image_url);
      }
    } else {
      setForm((f) => ({ ...f, itemCode: selectedCodeOrId }));
    }
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPhotoPreview(URL.createObjectURL(file));
    setIsUploading(true);
    setError(null);

    try {
      const fileToUpload = await compressImage(file);
      const uploadedUrl = await materialInwardApi.uploadPhoto(fileToUpload);
      setForm((f) => ({ ...f, photoUrl: uploadedUrl }));
      setSuccess("Product photo uploaded successfully.");
    } catch (err: any) {
      console.error("Upload error:", err);
      const serverMsg = err.response?.data?.error?.message || err.response?.data?.message || err.message;
      setError(serverMsg || "Failed to upload photo to the server. Please try again.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setPhotoPreview(null);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoPreview(null);
    setForm((f) => ({ ...f, photoUrl: "" }));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStoreName.trim()) {
      setError("Please select a Store.");
      return;
    }
    if (!form.materialName.trim() || !form.quantityReceived || !form.supplierName.trim()) {
      setError("Please fill in all required fields (Material Name, Quantity, and Supplier).");
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = {
        ...form,
        storeName: selectedStoreName.trim(),
        itemCode: form.itemCode.trim() || null,
        invoiceNumber: form.invoiceNumber.trim() || null,
        invoiceChallanNo: form.invoiceChallanNo.trim() || null,
        quantityReceived: parseFloat(form.quantityReceived),
        vehicleNumber: form.vehicleNumber.trim() || null,
        driverName: form.driverName.trim() || null,
        driverContact: form.driverContact.trim() || null,
        purchasedBy: form.purchasedBy.trim() || null,
        receivedBy: form.receivedBy || null,
        remarks: form.remarks.trim() || null,
        poNumber: null,
        invoiceChallanDate: null,
      };

      const record = await materialInwardApi.create(payload);
      setSuccess(
        `Material Inward saved in ${selectedStoreName}: ${record.inwardNo}`
      );

      setForm({
        itemCode: "",
        supplierName: "",
        invoiceNumber: "",
        invoiceChallanNo: "",
        vehicleNumber: "",
        driverName: "",
        driverContact: "",
        materialName: "",
        quantityReceived: "",
        uom: "Pcs",
        purchasedBy: "",
        receivedBy: "",
        remarks: "",
        photoUrl: "" as string | null,
        status: "Pending" as const,
      });
      setPhotoPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadInwards();
    } catch (err: any) {
      console.error("Submit error:", err);
      const serverMsg = err.response?.data?.error?.message || err.response?.data?.message || err.message;
      setError(serverMsg || "Failed to create material inward record. Please check details.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div data-no-enhance="true" style={{ maxWidth: 1240, margin: "0 auto", padding: "16px 24px 60px" }}>
      {/* Quick 7-Store Switcher Tabs */}
      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 16,
          padding: "8px 10px",
          background: "#F8FAFC",
          border: "1px solid #E2E8F0",
          borderRadius: 10,
        }}
      >
        {sevenStores.map((st) => {
          const isActive = st.slot === slotNum && selectedStoreName === st.name;
          return (
            <Link
              key={st.slot}
              to={`/admin/material-inward/store/${st.slot}`}
              style={{
                padding: "7px 14px",
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 700,
                textDecoration: "none",
                background: isActive ? "#0F172A" : "#FFFFFF",
                color: isActive ? "#FFFFFF" : "#334155",
                border: isActive ? "1px solid #0F172A" : "1px solid #CBD5E1",
              }}
            >
              {st.name}
            </Link>
          );
        })}
        <Link
          to="/admin/master-data/inventory-procurement/stores"
          style={{
            marginLeft: "auto",
            padding: "7px 12px",
            borderRadius: 8,
            fontSize: 12.5,
            fontWeight: 700,
            textDecoration: "none",
            background: "#EFF6FF",
            color: "#1D4ED8",
            border: "1px solid #BFDBFE",
          }}
        >
          Manage Stores in Master Data →
        </Link>
      </div>

      {/* Page Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#1e293b", margin: 0 }}>
            Material Inward — {selectedStoreName}
          </h1>
          <div style={{ color: "#64748b", marginTop: 4, fontSize: 13.5 }}>
            Register new arrivals for <strong>{selectedStoreName}</strong>
            {activeStoreMeta?.location ? ` • Location: ${activeStoreMeta.location}` : ""}
            {activeStoreMeta?.in_charge ? ` • Store In-Charge: ${activeStoreMeta.in_charge}` : ""}
          </div>
        </div>

        <Link
          to={`/admin/material-inward/list?store=${encodeURIComponent(selectedStoreName)}`}
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            border: "1px solid #0F766E",
            background: "#F0FDFA",
            color: "#0F766E",
            fontSize: 13,
            fontWeight: 700,
            textDecoration: "none",
          }}
        >
          View All {selectedStoreName} Inwards ({storeInwards.length}) →
        </Link>
      </div>

      {error && (
        <div
          style={{
            padding: "12px 16px",
            backgroundColor: "#fef2f2",
            color: "#b91c1c",
            borderRadius: 8,
            border: "1px solid #fee2e2",
            marginBottom: 20,
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            padding: "12px 16px",
            backgroundColor: "#f0fdf4",
            color: "#15803d",
            borderRadius: 8,
            border: "1px solid #dcfce7",
            marginBottom: 20,
          }}
        >
          {success}
        </div>
      )}

      {/* Entry Form Card */}
      <div
        style={{
          backgroundColor: "#ffffff",
          borderRadius: 12,
          border: "1px solid #e2e8f0",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          padding: 24,
          marginBottom: 28,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 20,
          }}
        >
          <h2 style={{ fontSize: 18, fontWeight: 700, color: "#0f172a", margin: 0 }}>
            {selectedStoreName} — Material Inward Entry Form
          </h2>
          <span
            style={{
              padding: "4px 12px",
              borderRadius: 999,
              background: "#EFF6FF",
              border: "1px solid #BFDBFE",
              color: "#1E3A8A",
              fontSize: 12.5,
              fontWeight: 800,
            }}
          >
            Store: {selectedStoreName}
          </span>
        </div>

        <form onSubmit={handleSubmit}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))",
              gap: 20,
              marginBottom: 24,
            }}
          >
            {/* Store (Linked to Master Data -> Store Creation) */}
            <div>
              <label style={labelStyle}>
                Store (Master Data) <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <select
                value={selectedStoreName}
                onChange={(e) => setSelectedStoreName(e.target.value)}
                required
                style={{ ...fieldStyle, fontWeight: 700, background: "#F8FAFC" }}
              >
                {allMasterStoreNames.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* Item Code */}
            <div>
              <label style={labelStyle}>
                Item Code <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <select
                name="itemCode"
                required
                value={form.itemCode}
                onChange={(e) => handleItemCodeChange(e.target.value)}
                style={fieldStyle}
              >
                <option value="">-- Select Item Code --</option>
                {orderedPurchaseItems.map((it) => {
                  const codeVal = it.item_code || it.id;
                  const storeTag = it.store_location ? ` [${it.store_location}]` : "";
                  const label = it.item_code
                    ? `${it.item_code} — ${it.material_name}${storeTag}`
                    : `${it.material_name}${storeTag}`;
                  return (
                    <option key={it.id} value={codeVal}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Material Name */}
            <div>
              <label style={labelStyle}>
                Material/Product Name <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="text"
                name="materialName"
                value={form.materialName}
                onChange={handleInputChange}
                required
                style={fieldStyle}
              />
            </div>

            {/* Quantity Received + UOM */}
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
              <div>
                <label style={labelStyle}>
                  Qty Received <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <input
                  type="number"
                  step="0.001"
                  name="quantityReceived"
                  value={form.quantityReceived}
                  onChange={handleInputChange}
                  required
                  style={fieldStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>
                  UOM <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <select
                  name="uom"
                  value={form.uom}
                  onChange={handleInputChange}
                  style={fieldStyle}
                >
                  {Array.from(new Set([...UOM_OPTIONS, ...(form.uom ? [form.uom] : [])])).map(
                    (opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            {/* Supplier Name (Linked to Approved Business Partners via datalist) */}
            <div>
              <label style={labelStyle}>
                Supplier Name <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="text"
                name="supplierName"
                list="inward-approved-suppliers"
                value={form.supplierName}
                onChange={handleInputChange}
                required
                style={fieldStyle}
              />
              <datalist id="inward-approved-suppliers">
                {approvedSuppliers.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            {/* Invoice Number */}
            <div>
              <label style={labelStyle}>Invoice Number</label>
              <input
                type="text"
                name="invoiceNumber"
                value={form.invoiceNumber}
                onChange={handleInputChange}
                style={fieldStyle}
              />
            </div>

            {/* Challan Number */}
            <div>
              <label style={labelStyle}>Challan Number</label>
              <input
                type="text"
                name="invoiceChallanNo"
                value={form.invoiceChallanNo}
                onChange={handleInputChange}
                style={fieldStyle}
              />
            </div>

            {/* Vehicle Number */}
            <div>
              <label style={labelStyle}>Vehicle Number</label>
              <input
                type="text"
                name="vehicleNumber"
                value={form.vehicleNumber}
                onChange={handleInputChange}
                style={fieldStyle}
              />
            </div>

            {/* Driver Name */}
            <div>
              <label style={labelStyle}>Driver Name</label>
              <input
                type="text"
                name="driverName"
                value={form.driverName}
                onChange={handleInputChange}
                style={fieldStyle}
              />
            </div>

            {/* Driver Contact */}
            <div>
              <label style={labelStyle}>Driver Contact</label>
              <input
                type="text"
                name="driverContact"
                value={form.driverContact}
                onChange={handleInputChange}
                style={fieldStyle}
              />
            </div>

            {/* Purchased By */}
            <div>
              <label style={labelStyle}>Purchased By</label>
              <input
                type="text"
                name="purchasedBy"
                list="purchaser-employees-list"
                value={form.purchasedBy}
                onChange={handleInputChange}
                style={fieldStyle}
              />
              <datalist id="purchaser-employees-list">
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.fullName} />
                ))}
              </datalist>
            </div>

            {/* Received By Employee */}
            <div>
              <label style={labelStyle}>Received By Employee</label>
              <select
                name="receivedBy"
                value={form.receivedBy}
                onChange={handleInputChange}
                style={fieldStyle}
              >
                <option value="">-- Select Employee --</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.employeeCode})
                  </option>
                ))}
              </select>
            </div>

            {/* Product Photo */}
            <div>
              <label style={labelStyle}>Product Photo</label>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <input
                  type="file"
                  accept="image/*"
                  ref={fileInputRef}
                  onChange={handlePhotoSelect}
                  style={{ display: "none" }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  style={{
                    padding: "10px 16px",
                    backgroundColor: "#f1f5f9",
                    color: "#475569",
                    border: "1px dashed #cbd5e1",
                    borderRadius: 8,
                    fontSize: 14,
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  {isUploading ? "Uploading..." : "Select Image"}
                </button>

                {photoPreview && (
                  <div
                    style={{
                      position: "relative",
                      width: 50,
                      height: 50,
                      borderRadius: 6,
                      overflow: "hidden",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    <img
                      src={photoPreview}
                      alt="Preview"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      style={{
                        position: "absolute",
                        top: 0,
                        right: 0,
                        backgroundColor: "rgba(239, 68, 68, 0.9)",
                        color: "#fff",
                        border: "none",
                        width: 16,
                        height: 16,
                        borderRadius: "50%",
                        fontSize: 10,
                        cursor: "pointer",
                      }}
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Remarks */}
          <div style={{ marginBottom: 24 }}>
            <label style={labelStyle}>Remarks</label>
            <textarea
              name="remarks"
              value={form.remarks}
              onChange={handleInputChange}
              rows={3}
              style={{ ...fieldStyle, fontFamily: "inherit" }}
            />
          </div>

          {/* Actions */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
            <button
              type="button"
              onClick={() => {
                setForm({
                  itemCode: "",
                  supplierName: "",
                  invoiceNumber: "",
                  invoiceChallanNo: "",
                  vehicleNumber: "",
                  driverName: "",
                  driverContact: "",
                  materialName: "",
                  quantityReceived: "",
                  uom: "Pcs",
                  purchasedBy: "",
                  receivedBy: "",
                  remarks: "",
                  photoUrl: "",
                  status: "Pending",
                });
                handleRemovePhoto();
                setError(null);
                setSuccess(null);
              }}
              style={{
                padding: "10px 20px",
                backgroundColor: "#f8fafc",
                color: "#64748b",
                border: "1px solid #cbd5e1",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Clear Form
            </button>
            <button
              type="submit"
              disabled={isLoading || isUploading}
              style={{
                padding: "10px 24px",
                backgroundColor: "#2563eb",
                color: "#ffffff",
                border: "none",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {isLoading ? "Saving..." : `Submit Inward to ${selectedStoreName}`}
            </button>
          </div>
        </form>
      </div>

      {/* Store-Specific Recent Inwards Table */}
      <div
        style={{
          backgroundColor: "#ffffff",
          borderRadius: 12,
          border: "1px solid #e2e8f0",
          padding: "18px 20px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
            Recent Inward Entries — {selectedStoreName} ({storeInwards.length})
          </h3>
        </div>
        {storeInwards.length === 0 ? (
          <div style={{ padding: "24px 12px", textAlign: "center", color: "#64748b", fontSize: 13.5 }}>
            No material inwards recorded for <strong>{selectedStoreName}</strong> yet.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              data-no-enhance="true"
              style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}
            >
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={thStyle}>Inward No</th>
                  <th style={thStyle}>Date</th>
                  <th style={thStyle}>Item Code</th>
                  <th style={thStyle}>Material Name</th>
                  <th style={thStyle}>Qty</th>
                  <th style={thStyle}>Supplier</th>
                  <th style={thStyle}>Status</th>
                </tr>
              </thead>
              <tbody>
                {storeInwards.slice(0, 10).map((rec) => (
                  <tr key={rec.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={{ ...tdStyle, fontWeight: 700 }}>{rec.inwardNo}</td>
                    <td style={tdStyle}>{new Date(rec.inwardDate).toLocaleDateString()}</td>
                    <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: 700 }}>
                      {rec.itemCode || "—"}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{rec.materialName}</td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F766E" }}>
                      {rec.quantityReceived} {rec.uom}
                    </td>
                    <td style={tdStyle}>{rec.supplierName}</td>
                    <td style={tdStyle}>{rec.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 13.5,
  fontWeight: 600,
  color: "#334155",
  marginBottom: 6,
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 14,
  backgroundColor: "#fff",
  boxSizing: "border-box",
};

const thStyle: React.CSSProperties = {
  padding: "10px 12px",
  textAlign: "left",
  fontSize: 12,
  fontWeight: 700,
  color: "#475569",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 12px",
};
