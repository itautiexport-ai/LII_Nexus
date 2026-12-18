import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FactoryListItem, orderInHandApi, OrderInHandRecord } from "../api/orderInHandApi";
import { Buyer, masterDataApi, Merchant } from "../../admin/masterdata/api/masterDataApi";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import { CatalogProductItem } from "../../sourcewiz/utils/pptxExport";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "../../sourcewiz/pages/SourcewizProductsPage";
import {
  CATALOGUE_PRODUCTS_UPDATED_EVENT,
  fetchCatalogueProductsFromDb,
  readCachedCatalogueProducts,
} from "../../sourcewiz/api/catalogueProductsApi";

function loadCatalogue2Products(): CatalogProductItem[] {
  return readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS);
}

function parseDimensionsLWH(
  prod: CatalogProductItem
): { lengthCm: number | null; widthCm: number | null; heightCm: number | null } {
  const fd = prod.fullDetails || {};
  const explicitL = prod.lengthCm ?? (fd.lengthCm ? parseFloat(fd.lengthCm) : null);
  const explicitW = prod.widthCm ?? (fd.widthCm ? parseFloat(fd.widthCm) : null);
  const explicitH = prod.heightCm ?? (fd.heightCm ? parseFloat(fd.heightCm) : null);
  if (
    explicitL &&
    !isNaN(Number(explicitL)) &&
    explicitW &&
    !isNaN(Number(explicitW)) &&
    explicitH &&
    !isNaN(Number(explicitH))
  ) {
    return {
      lengthCm: Number(explicitL),
      widthCm: Number(explicitW),
      heightCm: Number(explicitH),
    };
  }

  const rawSize = String(prod.sizeCm || prod.dimensions || fd.sizeCm || "").trim();
  if (rawSize) {
    const matches = rawSize.match(/\d+(?:\.\d+)?/g);
    if (matches && matches.length >= 3) {
      return {
        lengthCm: parseFloat(matches[0]),
        widthCm: parseFloat(matches[1]),
        heightCm: parseFloat(matches[2]),
      };
    }
    if (matches && matches.length === 2) {
      return {
        lengthCm: parseFloat(matches[0]),
        widthCm: parseFloat(matches[1]),
        heightCm: null,
      };
    }
  }

  return { lengthCm: null, widthCm: null, heightCm: null };
}

function extractCatalogueMainPicture(prod: CatalogProductItem): string {
  if (typeof prod.image === "string" && prod.image.trim() && !prod.image.startsWith("blob:")) {
    return prod.image.trim();
  }
  if (Array.isArray(prod.images) && prod.images.length > 0) {
    const mainObj = prod.images.find(
      (im: any) => typeof im === "object" && im && im.isMain
    );
    const first = mainObj || prod.images[0];
    if (typeof first === "string" && !first.startsWith("blob:")) return first;
    if (typeof first === "object" && first) {
      const u = first.url || first.previewUrl || "";
      if (typeof u === "string" && !u.startsWith("blob:")) return u;
    }
  }
  return "";
}

function extractCatalogueSwatchImage(prod: CatalogProductItem): string {
  const fd = prod.fullDetails || {};
  const direct = prod.finishImage || fd.finishImage || "";
  if (typeof direct === "string" && direct.trim() && !direct.startsWith("blob:")) {
    return direct.trim();
  }
  if (Array.isArray(prod.images)) {
    const swatchImg = prod.images.find((im: any) => {
      if (!im || typeof im !== "object") return false;
      const lbl = String(im.label || "").toLowerCase();
      return lbl.includes("swatch") || lbl.includes("finish");
    });
    if (swatchImg) {
      const u = swatchImg.url || swatchImg.previewUrl || "";
      if (typeof u === "string" && !u.startsWith("blob:")) return u;
    }
  }
  return "";
}

function extractCatalogueFinishes(prod: CatalogProductItem): {
  woodFinish: string;
  metalFinish: string;
  combinedFinish: string;
} {
  const fd = prod.fullDetails || {};
  const woodFinish = String(prod.woodFinish ?? fd.woodFinish ?? "").trim();
  const metalFinish = String(prod.metalFinish ?? fd.metalFinish ?? "").trim();
  const combinedFinish = [woodFinish, metalFinish].filter(Boolean).join(" / ");
  return { woodFinish, metalFinish, combinedFinish };
}

function createEmptyItem(groupRef = ""): FactoryListItem {
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    groupRef,
    picture: "",
    itemCode: "",
    description: "",
    buyerCode: "",
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    qty: null,
    cbmPerPc: null,
    totalCbm: 0,
    woodFinish: "",
    metalFinish: "",
    finish: "",
    finishImage: "",
    material: "",
    updateNote: "",
    remarks: "",
  };
}

function computeCbmPerPc(
  lengthCm: number | null | undefined,
  widthCm: number | null | undefined,
  heightCm: number | null | undefined
): number {
  const l = Number(lengthCm) || 0;
  const w = Number(widthCm) || 0;
  const h = Number(heightCm) || 0;
  if (l <= 0 || w <= 0 || h <= 0) return 0;
  return Number(((l * w * h) / 1000000).toFixed(3));
}

function computeRowTotalCbm(qty: number | null | undefined, cbmPerPc: number | null | undefined): number {
  const q = Number(qty) || 0;
  const c = Number(cbmPerPc) || 0;
  return Number((q * c).toFixed(3));
}

function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function OrderInHandFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id && id !== "new");
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEditMode);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [masterBuyers, setMasterBuyers] = useState<Buyer[]>([]);
  const [catalogueProducts, setCatalogueProducts] = useState<CatalogProductItem[]>(() =>
    loadCatalogue2Products()
  );

  const [form, setForm] = useState<Partial<OrderInHandRecord>>({
    factoryList: "",
    aliasName: "",
    company: "LII",
    unit: "",
    country: "",
    orderDate: "",
    orderPunchingDate: getTodayLocalDate(),
    poNumber: "",
    erpNumber: "",
    productionDate: "",
    exFactoryDate: "",
    customerName: "",
    merchantName: "",
    marketplace: null,
    noOfProducts: null,
    totalQty: null,
    totalCbm: null,
    orderValue: null,
    currency: null,
    paymentStatus: null,
    productionStatus: null,
    qcStatus: null,
    packingStatus: null,
    dispatchStatus: null,
    expectedDispatchDate: "",
    expectedDelivery: "",
    priority: null,
    delayDays: null,
    currentStage: "",
    overallProgress: null,
  });

  const [items, setItems] = useState<FactoryListItem[]>([createEmptyItem("")]);

  useEffect(() => {
    loadMerchants();
    loadMasterBuyers();
    setCatalogueProducts(loadCatalogue2Products());
    fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS).then((fresh) => {
      setCatalogueProducts(fresh);
    });
    if (isEditMode && id) {
      loadOrder(id);
    } else {
      loadNextFactoryList();
    }

    const syncCatalogue = () => setCatalogueProducts(loadCatalogue2Products());
    const syncCatalogueFromDb = () => {
      fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS).then((fresh) =>
        setCatalogueProducts(fresh)
      );
    };
    window.addEventListener("focus", syncCatalogueFromDb);
    window.addEventListener("storage", syncCatalogue);
    window.addEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, syncCatalogue);
    return () => {
      window.removeEventListener("focus", syncCatalogueFromDb);
      window.removeEventListener("storage", syncCatalogue);
      window.removeEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, syncCatalogue);
    };
  }, [id]);

  async function loadMasterBuyers() {
    try {
      const mBuyers = await masterDataApi.getBuyers();
      setMasterBuyers(Array.isArray(mBuyers) ? mBuyers : []);
    } catch (err) {
      console.error("Failed to load master buyers:", err);
    }
  }

  // Strictly include ONLY non-empty Alias Names from Manage Buyers master
  const aliasBuyerOptions = useMemo(() => {
    const byKey = new Map<
      string,
      { id: string; aliasValue: string; buyerName: string; country: string }
    >();

    masterBuyers.forEach((b) => {
      const aliasVal = b.alias_name ? b.alias_name.trim() : "";
      if (!aliasVal) return;
      const key = aliasVal.toLowerCase();
      if (!byKey.has(key)) {
        byKey.set(key, {
          id: b.id,
          aliasValue: aliasVal,
          buyerName: (b.name || "").trim(),
          country: (b.country || "").trim(),
        });
      }
    });

    return Array.from(byKey.values()).sort((a, b) =>
      a.aliasValue.localeCompare(b.aliasValue)
    );
  }, [masterBuyers]);

  const handleSelectAliasName = (selectedAlias: string) => {
    if (!selectedAlias) {
      setForm((prev) => ({
        ...prev,
        aliasName: "",
        country: "",
        customerName: "",
      }));
      return;
    }
    const matched = aliasBuyerOptions.find(
      (opt) => opt.aliasValue.toLowerCase() === selectedAlias.toLowerCase()
    );
    setForm((prev) => ({
      ...prev,
      aliasName: selectedAlias,
      country: matched?.country || "",
      customerName: matched?.buyerName || "",
    }));
  };

  // Auto-sync country & customerName when aliasBuyerOptions finishes loading
  useEffect(() => {
    if (!form.aliasName || aliasBuyerOptions.length === 0) return;
    const matched = aliasBuyerOptions.find(
      (opt) => opt.aliasValue.toLowerCase() === form.aliasName!.toLowerCase()
    );
    if (!matched) return;
    setForm((prev) => {
      const nextCountry = matched.country || prev.country || "";
      const nextCustomer = matched.buyerName || prev.customerName || "";
      if (nextCountry === prev.country && nextCustomer === prev.customerName) {
        return prev;
      }
      return {
        ...prev,
        country: nextCountry,
        customerName: nextCustomer,
      };
    });
  }, [form.aliasName, aliasBuyerOptions]);

  const catalogueSkuOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ sku: string; label: string; product: CatalogProductItem }> = [];
    catalogueProducts.forEach((p) => {
      const skuVal = String(p.sku || p.id || "").trim();
      if (!skuVal) return;
      const key = skuVal.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push({
        sku: skuVal,
        label: skuVal,
        product: p,
      });
    });
    return list;
  }, [catalogueProducts]);

  const handleSelectCatalogueItemCode = (index: number, selectedSku: string) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        if (!selectedSku) {
          return {
            ...createEmptyItem(row.groupRef || ""),
            id: row.id,
          };
        }
        const hit = catalogueSkuOptions.find(
          (opt) => opt.sku.toLowerCase() === selectedSku.toLowerCase()
        );
        if (!hit) {
          return { ...row, itemCode: selectedSku };
        }

        const prod = hit.product;
        const fd = prod.fullDetails || {};
        const dims = parseDimensionsLWH(prod);
        const calcCbmFromDims = computeCbmPerPc(
          dims.lengthCm,
          dims.widthCm,
          dims.heightCm
        );
        const nextCbmPerPc =
          calcCbmFromDims > 0
            ? calcCbmFromDims
            : Number(prod.cbm || fd.cbm) || 0;
        const nextTotalCbm = computeRowTotalCbm(row.qty, nextCbmPerPc);
        const finishes = extractCatalogueFinishes(prod);
        const fallbackTitle = [
          prod.collectionName || fd.collectionName,
          prod.subCategory || fd.subCategory,
          prod.category || fd.category,
        ]
          .filter(Boolean)
          .join(" - ");

        return {
          ...row,
          itemCode: hit.sku,
          buyerCode: String(prod.buyerCode || fd.buyerCode || "").trim(),
          picture: extractCatalogueMainPicture(prod),
          lengthCm: dims.lengthCm,
          widthCm: dims.widthCm,
          heightCm: dims.heightCm,
          cbmPerPc: nextCbmPerPc,
          totalCbm: nextTotalCbm,
          woodFinish: finishes.woodFinish,
          metalFinish: finishes.metalFinish,
          finish: finishes.combinedFinish,
          finishImage: extractCatalogueSwatchImage(prod),
          material: String(prod.material || fd.material || "").trim(),
          description: String(
            prod.description ||
              fd.description ||
              prod.name ||
              fd.productName ||
              fallbackTitle ||
              ""
          ).trim(),
          remarks: String(prod.remarks || fd.remarks || row.remarks || "").trim(),
        };
      })
    );
  };

  async function loadNextFactoryList() {
    try {
      const nextNo = await orderInHandApi.getNextFactoryList();
      setForm((prev) => ({ ...prev, factoryList: prev.factoryList || nextNo }));
    } catch (err) {
      console.error("Failed to generate Factory List number:", err);
    }
  }

  async function loadMerchants() {
    try {
      const data = await masterDataApi.getMerchants();
      setMerchants(data.filter((m) => m.status === "active"));
    } catch (err) {
      console.error("Failed to load merchants:", err);
    }
  }

  async function loadOrder(orderId: string) {
    try {
      setInitialLoading(true);
      const data = await orderInHandApi.getById(orderId);
      setForm({
        ...data,
        company: data.company || "LII",
        unit: data.unit || "",
        factoryList: data.factoryList || "",
        aliasName: data.aliasName || "",
        productionDate: data.productionDate || "",
        orderPunchingDate:
          data.orderPunchingDate ||
          (data.createdAt ? String(data.createdAt).split("T")[0] : getTodayLocalDate()),
      });
      if (Array.isArray(data.factoryItems) && data.factoryItems.length > 0) {
        setItems(
          data.factoryItems.map((it) => {
            const calcCbm =
              (Number(it.lengthCm) || 0) > 0 &&
              (Number(it.widthCm) || 0) > 0 &&
              (Number(it.heightCm) || 0) > 0
                ? computeCbmPerPc(it.lengthCm, it.widthCm, it.heightCm)
                : Number(it.cbmPerPc) || 0;
            const hasExplicitFinishes =
              it.woodFinish !== undefined || it.metalFinish !== undefined;
            let resolvedWoodFinish = String(it.woodFinish ?? "");
            let resolvedMetalFinish = String(it.metalFinish ?? "");
            if (!hasExplicitFinishes && it.finish) {
              const parts = String(it.finish).split(" / ");
              resolvedWoodFinish = (parts[0] || "").trim();
              resolvedMetalFinish = parts.slice(1).join(" / ").trim();
            }
            return {
              ...createEmptyItem(),
              ...it,
              woodFinish: resolvedWoodFinish,
              metalFinish: resolvedMetalFinish,
              finish:
                [resolvedWoodFinish, resolvedMetalFinish].filter(Boolean).join(" / ") ||
                it.finish ||
                "",
              cbmPerPc: calcCbm,
              totalCbm: computeRowTotalCbm(it.qty, calcCbm),
            };
          })
        );
      } else {
        setItems([createEmptyItem(data.poNumber ? `${data.poNumber}-1` : "")]);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to load order");
      navigate("/admin/order-management/orders-list");
    } finally {
      setInitialLoading(false);
    }
  }

  // Live totals from Factory List items
  const totals = useMemo(() => {
    let qtySum = 0;
    let cbmSum = 0;
    let filledCount = 0;

    for (const item of items) {
      const q = Number(item.qty) || 0;
      const c = computeRowTotalCbm(item.qty, item.cbmPerPc);
      qtySum += q;
      cbmSum += c;
      if (
        item.itemCode?.trim() ||
        item.description?.trim() ||
        item.buyerCode?.trim() ||
        q > 0
      ) {
        filledCount += 1;
      }
    }

    return {
      totalQty: qtySum,
      totalCbm: Number(cbmSum.toFixed(3)),
      productCount: filledCount || items.length,
    };
  }, [items]);

  const getNextGroupRef = () => {
    const base = (form.poNumber || "").trim();
    if (!base) return "";
    const uniqueGroups = new Set(
      items.map((it) => (it.groupRef || "").trim()).filter(Boolean)
    );
    return `${base}-${uniqueGroups.size + 1}`;
  };

  const handleAddItem = () => {
    setItems((prev) => [...prev, createEmptyItem(getNextGroupRef())]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) {
      setItems([createEmptyItem(form.poNumber ? `${form.poNumber}-1` : "")]);
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const updateItemField = <K extends keyof FactoryListItem>(
    index: number,
    field: K,
    value: FactoryListItem[K]
  ) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, [field]: value };
        if (field === "lengthCm" || field === "widthCm" || field === "heightCm") {
          updated.cbmPerPc = computeCbmPerPc(updated.lengthCm, updated.widthCm, updated.heightCm);
          updated.totalCbm = computeRowTotalCbm(updated.qty, updated.cbmPerPc);
        } else if (field === "qty" || field === "cbmPerPc") {
          updated.totalCbm = computeRowTotalCbm(updated.qty, updated.cbmPerPc);
        } else if (field === "woodFinish" || field === "metalFinish") {
          updated.finish = [updated.woodFinish, updated.metalFinish]
            .map((v) => String(v || "").trim())
            .filter(Boolean)
            .join(" / ");
        }
        return updated;
      })
    );
  };

  const handleImageUpload = async (
    index: number,
    field: "picture" | "finishImage",
    file: File | undefined
  ) => {
    if (!file) return;
    const key = `${index}_${field}`;
    setUploadingKey(key);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await axiosInstance.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const fileUrl = res.data?.data?.fileUrl || "";
      if (!fileUrl) {
        throw new Error("Upload did not return a file URL");
      }
      updateItemField(index, field, fileUrl);
    } catch (err) {
      console.error("Image upload failed:", err);
      alert("Failed to upload image. Please try again.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.orderDate) {
      alert("Please select an Order Receive Date.");
      return;
    }

    setLoading(true);
    try {
      const cleanedItems = items.map((it) => {
        const cbmPerPc = computeCbmPerPc(it.lengthCm, it.widthCm, it.heightCm);
        return {
          ...it,
          cbmPerPc,
          totalCbm: computeRowTotalCbm(it.qty, cbmPerPc),
        };
      });

      const payload: Partial<OrderInHandRecord> = {
        ...form,
        factoryList: form.factoryList?.trim() || null,
        aliasName: form.aliasName?.trim() || null,
        company: form.company?.trim() || "LII",
        unit: form.unit?.trim() || null,
        country: form.country?.trim() || null,
        poNumber: form.poNumber?.trim() || null,
        erpNumber: form.erpNumber?.trim() || null,
        orderPunchingDate: form.orderPunchingDate || getTodayLocalDate(),
        productionDate: form.productionDate || null,
        exFactoryDate: form.exFactoryDate || null,
        expectedDispatchDate: form.expectedDispatchDate || null,
        expectedDelivery: form.expectedDelivery || null,
        customerName:
          form.customerName?.trim() ||
          form.factoryList?.trim() ||
          form.company?.trim() ||
          "N/A",
        merchantName: form.merchantName?.trim() || "",
        noOfProducts: totals.productCount,
        totalQty: totals.totalQty,
        totalCbm: totals.totalCbm,
        factoryItems: cleanedItems,
      };

      if (isEditMode && id) {
        await orderInHandApi.update(id, payload);
      } else {
        await orderInHandApi.create(payload);
      }
      navigate("/admin/order-management/orders-list");
    } catch (err: any) {
      console.error(err);
      alert(err?.response?.data?.error || "Failed to save order");
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <div style={{ padding: 48, textAlign: "center", color: "#64748b", fontFamily: "Inter, system-ui, sans-serif" }}>
        Loading Factory List order details...
      </div>
    );
  }

  return (
    <div style={pageWrapper}>
      <style>{`
        .no-spinner::-webkit-outer-spin-button,
        .no-spinner::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        .no-spinner {
          -moz-appearance: textfield;
          appearance: textfield;
        }
      `}</style>
      <form onSubmit={handleSubmit}>
        {/* Top Sticky Action Bar */}
        <div style={topBar}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#0f172a", letterSpacing: "-0.01em" }}>
                {isEditMode ? "Edit Order" : "Add Order"}
              </h1>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={kpiPill}>
              <span style={kpiLabel}>Items</span>
              <strong style={kpiValue}>{totals.productCount}</strong>
            </div>
            <div style={kpiPill}>
              <span style={kpiLabel}>Total Qty</span>
              <strong style={kpiValue}>{totals.totalQty}</strong>
            </div>
            <div style={{ ...kpiPill, background: "#eef2ff", borderColor: "#c7d2fe" }}>
              <span style={{ ...kpiLabel, color: "#4338ca" }}>Total CBM</span>
              <strong style={{ ...kpiValue, color: "#312e81" }}>{totals.totalCbm.toFixed(3)}</strong>
            </div>

            <button
              type="button"
              onClick={() => navigate("/admin/order-management/orders-list")}
              style={secondaryBtn}
            >
              Cancel
            </button>
            <button type="submit" disabled={loading} style={primaryBtn}>
              {loading ? "Saving..." : isEditMode ? "Update Order" : "Save Order"}
            </button>
          </div>
        </div>

        {/* Section 1: Factory List Header Information */}
        <div style={cardStyle}>
          <div style={cardHeader}>
            <div>
              <h2 style={cardTitle}>Factory List Header Details</h2>
            </div>
          </div>

          <div style={headerGrid}>
            <div>
              <label style={labelStyle}>Factory List (Auto)</label>
              <input
                type="text"
                readOnly
                value={form.factoryList || ""}
                style={{
                  ...inputStyle,
                  background: "#f1f5f9",
                  color: "#334155",
                  fontWeight: 600,
                  cursor: "not-allowed",
                }}
              />
            </div>

            <div>
              <label style={labelStyle}>Alias Name</label>
              <select
                value={form.aliasName || ""}
                onChange={(e) => handleSelectAliasName(e.target.value)}
                style={inputStyle}
              >
                <option value="">Select Alias Name...</option>
                {form.aliasName &&
                  !aliasBuyerOptions.some((opt) => opt.aliasValue === form.aliasName) && (
                    <option value={form.aliasName}>{form.aliasName}</option>
                  )}
                {aliasBuyerOptions.map((opt) => (
                  <option key={opt.id} value={opt.aliasValue}>
                    {opt.aliasValue}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Country</label>
              <input
                type="text"
                readOnly
                value={form.country || ""}
                style={{
                  ...inputStyle,
                  background: "#f1f5f9",
                  color: "#334155",
                  fontWeight: 600,
                  cursor: "not-allowed",
                }}
              />
            </div>

            <div>
              <label style={labelStyle}>Order Receive Date *</label>
              <input
                type="date"
                required
                max={form.orderPunchingDate || getTodayLocalDate()}
                value={form.orderDate || ""}
                onChange={(e) => setForm({ ...form, orderDate: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Order Punching Date (Auto)</label>
              <input
                type="date"
                readOnly
                value={form.orderPunchingDate || getTodayLocalDate()}
                style={{
                  ...inputStyle,
                  background: "#f1f5f9",
                  color: "#334155",
                  fontWeight: 600,
                  cursor: "not-allowed",
                }}
              />
            </div>

            <div>
              <label style={labelStyle}>Order No / PO No. *</label>
              <input
                type="text"
                required
                value={form.poNumber || ""}
                onChange={(e) => setForm({ ...form, poNumber: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Production Date</label>
              <input
                type="date"
                value={form.productionDate || ""}
                onChange={(e) => setForm({ ...form, productionDate: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Ex-Factory Date</label>
              <input
                type="date"
                value={form.exFactoryDate || ""}
                onChange={(e) => setForm({ ...form, exFactoryDate: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Unit</label>
              <select
                value={form.unit || ""}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                style={inputStyle}
              >
                <option value="">Select Unit...</option>
                <option value="LII">LII</option>
                <option value="LIE">LIE</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Factory List Items (Grid View - No Horizontal Scroll) */}
        <div style={cardStyle}>
          <div style={cardHeader}>
            <div>
              <h2 style={cardTitle}>Factory List Items</h2>
            </div>
            <button type="button" onClick={handleAddItem} style={addRowBtn}>
              + Add Item
            </button>
          </div>

          <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 16 }}>
            {items.map((item, idx) => {
              const rowTotalCbm = computeRowTotalCbm(item.qty, item.cbmPerPc);
              const picUploading = uploadingKey === `${idx}_picture`;
              const finishUploading = uploadingKey === `${idx}_finishImage`;

              return (
                <div
                  key={item.id}
                  style={{
                    border: "1px solid #cbd5e1",
                    borderRadius: 10,
                    background: "#ffffff",
                    overflow: "hidden",
                    boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                  }}
                >
                  {/* Item Card Header */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                      padding: "10px 16px",
                      background: "#f1f5f9",
                      borderBottom: "1px solid #e2e8f0",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span
                        style={{
                          background: "#0f172a",
                          color: "#ffffff",
                          fontSize: 11.5,
                          fontWeight: 700,
                          padding: "3px 9px",
                          borderRadius: 999,
                        }}
                      >
                        Item #{idx + 1}
                      </span>
                      {item.itemCode && (
                        <span style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}>
                          {item.itemCode}
                        </span>
                      )}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: "#312e81",
                          background: "#eef2ff",
                          border: "1px solid #c7d2fe",
                          padding: "3px 10px",
                          borderRadius: 6,
                        }}
                      >
                        Total CBM: {rowTotalCbm.toFixed(3)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        style={{
                          ...rowIconBtn,
                          color: "#dc2626",
                          borderColor: "#fecaca",
                          background: "#fef2f2",
                          padding: "5px 12px",
                          fontSize: 12,
                        }}
                        title="Delete item"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Item Card Body — Multi-Row Grid (Zero Horizontal Scroll) */}
                  <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
                    {/* Grid Row 1: Identification & Picture */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                        gap: 14,
                        alignItems: "start",
                      }}
                    >
                      <div>
                        <label style={labelStyle}>Item Code</label>
                        <select
                          value={item.itemCode || ""}
                          onChange={(e) =>
                            handleSelectCatalogueItemCode(idx, e.target.value)
                          }
                          style={inputStyle}
                        >
                          <option value="">Select Item Code...</option>
                          {item.itemCode &&
                            !catalogueSkuOptions.some(
                              (opt) =>
                                opt.sku.toLowerCase() ===
                                item.itemCode!.toLowerCase()
                            ) && (
                              <option value={item.itemCode}>
                                {item.itemCode}
                              </option>
                            )}
                          {catalogueSkuOptions.map((opt) => (
                            <option key={opt.sku} value={opt.sku}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={labelStyle}>Buyer Code</label>
                        <input
                          type="text"
                          value={item.buyerCode || ""}
                          onChange={(e) => updateItemField(idx, "buyerCode", e.target.value)}
                          style={inputStyle}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Picture</label>
                        {item.picture ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <img
                              src={getAssetUrl(item.picture)}
                              alt="Product"
                              onClick={() => setPreviewImage(getAssetUrl(item.picture))}
                              style={{ ...thumbStyle, width: 42, height: 42 }}
                              title="Click to enlarge"
                            />
                            <div style={{ display: "flex", gap: 8 }}>
                              <label style={miniLinkBtn}>
                                Replace
                                <input
                                  type="file"
                                  accept="image/*"
                                  style={{ display: "none" }}
                                  onChange={(e) => handleImageUpload(idx, "picture", e.target.files?.[0])}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => updateItemField(idx, "picture", "")}
                                style={{ ...miniLinkBtn, color: "#dc2626" }}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label
                            style={{
                              ...uploadBoxStyle,
                              width: "100%",
                              height: 39,
                              boxSizing: "border-box",
                            }}
                          >
                            {picUploading ? "Uploading..." : "+ Upload Product Photo"}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={picUploading}
                              style={{ display: "none" }}
                              onChange={(e) => handleImageUpload(idx, "picture", e.target.files?.[0])}
                            />
                          </label>
                        )}
                      </div>
                    </div>

                    {/* Grid Row 2: Dimensions, Qty & Auto-Calculated CBM */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(115px, 1fr))",
                        gap: 12,
                        background: "#f8fafc",
                        padding: 12,
                        borderRadius: 8,
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      <div>
                        <label style={labelStyle}>L (cms)</label>
                        <input
                          type="number"
                          step="any"
                          className="no-spinner"
                          onWheel={(e) => e.currentTarget.blur()}
                          value={item.lengthCm ?? ""}
                          onChange={(e) =>
                            updateItemField(idx, "lengthCm", e.target.value === "" ? null : parseFloat(e.target.value))
                          }
                          style={{ ...inputStyle, textAlign: "center" }}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>W (cms)</label>
                        <input
                          type="number"
                          step="any"
                          className="no-spinner"
                          onWheel={(e) => e.currentTarget.blur()}
                          value={item.widthCm ?? ""}
                          onChange={(e) =>
                            updateItemField(idx, "widthCm", e.target.value === "" ? null : parseFloat(e.target.value))
                          }
                          style={{ ...inputStyle, textAlign: "center" }}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>H (cms)</label>
                        <input
                          type="number"
                          step="any"
                          className="no-spinner"
                          onWheel={(e) => e.currentTarget.blur()}
                          value={item.heightCm ?? ""}
                          onChange={(e) =>
                            updateItemField(idx, "heightCm", e.target.value === "" ? null : parseFloat(e.target.value))
                          }
                          style={{ ...inputStyle, textAlign: "center" }}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Qty</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className="no-spinner"
                          onWheel={(e) => e.currentTarget.blur()}
                          value={item.qty ?? ""}
                          onChange={(e) =>
                            updateItemField(idx, "qty", e.target.value === "" ? null : parseInt(e.target.value, 10))
                          }
                          style={{ ...inputStyle, textAlign: "center", fontWeight: 700 }}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>CBM / Pc (Auto)</label>
                        <div
                          style={{
                            ...autoTotalBadge,
                            background: "#f1f5f9",
                            color: "#334155",
                            borderColor: "#cbd5e1",
                            textAlign: "center",
                            padding: "9px 8px",
                            fontSize: 13.5,
                          }}
                          title="Auto-calculated: (L × W × H) / 1,000,000"
                        >
                          {(Number(item.cbmPerPc) || 0).toFixed(3)}
                        </div>
                      </div>

                      <div>
                        <label style={labelStyle}>Total CBM (Auto)</label>
                        <div
                          style={{
                            ...autoTotalBadge,
                            textAlign: "center",
                            padding: "9px 8px",
                            fontSize: 13.5,
                          }}
                        >
                          {rowTotalCbm.toFixed(3)}
                        </div>
                      </div>
                    </div>

                    {/* Grid Row 3: Wood Finish, Metal Finish & Material */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                        gap: 14,
                      }}
                    >
                      <div>
                        <label style={labelStyle}>Wood Finish</label>
                        <input
                          type="text"
                          value={item.woodFinish || ""}
                          onChange={(e) => updateItemField(idx, "woodFinish", e.target.value)}
                          style={inputStyle}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Metal Finish</label>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <input
                            type="text"
                            value={item.metalFinish || ""}
                            onChange={(e) => updateItemField(idx, "metalFinish", e.target.value)}
                            style={inputStyle}
                          />
                          {item.finishImage ? (
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                              <img
                                src={getAssetUrl(item.finishImage)}
                                alt="Finish"
                                onClick={() => setPreviewImage(getAssetUrl(item.finishImage))}
                                style={{
                                  width: 34,
                                  height: 34,
                                  borderRadius: 6,
                                  objectFit: "cover",
                                  border: "1px solid #cbd5e1",
                                  cursor: "pointer",
                                }}
                                title="View finish swatch"
                              />
                              <label style={miniLinkBtn}>
                                Replace
                                <input
                                  type="file"
                                  accept="image/*"
                                  style={{ display: "none" }}
                                  onChange={(e) =>
                                    handleImageUpload(idx, "finishImage", e.target.files?.[0])
                                  }
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => updateItemField(idx, "finishImage", "")}
                                style={{ ...miniLinkBtn, color: "#dc2626" }}
                              >
                                Clear
                              </button>
                            </div>
                          ) : (
                            <label
                              style={{
                                ...miniLinkBtn,
                                flexShrink: 0,
                                border: "1px dashed #94a3b8",
                                borderRadius: 6,
                                padding: "8px 10px",
                                background: "#f8fafc",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {finishUploading ? "Uploading..." : "+ Swatch"}
                              <input
                                type="file"
                                accept="image/*"
                                disabled={finishUploading}
                                style={{ display: "none" }}
                                onChange={(e) => handleImageUpload(idx, "finishImage", e.target.files?.[0])}
                              />
                            </label>
                          )}
                        </div>
                      </div>

                      <div>
                        <label style={labelStyle}>Material</label>
                        <input
                          type="text"
                          value={item.material || ""}
                          onChange={(e) => updateItemField(idx, "material", e.target.value)}
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    {/* Grid Row 4: Description & Remarks */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                        gap: 14,
                      }}
                    >
                      <div>
                        <label style={labelStyle}>Description</label>
                        <textarea
                          rows={2}
                          value={item.description || ""}
                          onChange={(e) => updateItemField(idx, "description", e.target.value)}
                          style={{ ...cellTextarea, padding: "9px 12px", fontSize: 13.5, borderRadius: 8 }}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Remarks</label>
                        <textarea
                          rows={2}
                          value={item.remarks || ""}
                          onChange={(e) => updateItemField(idx, "remarks", e.target.value)}
                          style={{ ...cellTextarea, padding: "9px 12px", fontSize: 13.5, borderRadius: 8 }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Totals & Add Button Footer */}
          <div
            style={{
              padding: "14px 20px",
              borderTop: "1px solid #e2e8f0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
              background: "#f1f5f9",
              borderRadius: "0 0 12px 12px",
            }}
          >
            <button type="button" onClick={handleAddItem} style={addRowBtn}>
              + Add Another Item
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a" }}>
                TOTAL QTY: <span style={{ color: "#1e293b", fontSize: 15 }}>{totals.totalQty}</span>
              </div>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: "#312e81",
                  background: "#eef2ff",
                  border: "1px solid #c7d2fe",
                  padding: "5px 12px",
                  borderRadius: 8,
                }}
              >
                TOTAL CBM: <span style={{ fontSize: 15 }}>{totals.totalCbm.toFixed(3)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Commercial & Tracking Details */}
        <div style={cardStyle}>
          <div style={cardHeader}>
            <div>
              <h2 style={cardTitle}>Commercial &amp; Tracking Details</h2>
            </div>
          </div>

          <div style={commercialGrid}>
              <div>
                <label style={labelStyle}>Customer / Buyer Name</label>
                <input
                  type="text"
                  readOnly
                  value={form.customerName || ""}
                  style={{
                    ...inputStyle,
                    background: "#f1f5f9",
                    color: "#334155",
                    fontWeight: 600,
                    cursor: "not-allowed",
                  }}
                />
              </div>

              <div>
                <label style={labelStyle}>Merchant Name</label>
                <select
                  value={form.merchantName || ""}
                  onChange={(e) => setForm({ ...form, merchantName: e.target.value })}
                  style={inputStyle}
                >
                  <option value="">Select Merchant...</option>
                  {merchants.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Order Value</label>
                <input
                  type="number"
                  step="0.01"
                  className="no-spinner"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={form.orderValue ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      orderValue: e.target.value === "" ? null : parseFloat(e.target.value),
                    })
                  }
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Currency</label>
                <select
                  value={form.currency || ""}
                  onChange={(e) => setForm({ ...form, currency: (e.target.value || null) as any })}
                  style={inputStyle}
                >
                  <option value="">Select...</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="INR">INR</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>Payment Status</label>
                <select
                  value={form.paymentStatus || ""}
                  onChange={(e) => setForm({ ...form, paymentStatus: (e.target.value || null) as any })}
                  style={inputStyle}
                >
                  <option value="">Select...</option>
                  <option value="Paid">Paid</option>
                  <option value="Partial">Partial</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
          </div>
        </div>

        {/* Bottom Submit Footer */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 20, marginBottom: 32 }}>
          <button
            type="button"
            onClick={() => navigate("/admin/order-management/orders-list")}
            style={secondaryBtn}
          >
            Cancel
          </button>
          <button type="submit" disabled={loading} style={{ ...primaryBtn, padding: "11px 28px" }}>
            {loading ? "Saving Order..." : isEditMode ? "Update Factory List Order" : "Save Factory List Order"}
          </button>
        </div>
      </form>

      {/* Image Preview Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.72)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: 12,
              maxWidth: "85vw",
              maxHeight: "85vh",
              position: "relative",
              boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
            }}
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              style={{
                position: "absolute",
                top: -12,
                right: -12,
                width: 32,
                height: 32,
                borderRadius: "50%",
                border: "none",
                background: "#0f172a",
                color: "#fff",
                fontWeight: 700,
                cursor: "pointer",
                fontSize: 16,
              }}
            >
              ×
            </button>
            <img
              src={previewImage}
              alt="Preview"
              style={{ maxWidth: "80vw", maxHeight: "78vh", objectFit: "contain", borderRadius: 8, display: "block" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

const pageWrapper: React.CSSProperties = {
  padding: "20px 24px",
  background: "#f8fafc",
  minHeight: "100vh",
  fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const topBar: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap",
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  padding: "16px 20px",
  marginBottom: 20,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
};

const kpiPill: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  background: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  padding: "5px 12px",
  minWidth: 74,
};

const kpiLabel: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  textTransform: "uppercase",
  color: "#64748b",
  letterSpacing: "0.04em",
};

const kpiValue: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 700,
  color: "#0f172a",
};

const cardStyle: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  marginBottom: 20,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
  overflow: "hidden",
};

const cardHeader: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  flexWrap: "wrap",
  padding: "14px 20px",
  borderBottom: "1px solid #e2e8f0",
  background: "#ffffff",
};

const cardTitle: React.CSSProperties = {
  margin: 0,
  fontSize: 15,
  fontWeight: 700,
  color: "#0f172a",
};

const headerGrid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
  gap: 16,
  padding: 20,
};

const commercialGrid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
  gap: 16,
  padding: 20,
};

const labelStyle: React.CSSProperties = {
  display: "block",
  marginBottom: 6,
  fontSize: 12,
  fontWeight: 600,
  color: "#334155",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 12px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 14,
  color: "#0f172a",
  background: "#ffffff",
  boxSizing: "border-box",
  outline: "none",
};

const tableScrollWrapper: React.CSSProperties = {
  width: "100%",
  overflowX: "auto",
};

const tableStyle: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 13,
};

const thStyle: React.CSSProperties = {
  background: "#0f172a",
  color: "#f8fafc",
  fontWeight: 600,
  fontSize: 11,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  padding: "11px 8px",
  textAlign: "left",
  whiteSpace: "nowrap",
  borderRight: "1px solid #1e293b",
};

const tdStyle: React.CSSProperties = {
  padding: "8px 6px",
  verticalAlign: "top",
  borderRight: "1px solid #f1f5f9",
};

const cellInput: React.CSSProperties = {
  width: "100%",
  padding: "6px 8px",
  border: "1px solid #cbd5e1",
  borderRadius: 6,
  fontSize: 12.5,
  color: "#0f172a",
  background: "#ffffff",
  boxSizing: "border-box",
};

const cellTextarea: React.CSSProperties = {
  width: "100%",
  padding: "6px 8px",
  border: "1px solid #cbd5e1",
  borderRadius: 6,
  fontSize: 12.5,
  color: "#0f172a",
  background: "#ffffff",
  boxSizing: "border-box",
  resize: "vertical",
  fontFamily: "inherit",
  lineHeight: 1.35,
};

const autoTotalBadge: React.CSSProperties = {
  background: "#eef2ff",
  color: "#312e81",
  border: "1px solid #c7d2fe",
  borderRadius: 6,
  padding: "6px 6px",
  fontWeight: 700,
  fontSize: 12.5,
};

const thumbStyle: React.CSSProperties = {
  width: 56,
  height: 56,
  objectFit: "cover",
  borderRadius: 6,
  border: "1px solid #cbd5e1",
  cursor: "pointer",
};

const uploadBoxStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 72,
  height: 54,
  border: "1.5px dashed #94a3b8",
  borderRadius: 6,
  background: "#f8fafc",
  color: "#475569",
  fontSize: 11,
  fontWeight: 600,
  cursor: "pointer",
};

const miniLinkBtn: React.CSSProperties = {
  background: "none",
  border: "none",
  padding: 0,
  fontSize: 11,
  fontWeight: 600,
  color: "#4f46e5",
  cursor: "pointer",
};

const primaryBtn: React.CSSProperties = {
  background: "#4f46e5",
  color: "#ffffff",
  padding: "9px 20px",
  border: "none",
  borderRadius: 8,
  fontSize: 13.5,
  fontWeight: 600,
  cursor: "pointer",
  boxShadow: "0 1px 2px rgba(79, 70, 229, 0.25)",
};

const secondaryBtn: React.CSSProperties = {
  background: "#ffffff",
  color: "#334155",
  padding: "9px 18px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 13.5,
  fontWeight: 600,
  cursor: "pointer",
};

const addRowBtn: React.CSSProperties = {
  background: "#eef2ff",
  color: "#4338ca",
  border: "1px solid #c7d2fe",
  padding: "7px 14px",
  borderRadius: 8,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
};

const rowIconBtn: React.CSSProperties = {
  background: "#ffffff",
  color: "#475569",
  border: "1px solid #cbd5e1",
  borderRadius: 5,
  padding: "3px 6px",
  fontSize: 10.5,
  fontWeight: 600,
  cursor: "pointer",
};
