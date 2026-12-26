import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import { documentApi } from "../../documents/api/documentApi";
import SourcewizBulkUploadPanel from "../components/SourcewizBulkUploadPanel";
import {
  fetchCatalogueProductsFromDb,
  persistCatalogueProductsEverywhere,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";
import { CatalogProductItem } from "../utils/pptxExport";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";
import "../Sourcewiz.css";

interface ProductImage {
  id: string;
  label: string;
  url: string;
  previewUrl: string;
  isMain?: boolean;
}

type OuterTab = "basic" | "variants" | "packing" | "costing" | "attachments";
type SectionStep = 1 | 2 | 3 | 4;
type LabelFormatType = "only_qr" | "details_qr" | "image_details_qr";

const STANDARD_CATEGORIES = [
  "Furniture",
  "Chairs",
  "Tables",
  "Storage",
  "Sofas",
  "Home Decor",
  "Lighting",
  "Outdoor",
  "Decor",
];

const STANDARD_SUBCATEGORIES = [
  "High Cabinet",
  "Sideboards",
  "Dining Table",
  "Dining Chairs",
  "Lounge Chairs",
  "Accent Chairs",
  "Coffee Tables",
  "Console Table",
  "Bookshelf",
  "TV Unit",
];

const CURRENCIES = ["USD", "EUR", "GBP", "INR"];
const UNITS = ["per Pc", "per Set", "per Pair", "per Carton"];

const LABEL_ATTRIBUTES_GRID: string[] = [
  "Collection Name",
  "Color",
  "Production Technique",
  "Material",
  "Size (CM)",
  "Product Name",
  "Assembled/KD",
  "Selling Price",
  "20'ft",
  "Metal Finish",
  "Wood Finish",
  "CBM",
  "Loadability (40'ft HC)",
  "40'ft GP",
  "Sampling Time",
  "Production Time",
  "MOQ",
  "Remarks",
  "Buyer session notes",
];

const DEFAULT_IMAGE_DETAILS_ATTRS: string[] = [
  "Collection Name",
  "Material",
  "Size (CM)",
  "Product Name",
  "Assembled/KD",
  "Metal Finish",
  "Wood Finish",
  "CBM",
];

function parseLwhFromSize(sizeText: string): { l: number | null; w: number | null; h: number | null } {
  const nums = String(sizeText || "").match(/\d+(?:\.\d+)?/g);
  if (nums && nums.length >= 3) {
    const l = parseFloat(nums[0]);
    const w = parseFloat(nums[1]);
    const h = parseFloat(nums[2]);
    return {
      l: !isNaN(l) ? l : null,
      w: !isNaN(w) ? w : null,
      h: !isNaN(h) ? h : null,
    };
  }
  return { l: null, w: null, h: null };
}

export default function SourcewizProductFormPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const editId = id || searchParams.get("editId");
  const isEditMode = Boolean(editId);

  const [uploadMode, setUploadMode] = useState<"single" | "bulk">(
    searchParams.get("mode") === "bulk" ? "bulk" : "single"
  );

  const [allProducts, setAllProducts] = useState<CatalogProductItem[]>([]);
  const [editingOriginal, setEditingOriginal] = useState<CatalogProductItem | null>(null);

  const [outerTab, setOuterTab] = useState<OuterTab>("basic");
  const [activeSection, setActiveSection] = useState<SectionStep>(1);
  const [showAllPhotosModal, setShowAllPhotosModal] = useState(false);
  const [subCatDropdownOpen, setSubCatDropdownOpen] = useState(false);
  const [subCatInputText, setSubCatInputText] = useState("");

  // Select Label right-drawer state
  const [isLabelDrawerOpen, setIsLabelDrawerOpen] = useState(false);
  const [selectedLabelFormat, setSelectedLabelFormat] = useState<LabelFormatType | null>(null);
  const [detailsQrAttrs, setDetailsQrAttrs] = useState<string[]>([]);
  const [imageDetailsQrAttrs, setImageDetailsQrAttrs] = useState<string[]>(DEFAULT_IMAGE_DETAILS_ATTRS);
  const [setAsDefaultLabel, setSetAsDefaultLabel] = useState(false);

  // Toggles in Section 3 (Internal Details)
  const [isOutsourcedVendor, setIsOutsourcedVendor] = useState(false);
  const [isExclusiveBuyer, setIsExclusiveBuyer] = useState(false);

  // Variants state (for Variants tab)
  const [variants, setVariants] = useState<
    Array<{ id: string; sku: string; color: string; sizeCm: string; price: string }>
  >([]);
  const [newVariantColor, setNewVariantColor] = useState("");
  const [newVariantSize, setNewVariantSize] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("");

  const [images, setImages] = useState<ProductImage[]>([]);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string>("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sec1Ref = useRef<HTMLDivElement | null>(null);
  const sec2Ref = useRef<HTMLDivElement | null>(null);
  const sec3Ref = useRef<HTMLDivElement | null>(null);
  const sec4Ref = useRef<HTMLDivElement | null>(null);

  const [formData, setFormData] = useState({
    // 1. Basic Details
    category: "",
    subCategory: "",
    productId: "",
    buyerCode: "",

    // 2. Product Info
    collectionName: "",
    color: "",
    productionTechnique: "",
    material: "",
    sizeCm: "",
    lengthCm: "",
    widthCm: "",
    heightCm: "",
    productName: "",
    description: "",
    assembledKd: "",
    sellingPriceCurrency: "",
    sellingPriceVal: "",
    sellingPriceUnit: "",
    ft20: "",
    metalFinish: "",
    woodFinish: "",
    finishImage: "",
    cbm: "",
    loadability40ftHc: "",
    gp40ft: "",
    netWeight: "",
    grossWeight: "",

    // 3. Internal Details
    theme: "",
    season: "",
    internalCostPriceCurrency: "",
    internalCostPriceVal: "",
    internalCostPriceUnit: "",
    searchKeywords: "",
    vendorName: "",
    priceFromVendorCurrency: "",
    priceFromVendorVal: "",
    priceFromVendorUnit: "",
    exclusiveFor: "",

    // 4. Production Details
    samplingTime: "",
    productionTime: "",
    moq: "",
    remarks: "",
    buyerSessionNotes: "",
  });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3500);
  };

  // Load all products & populate edit target
  useEffect(() => {
    const populateFromItem = (item: CatalogProductItem) => {
      setEditingOriginal(item);
      const fd = item.fullDetails || {};
      const parsedDims = parseLwhFromSize(item.sizeCm || item.dimensions || fd.sizeCm || "");

      const nextVendorName = item.vendorName ?? fd.vendorName ?? "";
      const nextVendorPrice = item.priceFromVendor ?? fd.priceFromVendorVal ?? "";
      const nextExclusive = item.exclusiveFor ?? fd.exclusiveFor ?? "";
      const nextBuyerCode = item.buyerCode ?? fd.buyerCode ?? "";

      setIsOutsourcedVendor(Boolean(nextVendorName || nextVendorPrice || fd.isOutsourcedVendor));
      setIsExclusiveBuyer(Boolean(nextExclusive || fd.isExclusiveBuyer));

      if (Array.isArray(fd.variants)) {
        setVariants(fd.variants);
      }

      setFormData({
        category: item.category ?? fd.category ?? "",
        subCategory: item.subCategory ?? fd.subCategory ?? "",
        productId: item.sku ?? fd.productId ?? String(item.id || ""),
        buyerCode: nextBuyerCode,

        collectionName: item.collectionName ?? fd.collectionName ?? "",
        color: item.color ?? fd.color ?? "",
        productionTechnique: item.productionTechnique ?? fd.productionTechnique ?? "",
        material: item.material ?? fd.material ?? "",
        sizeCm: item.sizeCm ?? item.dimensions ?? fd.sizeCm ?? "",
        lengthCm:
          item.lengthCm != null
            ? String(item.lengthCm)
            : fd.lengthCm ?? (parsedDims.l != null ? String(parsedDims.l) : ""),
        widthCm:
          item.widthCm != null
            ? String(item.widthCm)
            : fd.widthCm ?? (parsedDims.w != null ? String(parsedDims.w) : ""),
        heightCm:
          item.heightCm != null
            ? String(item.heightCm)
            : fd.heightCm ?? (parsedDims.h != null ? String(parsedDims.h) : ""),
        productName: item.name ?? fd.productName ?? "",
        description: item.description ?? fd.description ?? "",
        assembledKd: item.assembledKd ?? fd.assembledKd ?? "",
        sellingPriceCurrency:
          fd.sellingPriceCurrency || (item.fobPriceUsd ? "USD" : ""),
        sellingPriceVal:
          item.fobPriceUsd != null && Number(item.fobPriceUsd) > 0
            ? String(item.fobPriceUsd)
            : fd.sellingPriceVal ?? "",
        sellingPriceUnit:
          fd.sellingPriceUnit || (item.fobPriceUsd ? "per Pc" : ""),
        ft20: item.container20ft ?? fd.ft20 ?? fd.container20ft ?? "",
        metalFinish: item.metalFinish ?? fd.metalFinish ?? "",
        woodFinish: item.woodFinish ?? fd.woodFinish ?? "",
        finishImage: item.finishImage ?? fd.finishImage ?? "",
        cbm:
          item.cbm != null && Number(item.cbm) > 0
            ? String(item.cbm)
            : fd.cbm ?? "",
        loadability40ftHc: item.loadability40hc ?? fd.loadability40ftHc ?? "",
        gp40ft:
          item.gp40ft != null && Number(item.gp40ft) > 0
            ? String(item.gp40ft)
            : fd.gp40ft ?? "",
        netWeight: item.netWeight ?? fd.netWeight ?? "",
        grossWeight: item.grossWeight ?? fd.grossWeight ?? "",

        theme: item.theme ?? fd.theme ?? "",
        season: item.season ?? fd.season ?? "",
        internalCostPriceCurrency: fd.internalCostPriceCurrency || "",
        internalCostPriceVal: item.productCost ?? fd.internalCostPriceVal ?? fd.costPriceVal ?? "",
        internalCostPriceUnit: fd.internalCostPriceUnit || "",
        searchKeywords: item.searchKeywords ?? fd.searchKeywords ?? "",
        vendorName: nextVendorName,
        priceFromVendorCurrency: fd.priceFromVendorCurrency || "",
        priceFromVendorVal: nextVendorPrice,
        priceFromVendorUnit: fd.priceFromVendorUnit || "",
        exclusiveFor: nextExclusive,

        samplingTime: item.samplingTime ?? fd.samplingTime ?? "",
        productionTime: item.productionTime ?? fd.productionTime ?? fd.leadTimeDays ?? "",
        moq: item.moq != null && Number(item.moq) > 0 ? String(item.moq) : fd.moq ?? "",
        remarks: item.remarks ?? fd.remarks ?? "",
        buyerSessionNotes: item.buyerSessionNotes ?? fd.buyerSessionNotes ?? "",
      });

      // Normalize images array
      if (Array.isArray(item.images) && item.images.length > 0) {
        const normalizedImgs: ProductImage[] = item.images
          .map((raw: any, idx: number) => {
            if (typeof raw === "string") {
              return {
                id: `img-${item.id}-${idx}`,
                label: idx === 0 ? "Main Photo" : idx === 1 ? "Secondary Photo" : `Angle ${idx + 1}`,
                url: raw,
                previewUrl: raw,
                isMain: idx === 0,
              };
            }
            const u = raw?.previewUrl || raw?.url || "";
            return {
              id: raw?.id || `img-${item.id}-${idx}`,
              label:
                raw?.label ||
                (idx === 0 ? "Main Photo" : idx === 1 ? "Secondary Photo" : `Angle ${idx + 1}`),
              url: u,
              previewUrl: u,
              isMain: raw?.isMain ?? idx === 0,
            };
          })
          .filter((im: ProductImage) => Boolean(im.previewUrl));
        if (normalizedImgs.length > 0) {
          if (!normalizedImgs.some((im) => im.isMain)) normalizedImgs[0].isMain = true;
          setImages(normalizedImgs);
          return;
        }
      }
      if (item.image) {
        setImages([
          {
            id: `img-main-${item.id}`,
            label: "Main Photo",
            url: item.image,
            previewUrl: item.image,
            isMain: true,
          },
        ]);
      }
    };

    const cached = readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS);
    setAllProducts(cached);
    if (editId) {
      const match = cached.find(
        (p) => String(p.id) === String(editId) || String(p.sku) === String(editId)
      );
      if (match) populateFromItem(match);
    }

    fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS).then((dbList) => {
      setAllProducts(dbList);
      if (editId) {
        const match = dbList.find(
          (p) => String(p.id) === String(editId) || String(p.sku) === String(editId)
        );
        if (match) populateFromItem(match);
      }
    });
  }, [editId]);

  const categoryOptions = useMemo(() => {
    const set = new Set(STANDARD_CATEGORIES);
    allProducts.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    if (formData.category && formData.category.trim()) set.add(formData.category.trim());
    return Array.from(set);
  }, [allProducts, formData.category]);

  const subCategoryOptions = useMemo(() => {
    const set = new Set(STANDARD_SUBCATEGORIES);
    allProducts.forEach((p) => {
      if (p.subCategory && p.subCategory.trim()) set.add(p.subCategory.trim());
    });
    return Array.from(set);
  }, [allProducts]);

  // Duplicate Product ID check
  const duplicateIdProduct = useMemo(() => {
    const trimmed = formData.productId.trim().toLowerCase();
    if (!trimmed) return null;
    return (
      allProducts.find((p) => {
        if (editingOriginal && String(p.id) === String(editingOriginal.id)) return false;
        if (editId && String(p.id) === String(editId)) return false;
        return String(p.sku || p.id).trim().toLowerCase() === trimmed;
      }) || null
    );
  }, [allProducts, formData.productId, editingOriginal, editId]);

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "sizeCm") {
        const dims = parseLwhFromSize(value);
        if (dims.l != null && dims.w != null && dims.h != null) {
          next.lengthCm = String(dims.l);
          next.widthCm = String(dims.w);
          next.heightCm = String(dims.h);
          if (dims.l > 0 && dims.w > 0 && dims.h > 0) {
            next.cbm = ((dims.l * dims.w * dims.h) / 1000000).toFixed(3);
          }
        }
      }
      return next;
    });
  };

  const scrollToSection = (step: SectionStep) => {
    setActiveSection(step);
    const target =
      step === 1
        ? sec1Ref.current
        : step === 2
        ? sec2Ref.current
        : step === 3
        ? sec3Ref.current
        : sec4Ref.current;
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsUploadingImages(true);
    const newImgs: ProductImage[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      let finalUrl = "";
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await axiosInstance.post("/upload", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        const rawUrl = res.data?.data?.fileUrl || "";
        if (rawUrl) finalUrl = getAssetUrl(rawUrl);
      } catch {
        // Fallback to Data URL
      }
      if (!finalUrl) {
        finalUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
          reader.onerror = () => resolve("");
          reader.readAsDataURL(file);
        });
      }
      if (finalUrl) {
        const indexAfter = images.length + newImgs.length;
        newImgs.push({
          id: `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          label: indexAfter === 0 ? "Main Photo" : indexAfter === 1 ? "Secondary Photo" : `Photo ${indexAfter + 1}`,
          url: finalUrl,
          previewUrl: finalUrl,
          isMain: images.length === 0 && newImgs.length === 0,
        });
      }
    }

    setImages((prev) => [...prev, ...newImgs]);
    setIsUploadingImages(false);
    e.target.value = "";
  };

  const handleSwatchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let finalUrl = "";
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await axiosInstance.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const rawUrl = res.data?.data?.fileUrl || "";
      if (rawUrl) finalUrl = getAssetUrl(rawUrl);
    } catch {
      // Fallback
    }
    if (!finalUrl) {
      finalUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      });
    }
    if (finalUrl) {
      setFormData((prev) => ({ ...prev, finishImage: finalUrl }));
    }
    e.target.value = "";
  };

  const [draggedImageId, setDraggedImageId] = useState<string | null>(null);
  const [dragOverImageId, setDragOverImageId] = useState<string | null>(null);

  const normalizeOrderedImages = (list: ProductImage[]): ProductImage[] =>
    list.map((im, idx) => ({
      ...im,
      isMain: idx === 0,
      label: idx === 0 ? "Main Photo" : idx === 1 ? "Secondary Photo" : `Photo ${idx + 1}`,
    }));

  const handleMoveImageToPosition = (imgId: string, targetIndex: number) => {
    setImages((prev) => {
      const ordered = [...prev].sort((a, b) => (a.isMain ? -1 : b.isMain ? 1 : 0));
      const fromIndex = ordered.findIndex((im) => im.id === imgId);
      if (fromIndex === -1) return prev;
      const clampedTarget = Math.max(0, Math.min(ordered.length - 1, targetIndex));
      if (fromIndex === clampedTarget) return normalizeOrderedImages(ordered);
      const [moved] = ordered.splice(fromIndex, 1);
      ordered.splice(clampedTarget, 0, moved);
      return normalizeOrderedImages(ordered);
    });
  };

  const handleSetMainPhoto = (imgId: string) => {
    handleMoveImageToPosition(imgId, 0);
  };

  const handleRemoveImage = (imgId: string) => {
    setImages((prev) => {
      const ordered = [...prev].sort((a, b) => (a.isMain ? -1 : b.isMain ? 1 : 0));
      const next = ordered.filter((im) => im.id !== imgId);
      return normalizeOrderedImages(next);
    });
  };

  const handleSaveProduct = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSaving) return;

    const finalSku =
      formData.productId.trim() ||
      editingOriginal?.sku ||
      `PROD-${Math.floor(10000 + Math.random() * 90000)}`;

    setIsSaving(true);
    try {
      const orderedImages = [...images].sort((a, b) => (a.isMain ? -1 : b.isMain ? 1 : 0));
      const mainImg =
        orderedImages[0]?.previewUrl ||
        editingOriginal?.image ||
        "";

      const dimsFromSize = parseLwhFromSize(formData.sizeCm);
      const parsedL = formData.lengthCm ? parseFloat(formData.lengthCm) : dimsFromSize.l;
      const parsedW = formData.widthCm ? parseFloat(formData.widthCm) : dimsFromSize.w;
      const parsedH = formData.heightCm ? parseFloat(formData.heightCm) : dimsFromSize.h;

      const computedSize =
        formData.sizeCm.trim() ||
        (parsedL && parsedW && parsedH ? `${parsedL}X${parsedW}X${parsedH}` : "");

      const computedCbm =
        formData.cbm.trim() !== "" && !isNaN(Number(formData.cbm))
          ? Number(parseFloat(formData.cbm).toFixed(3))
          : parsedL && parsedW && parsedH
          ? Number(((parsedL * parsedW * parsedH) / 1000000).toFixed(3))
          : Number(editingOriginal?.cbm || 0);

      const fullDetailsObj = {
        ...formData,
        productId: finalSku,
        sizeCm: computedSize,
        lengthCm: parsedL != null ? String(parsedL) : "",
        widthCm: parsedW != null ? String(parsedW) : "",
        heightCm: parsedH != null ? String(parsedH) : "",
        cbm: String(computedCbm),
        isOutsourcedVendor,
        isExclusiveBuyer,
        vendorName: isOutsourcedVendor ? formData.vendorName.trim() : "",
        priceFromVendorVal: isOutsourcedVendor ? formData.priceFromVendorVal.trim() : "",
        exclusiveFor: isExclusiveBuyer ? formData.exclusiveFor.trim() : "",
        variants,
      };

      const targetRecordId = editingOriginal?.id || editId || `PF-${Date.now()}`;

      const productPayload: CatalogProductItem = {
        id: String(targetRecordId),
        sku: finalSku,
        buyerCode: formData.buyerCode.trim(),
        name:
          formData.productName.trim() ||
          formData.subCategory.trim() ||
          editingOriginal?.name ||
          finalSku,
        description:
          formData.description.trim() ||
          formData.remarks.trim() ||
          editingOriginal?.description ||
          "",
        category: formData.category.trim() || editingOriginal?.category || "Furniture",
        subCategory: formData.subCategory.trim(),
        collectionName: formData.collectionName.trim(),
        color: formData.color.trim(),
        productionTechnique: formData.productionTechnique.trim(),
        material: formData.material.trim(),
        woodFinish: formData.woodFinish.trim(),
        metalFinish: formData.metalFinish.trim(),
        finishImage: formData.finishImage,
        sizeCm: computedSize,
        dimensions: computedSize,
        lengthCm: parsedL,
        widthCm: parsedW,
        heightCm: parsedH,
        fobPriceUsd:
          formData.sellingPriceVal.trim() !== "" && !isNaN(Number(formData.sellingPriceVal))
            ? Number(parseFloat(formData.sellingPriceVal).toFixed(2))
            : 0,
        moq:
          formData.moq.trim() !== "" && !isNaN(Number(formData.moq))
            ? Math.max(1, parseInt(formData.moq, 10))
            : editingOriginal?.moq || 1,
        cbm: computedCbm,
        gp40ft:
          formData.gp40ft.trim() !== "" && !isNaN(Number(formData.gp40ft))
            ? parseInt(formData.gp40ft, 10)
            : 0,
        loadability40hc: formData.loadability40ftHc.trim(),
        netWeight: formData.netWeight.trim(),
        grossWeight: formData.grossWeight.trim(),
        container20ft: formData.ft20.trim(),
        assembledKd: formData.assembledKd.trim(),
        theme: formData.theme.trim(),
        season: formData.season.trim(),
        productCost: formData.internalCostPriceVal.trim(),
        searchKeywords: formData.searchKeywords.trim(),
        vendorName: isOutsourcedVendor ? formData.vendorName.trim() : "",
        priceFromVendor: isOutsourcedVendor ? formData.priceFromVendorVal.trim() : "",
        exclusiveFor: isExclusiveBuyer ? formData.exclusiveFor.trim() : "",
        samplingTime: formData.samplingTime.trim(),
        productionTime: formData.productionTime.trim(),
        remarks: formData.remarks.trim(),
        buyerSessionNotes: formData.buyerSessionNotes.trim(),
        image: mainImg,
        images: orderedImages.map((im) => im.previewUrl),
        stockStatus: editingOriginal?.stockStatus || "In Stock",
        fullDetails: fullDetailsObj,
        createdAt: editingOriginal?.createdAt || new Date().toISOString(),
      };

      const existing = readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS);
      let updatedList: CatalogProductItem[];
      if (isEditMode) {
        const exists = existing.some(
          (p) =>
            String(p.id) === String(targetRecordId) ||
            (editingOriginal && String(p.id) === String(editingOriginal.id))
        );
        updatedList = exists
          ? existing.map((p) =>
              String(p.id) === String(targetRecordId) ||
              (editingOriginal && String(p.id) === String(editingOriginal.id))
                ? productPayload
                : p
            )
          : [productPayload, ...existing];
      } else {
        updatedList = [productPayload, ...existing];
      }

      await persistCatalogueProductsEverywhere(updatedList, [productPayload]);
      await documentApi.createProduct(productPayload.name, productPayload.sku).catch(() => null);

      setAllProducts(updatedList);
      setEditingOriginal(productPayload);
      showToast(isEditMode ? "Product updated successfully!" : "Product added successfully!");

      if (isEditMode) {
        if (window.history.state && window.history.state.idx > 0) {
          navigate(-1);
        } else {
          navigate("/admin/sourcewiz/manage-products");
        }
      } else {
        navigate("/admin/sourcewiz/products");
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Label attribute toggle inside Select label drawer
  const activeLabelAttrs =
    selectedLabelFormat === "details_qr"
      ? detailsQrAttrs
      : selectedLabelFormat === "image_details_qr"
      ? imageDetailsQrAttrs
      : [];

  const handleToggleLabelAttr = (attr: string) => {
    if (selectedLabelFormat !== "details_qr" && selectedLabelFormat !== "image_details_qr") return;
    const current = selectedLabelFormat === "details_qr" ? detailsQrAttrs : imageDetailsQrAttrs;
    const exists = current.includes(attr);
    if (!exists && current.length >= 9) {
      showToast("You can select upto 9 attributes only.");
      return;
    }
    const next = exists ? current.filter((a) => a !== attr) : [...current, attr];
    if (selectedLabelFormat === "details_qr") setDetailsQrAttrs(next);
    else setImageDetailsQrAttrs(next);
  };

  // Bulk upload standalone mode support (?mode=bulk)
  if (!isEditMode && uploadMode === "bulk") {
    return (
      <div
        data-no-enhance="true"
        style={{
          padding: "24px 36px 56px",
          maxWidth: 1240,
          margin: "0 auto",
          fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              type="button"
              onClick={() => navigate("/admin/sourcewiz/products")}
              style={backCircleBtnStyle}
            >
              ‹
            </button>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#111827" }}>
              Bulk Upload Products
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setUploadMode("single")}
            style={viewModeBtnStyle}
          >
            Switch to Single Upload
          </button>
        </div>
        <SourcewizBulkUploadPanel onProductsAdded={() => navigate("/admin/sourcewiz/products")} />
      </div>
    );
  }

  const orderedGallery = [...images].sort((a, b) => (a.isMain ? -1 : b.isMain ? 1 : 0));
  const previewFour = orderedGallery.slice(0, 4);
  const extraImagesCount = Math.max(0, orderedGallery.length - 4);
  const headerTitle = isEditMode
    ? formData.productId.trim() || editingOriginal?.sku || editingOriginal?.id || "Edit Product"
    : formData.productId.trim() || "Add New Product";

  return (
    <div
      data-no-enhance="true"
      onClick={() => setSubCatDropdownOpen(false)}
      style={{
        background: "#FFFFFF",
        minHeight: "calc(100vh - 64px)",
        padding: "22px 40px 92px",
        maxWidth: 1380,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        color: "#111827",
      }}
    >
      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            top: 20,
            right: 24,
            zIndex: 1200,
            background: "#EFF8F6",
            border: "1.5px solid #237868",
            color: "#1E5B4F",
            padding: "10px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(15, 23, 42, 0.12)",
          }}
        >
          ✓ {toastMsg}
        </div>
      )}

      {/* ── TOP HEADER ROW (< 12694  ...  View Mode) ── */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
          marginBottom: 18,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            type="button"
            onClick={() => navigate(-1)}
            title="Back"
            style={backCircleBtnStyle}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2.4">
              <polyline points="15 18 9 12 15 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <h1
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 700,
              color: "#111827",
              letterSpacing: "-0.01em",
            }}
          >
            {headerTitle}
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {isEditMode && (
            <>
              <button
                type="button"
                onClick={() => setIsLabelDrawerOpen(true)}
                style={{
                  ...viewModeBtnStyle,
                  borderColor: "#E5E7EB",
                  color: "#374151",
                }}
              >
                Select label
              </button>
              <button
                type="button"
                onClick={() => {
                  const viewKey = editingOriginal?.sku || editingOriginal?.id || editId;
                  if (viewKey) {
                    navigate(`/admin/sourcewiz/products/${encodeURIComponent(String(viewKey))}`);
                  } else {
                    navigate("/admin/sourcewiz/products");
                  }
                }}
                style={viewModeBtnStyle}
              >
                View Mode
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── OUTER HORIZONTAL TABS: Basic information | Variants | Packing & Loadability | Costing | Attachments ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 30,
          borderBottom: "1px solid #EAECEF",
          marginBottom: 26,
          overflowX: "auto",
        }}
      >
        {[
          { id: "basic" as OuterTab, label: "Basic information" },
          { id: "variants" as OuterTab, label: "Variants" },
          { id: "packing" as OuterTab, label: "Packing & Loadability" },
          { id: "costing" as OuterTab, label: "Costing" },
          { id: "attachments" as OuterTab, label: "Attachments" },
        ].map((tab) => {
          const active = outerTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOuterTab(tab.id)}
              style={{
                background: "none",
                border: "none",
                padding: "8px 0 12px",
                fontSize: 13.5,
                fontWeight: active ? 600 : 500,
                color: active ? "#1E7E6C" : "#1F2937",
                cursor: "pointer",
                position: "relative",
                whiteSpace: "nowrap",
              }}
            >
              {tab.label}
              {active && (
                <span
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: -1,
                    height: 2,
                    background: "#1E7E6C",
                    borderRadius: 2,
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* ========================================================================
          OUTER TAB 1: BASIC INFORMATION (EXACT SOURCEWIZ 2-COLUMN LAYOUT)
          ======================================================================== */}
      {outerTab === "basic" && (
        <form
          onSubmit={handleSaveProduct}
          style={{
            display: "grid",
            gridTemplateColumns: "385px minmax(0, 1fr)",
            gap: 46,
            alignItems: "start",
          }}
        >
          {/* ── LEFT COLUMN: DASHED PHOTO GALLERY & UPLOAD BOX ── */}
          <div
            style={{
              border: "1.5px dashed #E5E7EB",
              borderRadius: 6,
              padding: "28px 24px 22px",
              minHeight: 465,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              background: "#FFFFFF",
              position: "sticky",
              top: 16,
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={handleFileUpload}
              style={{ display: "none" }}
            />

            {previewFour.length === 0 ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  textAlign: "center",
                  padding: "48px 16px",
                  cursor: "pointer",
                }}
              >
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: "50%",
                    background: "#EFF8F6",
                    color: "#1E7E6C",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 14,
                  }}
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" />
                    <polyline points="17 8 12 3 7 8" strokeLinecap="round" strokeLinejoin="round" />
                    <line x1="12" y1="3" x2="12" y2="15" strokeLinecap="round" />
                  </svg>
                </div>
                <div style={{ fontSize: 14.5, fontWeight: 600, color: "#1F2937" }}>
                  Upload product images
                </div>
                <div style={{ fontSize: 12.5, color: "#6B7280", marginTop: 4 }}>
                  Click below to select main & angle photos (JPG, PNG, WEBP)
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  rowGap: 26,
                  columnGap: 20,
                  marginBottom: 28,
                }}
              >
                {previewFour.map((img, idx) => {
                  const isFourthWithOverflow = idx === 3 && extraImagesCount > 0;
                  const isDragTarget = dragOverImageId === img.id && draggedImageId !== img.id;
                  return (
                    <div
                      key={img.id}
                      draggable={!isFourthWithOverflow && orderedGallery.length > 1}
                      onDragStart={() => setDraggedImageId(img.id)}
                      onDragOver={(e) => {
                        if (!isFourthWithOverflow) {
                          e.preventDefault();
                          if (dragOverImageId !== img.id) setDragOverImageId(img.id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverImageId === img.id) setDragOverImageId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedImageId && draggedImageId !== img.id && !isFourthWithOverflow) {
                          handleMoveImageToPosition(draggedImageId, idx);
                        }
                        setDraggedImageId(null);
                        setDragOverImageId(null);
                      }}
                      onDragEnd={() => {
                        setDraggedImageId(null);
                        setDragOverImageId(null);
                      }}
                      onClick={() => {
                        if (isFourthWithOverflow) {
                          setShowAllPhotosModal(true);
                        }
                      }}
                      style={{
                        position: "relative",
                        height: 175,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "26px 6px 28px",
                        borderRadius: 8,
                        border: isDragTarget
                          ? "2px dashed #1E7E6C"
                          : idx === 0
                          ? "1.5px solid #BFE3DC"
                          : "1px solid #F1F5F9",
                        background: isDragTarget ? "#EFF8F6" : "#FFFFFF",
                        cursor: isFourthWithOverflow
                          ? "pointer"
                          : orderedGallery.length > 1
                          ? "grab"
                          : "default",
                        transition: "border-color 0.15s ease, background 0.15s ease",
                      }}
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.label}
                        style={{
                          maxWidth: "100%",
                          maxHeight: "100%",
                          objectFit: "contain",
                          pointerEvents: "none",
                        }}
                      />

                      {/* Position Selector & Quick Move / Remove Controls on Top */}
                      {!isFourthWithOverflow && (
                        <div
                          style={{
                            position: "absolute",
                            top: 4,
                            left: 4,
                            right: 4,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 4,
                          }}
                        >
                          {orderedGallery.length > 1 ? (
                            <div
                              style={{ display: "inline-flex", alignItems: "center", gap: 3 }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <select
                                aria-label={`Position for image ${idx + 1}`}
                                title="Set image position"
                                value={idx}
                                onChange={(e) =>
                                  handleMoveImageToPosition(img.id, Number(e.target.value))
                                }
                                style={{
                                  height: 22,
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  color: "#0F766E",
                                  background: "rgba(255,255,255,0.95)",
                                  border: "1px solid #CBD5E1",
                                  borderRadius: 4,
                                  padding: "0 4px",
                                  cursor: "pointer",
                                }}
                              >
                                {orderedGallery.map((_, posIdx) => (
                                  <option key={posIdx} value={posIdx}>
                                    #{posIdx + 1}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                title="Move earlier"
                                disabled={idx === 0}
                                onClick={() => handleMoveImageToPosition(img.id, idx - 1)}
                                style={{
                                  width: 20,
                                  height: 22,
                                  border: "1px solid #E5E7EB",
                                  background: "rgba(255,255,255,0.95)",
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: idx === 0 ? "#CBD5E1" : "#374151",
                                  cursor: idx === 0 ? "not-allowed" : "pointer",
                                  padding: 0,
                                }}
                              >
                                ←
                              </button>
                              <button
                                type="button"
                                title="Move later"
                                disabled={idx === orderedGallery.length - 1}
                                onClick={() => handleMoveImageToPosition(img.id, idx + 1)}
                                style={{
                                  width: 20,
                                  height: 22,
                                  border: "1px solid #E5E7EB",
                                  background: "rgba(255,255,255,0.95)",
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: idx === orderedGallery.length - 1 ? "#CBD5E1" : "#374151",
                                  cursor:
                                    idx === orderedGallery.length - 1 ? "not-allowed" : "pointer",
                                  padding: 0,
                                }}
                              >
                                →
                              </button>
                            </div>
                          ) : (
                            <span />
                          )}

                          <button
                            type="button"
                            title="Remove image"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveImage(img.id);
                            }}
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: "50%",
                              border: "1px solid #E5E7EB",
                              background: "rgba(255,255,255,0.95)",
                              color: "#6B7280",
                              fontSize: 12,
                              lineHeight: 1,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            ×
                          </button>
                        </div>
                      )}

                      {/* Position Pill Badge */}
                      {!isFourthWithOverflow && (
                        <span
                          style={{
                            position: "absolute",
                            bottom: 4,
                            left: "50%",
                            transform: "translateX(-50%)",
                            background: idx === 0 ? "#EFF8F6" : "#FFFFFF",
                            color: idx === 0 ? "#0F766E" : "#1F2937",
                            border: idx === 0 ? "1px solid #99F6E4" : "1px solid #E5E7EB",
                            fontSize: 10.5,
                            fontWeight: 600,
                            padding: "3px 10px",
                            borderRadius: 9999,
                            boxShadow: "0 2px 6px rgba(15, 23, 42, 0.08)",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {idx === 0
                            ? "Main Photo (#1)"
                            : idx === 1
                            ? "Secondary (#2)"
                            : `Position #${idx + 1}`}
                        </span>
                      )}

                      {/* "+ N More" Dark Pill Badge on 4th Slot */}
                      {isFourthWithOverflow && (
                        <span
                          style={{
                            position: "absolute",
                            bottom: 12,
                            left: "50%",
                            transform: "translateX(-50%)",
                            background: "rgba(17, 24, 39, 0.88)",
                            color: "#FFFFFF",
                            fontSize: 12.5,
                            fontWeight: 600,
                            padding: "6px 14px",
                            borderRadius: 8,
                            whiteSpace: "nowrap",
                          }}
                        >
                          + {extraImagesCount} More
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom-Left Upload more images Button */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <button
                type="button"
                disabled={isUploadingImages}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  height: 38,
                  padding: "0 16px",
                  borderRadius: 6,
                  border: "1px solid #D1D5DB",
                  background: "#FFFFFF",
                  color: "#1F2937",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: isUploadingImages ? "wait" : "pointer",
                }}
              >
                {isUploadingImages
                  ? "Uploading..."
                  : orderedGallery.length > 0
                  ? "Upload more images"
                  : "Upload images"}
              </button>

              {orderedGallery.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowAllPhotosModal(true)}
                  style={{
                    border: "none",
                    background: "none",
                    color: "#1E7E6C",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Reorder / Manage ({orderedGallery.length})
                </button>
              )}
            </div>
          </div>

          {/* ── RIGHT COLUMN: 4 SECTION TABS + CONTINUOUS SOURCEWIZ FORM ── */}
          <div>
            {/* Sticky Section Stepper Bar: 1. Basic Details | 2. Product Info | 3. Internal Details | 4. Production Details */}
            <div
              style={{
                position: "sticky",
                top: 0,
                zIndex: 20,
                background: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                gap: 28,
                borderBottom: "1px solid #F3F4F6",
                marginBottom: 22,
                paddingTop: 4,
                overflowX: "auto",
              }}
            >
              {[
                { step: 1 as SectionStep, label: "1. Basic Details" },
                { step: 2 as SectionStep, label: "2. Product Info" },
                { step: 3 as SectionStep, label: "3. Internal Details" },
                { step: 4 as SectionStep, label: "4. Production Details" },
              ].map((s) => {
                const active = activeSection === s.step;
                return (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => scrollToSection(s.step)}
                    style={{
                      background: "none",
                      border: "none",
                      padding: "6px 0 11px",
                      fontSize: 14,
                      fontWeight: 600,
                      color: active ? "#1E7E6C" : "#111827",
                      cursor: "pointer",
                      position: "relative",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {s.label}
                    {active && (
                      <span
                        style={{
                          position: "absolute",
                          left: 0,
                          right: 0,
                          bottom: -1,
                          height: 2.5,
                          background: "#1E7E6C",
                          borderRadius: 2,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* ==============================================================
                SECTION 1: 1. Basic Details
                ============================================================== */}
            <div
              ref={sec1Ref}
              onFocus={() => setActiveSection(1)}
              style={{ scrollMarginTop: 64, paddingBottom: 32 }}
            >
              {/* Category */}
              <div style={fieldBlockStyle}>
                <label style={labelStyle}>Category</label>
                <div style={{ position: "relative" }}>
                  <select
                    value={formData.category}
                    onChange={(e) => handleInputChange("category", e.target.value)}
                    style={selectInputStyle}
                  >
                    <option value="">Select Category</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <span style={selectChevronStyle}>⌄</span>
                </div>
              </div>

              {/* Sub Category (Chip Selector Input matching Screenshot: "High Cabinet ×") */}
              <div
                style={{ ...fieldBlockStyle, position: "relative" }}
                onClick={(e) => e.stopPropagation()}
              >
                <label style={labelStyle}>Sub Category</label>
                <div
                  onClick={() => setSubCatDropdownOpen(true)}
                  style={{
                    minHeight: 44,
                    padding: "6px 12px",
                    borderRadius: 4,
                    border: "1px solid #E5E7EB",
                    background: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                    cursor: "text",
                  }}
                >
                  {formData.subCategory && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "5px 10px",
                        borderRadius: 4,
                        background: "#F3F4F6",
                        color: "#1F2937",
                        fontSize: 13.5,
                        fontWeight: 500,
                      }}
                    >
                      <span>{formData.subCategory}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleInputChange("subCategory", "");
                        }}
                        style={{
                          border: "none",
                          background: "none",
                          padding: 0,
                          color: "#9CA3AF",
                          fontSize: 14,
                          lineHeight: 1,
                          cursor: "pointer",
                        }}
                      >
                        ×
                      </button>
                    </span>
                  )}

                  <input
                    type="text"
                    value={subCatInputText}
                    placeholder={formData.subCategory ? "" : "Select or enter Sub Category"}
                    onFocus={() => setSubCatDropdownOpen(true)}
                    onChange={(e) => {
                      setSubCatInputText(e.target.value);
                      setSubCatDropdownOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && subCatInputText.trim()) {
                        e.preventDefault();
                        handleInputChange("subCategory", subCatInputText.trim());
                        setSubCatInputText("");
                        setSubCatDropdownOpen(false);
                      }
                    }}
                    style={{
                      flex: 1,
                      minWidth: 110,
                      border: "none",
                      outline: "none",
                      fontSize: 14,
                      color: "#111827",
                      background: "transparent",
                    }}
                  />
                </div>

                {subCatDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 4px)",
                      left: 0,
                      right: 0,
                      maxHeight: 210,
                      overflowY: "auto",
                      background: "#FFFFFF",
                      border: "1px solid #E5E7EB",
                      borderRadius: 6,
                      boxShadow: "0 10px 24px rgba(15, 23, 42, 0.1)",
                      zIndex: 40,
                      padding: "4px 0",
                    }}
                  >
                    {subCategoryOptions
                      .filter((sc) =>
                        !subCatInputText.trim()
                          ? true
                          : sc.toLowerCase().includes(subCatInputText.trim().toLowerCase())
                      )
                      .map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => {
                            handleInputChange("subCategory", sc);
                            setSubCatInputText("");
                            setSubCatDropdownOpen(false);
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 14px",
                            border: "none",
                            background: formData.subCategory === sc ? "#EFF8F6" : "transparent",
                            color: formData.subCategory === sc ? "#1E7E6C" : "#374151",
                            fontSize: 13.5,
                            textAlign: "left",
                            cursor: "pointer",
                          }}
                        >
                          {sc}
                        </button>
                      ))}
                    {subCatInputText.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          handleInputChange("subCategory", subCatInputText.trim());
                          setSubCatInputText("");
                          setSubCatDropdownOpen(false);
                        }}
                        style={{
                          width: "100%",
                          padding: "9px 14px",
                          border: "none",
                          background: "#EFF8F6",
                          color: "#1E7E6C",
                          fontSize: 13.5,
                          fontWeight: 600,
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        + Use "{subCatInputText.trim()}"
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Product ID + Live Duplicate Check Banner */}
              <div style={fieldBlockStyle}>
                <label style={labelStyle}>Product ID</label>
                <input
                  type="text"
                  value={formData.productId}
                  placeholder="Enter Product ID"
                  onChange={(e) => handleInputChange("productId", e.target.value)}
                  style={textInputStyle}
                />

                {formData.productId.trim() !== "" && (
                  <div
                    style={{
                      marginTop: 6,
                      padding: "11px 14px",
                      borderRadius: 4,
                      background: duplicateIdProduct ? "#FEF3C7" : "#F1F5FB",
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    {duplicateIdProduct ? (
                      <>
                        <span
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: "50%",
                            background: "#D97706",
                            color: "#FFFFFF",
                            fontSize: 11,
                            fontWeight: 800,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          !
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "#92400E" }}>
                          Another product already exists with ID "{formData.productId.trim()}"
                        </span>
                      </>
                    ) : (
                      <>
                        <span
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: "50%",
                            background: "#4A89DC",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="3"
                          >
                            <polyline
                              points="20 6 9 17 4 12"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>
                          No other products found with same ID
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Dashed Variants Callout Box (Exact Match to Screenshot) */}
              <div
                onClick={() => setOuterTab("variants")}
                style={{
                  marginTop: 22,
                  padding: "16px 20px",
                  borderRadius: 4,
                  border: "2px dashed #7EAFA6",
                  background: "#EFF7F5",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontSize: 14.5, fontWeight: 700, color: "#111827" }}>
                  Looking to add variants?
                </div>
                <div style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>
                  We have moved variants to a new tab. Finish editing the product to add variants!
                </div>
              </div>
            </div>

            {/* ==============================================================
                SECTION 2: 2. Product Info
                ============================================================== */}
            <div
              ref={sec2Ref}
              onFocus={() => setActiveSection(2)}
              style={{
                scrollMarginTop: 64,
                paddingTop: 24,
                paddingBottom: 32,
                borderTop: "1px solid #F3F4F6",
              }}
            >
              <div style={sectionTitleStyle}>2. Product Info</div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Collection Name <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.collectionName}
                  onChange={(e) => handleInputChange("collectionName", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Material <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.material}
                  onChange={(e) => handleInputChange("material", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Size (CM) <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 100X40X125"
                  value={formData.sizeCm}
                  onChange={(e) => handleInputChange("sizeCm", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Product Name <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.productName}
                  onChange={(e) => handleInputChange("productName", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Assembled/KD <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  list="sw-assembled-kd-options"
                  value={formData.assembledKd}
                  onChange={(e) => handleInputChange("assembledKd", e.target.value)}
                  style={textInputStyle}
                />
                <datalist id="sw-assembled-kd-options">
                  <option value="KD" />
                  <option value="Assembled" />
                  <option value="FIXED" />
                  <option value="Semi-KD" />
                </datalist>
              </div>

              {/* Selling Price(Optional) -> Select Currency | Price | Select Unit */}
              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Selling Price <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "155px 1fr 155px", gap: 10 }}>
                  <div style={{ position: "relative" }}>
                    <select
                      value={formData.sellingPriceCurrency}
                      onChange={(e) => handleInputChange("sellingPriceCurrency", e.target.value)}
                      style={selectInputStyle}
                    >
                      <option value="">Select Currency</option>
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <span style={selectChevronStyle}>⌄</span>
                  </div>

                  <input
                    type="text"
                    placeholder="Enter Selling Price"
                    value={formData.sellingPriceVal}
                    onChange={(e) => handleInputChange("sellingPriceVal", e.target.value)}
                    style={textInputStyle}
                  />

                  <div style={{ position: "relative" }}>
                    <select
                      value={formData.sellingPriceUnit}
                      onChange={(e) => handleInputChange("sellingPriceUnit", e.target.value)}
                      style={selectInputStyle}
                    >
                      <option value="">Select Unit</option>
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <span style={selectChevronStyle}>⌄</span>
                  </div>
                </div>
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  20'ft <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.ft20}
                  onChange={(e) => handleInputChange("ft20", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Metal Finish <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.metalFinish}
                  onChange={(e) => handleInputChange("metalFinish", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label style={labelStyle}>
                    Wood Finish <span style={optionalSpanStyle}>(Optional)</span>
                  </label>
                  <label
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: "#1E7E6C",
                      cursor: "pointer",
                      marginBottom: 7,
                    }}
                  >
                    {formData.finishImage ? "✓ Swatch Attached (Replace)" : "+ Attach Swatch Image"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleSwatchUpload}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <input
                    type="text"
                    value={formData.woodFinish}
                    onChange={(e) => handleInputChange("woodFinish", e.target.value)}
                    style={{ ...textInputStyle, flex: 1 }}
                  />
                  {formData.finishImage && (
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <img
                        src={formData.finishImage}
                        alt="Swatch"
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 4,
                          objectFit: "cover",
                          border: "1px solid #E5E7EB",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleInputChange("finishImage", "")}
                        style={{
                          border: "none",
                          background: "none",
                          color: "#DC2626",
                          fontSize: 13,
                          cursor: "pointer",
                        }}
                      >
                        ×
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  CBM <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.cbm}
                  onChange={(e) => handleInputChange("cbm", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Loadability (40'ft HC) <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.loadability40ftHc}
                  onChange={(e) => handleInputChange("loadability40ftHc", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  40'ft GP <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.gp40ft}
                  onChange={(e) => handleInputChange("gp40ft", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Net Weight (KG) <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter Net Weight"
                  value={formData.netWeight}
                  onChange={(e) => handleInputChange("netWeight", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Gross Weight (KG) <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter Gross Weight"
                  value={formData.grossWeight}
                  onChange={(e) => handleInputChange("grossWeight", e.target.value)}
                  style={textInputStyle}
                />
              </div>
            </div>

            {/* ==============================================================
                SECTION 3: 3. Internal Details
                ============================================================== */}
            <div
              ref={sec3Ref}
              onFocus={() => setActiveSection(3)}
              style={{
                scrollMarginTop: 64,
                paddingTop: 24,
                paddingBottom: 32,
                borderTop: "1px solid #F3F4F6",
              }}
            >
              <div style={sectionTitleStyle}>3. Internal Details</div>

              {/* Confidential Info Notice */}
              <div
                style={{
                  padding: "12px 16px",
                  borderRadius: 4,
                  background: "#F1F5FB",
                  color: "#374151",
                  fontSize: 13,
                  fontWeight: 500,
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginBottom: 20,
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4A89DC" strokeWidth="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span>
                  All the internal details are confidential. The platform does not allow any user to share this with buyers.
                </span>
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Theme <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter Theme"
                  value={formData.theme}
                  onChange={(e) => handleInputChange("theme", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Season <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter Season"
                  value={formData.season}
                  onChange={(e) => handleInputChange("season", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              {/* Product Cost(Optional) -> Select Currency | Cost | Select Unit */}
              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Product Cost <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "155px 1fr 155px", gap: 10 }}>
                  <div style={{ position: "relative" }}>
                    <select
                      value={formData.internalCostPriceCurrency}
                      onChange={(e) => handleInputChange("internalCostPriceCurrency", e.target.value)}
                      style={selectInputStyle}
                    >
                      <option value="">Select Currency</option>
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <span style={selectChevronStyle}>⌄</span>
                  </div>

                  <input
                    type="text"
                    placeholder="Enter Product Cost"
                    value={formData.internalCostPriceVal}
                    onChange={(e) => handleInputChange("internalCostPriceVal", e.target.value)}
                    style={textInputStyle}
                  />

                  <div style={{ position: "relative" }}>
                    <select
                      value={formData.internalCostPriceUnit}
                      onChange={(e) => handleInputChange("internalCostPriceUnit", e.target.value)}
                      style={selectInputStyle}
                    >
                      <option value="">Select Unit</option>
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <span style={selectChevronStyle}>⌄</span>
                  </div>
                </div>
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Search keywords <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter Search keywords"
                  value={formData.searchKeywords}
                  onChange={(e) => handleInputChange("searchKeywords", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              {/* Toggle 1: Is this product sourced from a vendor? */}
              <div
                style={{
                  padding: "16px 18px",
                  borderRadius: 6,
                  border: "1px solid #EAECEF",
                  background: "#FAFAFA",
                  marginBottom: 16,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>
                      Is this product sourced from a vendor?
                    </div>
                    <div style={{ fontSize: 12.5, color: "#6B7280", marginTop: 3 }}>
                      Click on the toggle if the product is outsourced
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isOutsourcedVendor}
                    onClick={() => setIsOutsourcedVendor((v) => !v)}
                    style={switchTrackStyle(isOutsourcedVendor)}
                  >
                    <span style={switchThumbStyle(isOutsourcedVendor)} />
                  </button>
                </div>

                {isOutsourcedVendor && (
                  <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid #E5E7EB" }}>
                    <div style={fieldBlockStyle}>
                      <label style={labelStyle}>
                        Vendor Name <span style={optionalSpanStyle}>(Optional)</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Enter Vendor Name"
                        value={formData.vendorName}
                        onChange={(e) => handleInputChange("vendorName", e.target.value)}
                        style={textInputStyle}
                      />
                    </div>

                    <div style={{ marginBottom: 0 }}>
                      <label style={labelStyle}>
                        Price from Vendor <span style={optionalSpanStyle}>(Optional)</span>
                      </label>
                      <div style={{ display: "grid", gridTemplateColumns: "155px 1fr 155px", gap: 10 }}>
                        <div style={{ position: "relative" }}>
                          <select
                            value={formData.priceFromVendorCurrency}
                            onChange={(e) => handleInputChange("priceFromVendorCurrency", e.target.value)}
                            style={selectInputStyle}
                          >
                            <option value="">Select Currency</option>
                            {CURRENCIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          <span style={selectChevronStyle}>⌄</span>
                        </div>

                        <input
                          type="text"
                          placeholder="Enter Price from Vendor"
                          value={formData.priceFromVendorVal}
                          onChange={(e) => handleInputChange("priceFromVendorVal", e.target.value)}
                          style={textInputStyle}
                        />

                        <div style={{ position: "relative" }}>
                          <select
                            value={formData.priceFromVendorUnit}
                            onChange={(e) => handleInputChange("priceFromVendorUnit", e.target.value)}
                            style={selectInputStyle}
                          >
                            <option value="">Select Unit</option>
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                          <span style={selectChevronStyle}>⌄</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Toggle 2: Is this product exclusively made for a buyer? */}
              <div
                style={{
                  padding: "16px 18px",
                  borderRadius: 6,
                  border: "1px solid #EAECEF",
                  background: "#FAFAFA",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>
                      Is this product exclusively made for a buyer?
                    </div>
                    <div style={{ fontSize: 12.5, color: "#6B7280", marginTop: 3 }}>
                      Click on the toggle to enter buyer details
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isExclusiveBuyer}
                    onClick={() => setIsExclusiveBuyer((v) => !v)}
                    style={switchTrackStyle(isExclusiveBuyer)}
                  >
                    <span style={switchThumbStyle(isExclusiveBuyer)} />
                  </button>
                </div>

                {isExclusiveBuyer && (
                  <div
                    style={{
                      marginTop: 16,
                      paddingTop: 16,
                      borderTop: "1px solid #E5E7EB",
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 14,
                    }}
                  >
                    <div>
                      <label style={labelStyle}>Exclusive Buyer Name</label>
                      <input
                        type="text"
                        placeholder="Enter Buyer Name"
                        value={formData.exclusiveFor}
                        onChange={(e) => handleInputChange("exclusiveFor", e.target.value)}
                        style={textInputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>
                        Buyer Code <span style={optionalSpanStyle}>(Optional)</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Enter Buyer Code"
                        value={formData.buyerCode}
                        onChange={(e) => handleInputChange("buyerCode", e.target.value)}
                        style={textInputStyle}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ==============================================================
                SECTION 4: 4. Production Details
                ============================================================== */}
            <div
              ref={sec4Ref}
              onFocus={() => setActiveSection(4)}
              style={{
                scrollMarginTop: 64,
                paddingTop: 24,
                paddingBottom: 24,
                borderTop: "1px solid #F3F4F6",
              }}
            >
              <div style={sectionTitleStyle}>4. Production Details</div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Sampling Time <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.samplingTime}
                  onChange={(e) => handleInputChange("samplingTime", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Production Time <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.productionTime}
                  onChange={(e) => handleInputChange("productionTime", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  MOQ <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.moq}
                  onChange={(e) => handleInputChange("moq", e.target.value)}
                  style={textInputStyle}
                />
              </div>

              <div style={fieldBlockStyle}>
                <label style={labelStyle}>
                  Remarks <span style={optionalSpanStyle}>(Optional)</span>
                </label>
                <textarea
                  rows={3}
                  value={formData.remarks}
                  onChange={(e) => handleInputChange("remarks", e.target.value)}
                  style={{
                    ...textInputStyle,
                    height: "auto",
                    minHeight: 86,
                    padding: "10px 14px",
                    resize: "vertical",
                    fontFamily: "inherit",
                  }}
                />
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ========================================================================
          OUTER TAB 2: VARIANTS
          ======================================================================== */}
      {outerTab === "variants" && (
        <div style={{ maxWidth: 860 }}>
          <h3 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 700, color: "#111827" }}>
            Product Variants
          </h3>
          <p style={{ margin: "0 0 20px", fontSize: 13.5, color: "#6B7280" }}>
            Add color, finish, or size variants linked to Product ID{" "}
            <strong>{formData.productId || "New Product"}</strong>.
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 160px auto",
              gap: 10,
              marginBottom: 20,
              alignItems: "end",
            }}
          >
            <div>
              <label style={labelStyle}>Color / Finish</label>
              <input
                type="text"
                placeholder="e.g. Natural Oak"
                value={newVariantColor}
                onChange={(e) => setNewVariantColor(e.target.value)}
                style={textInputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Size (CM)</label>
              <input
                type="text"
                placeholder={formData.sizeCm || "e.g. 100X40X125"}
                value={newVariantSize}
                onChange={(e) => setNewVariantSize(e.target.value)}
                style={textInputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Selling Price ($)</label>
              <input
                type="text"
                placeholder={formData.sellingPriceVal || "0.00"}
                value={newVariantPrice}
                onChange={(e) => setNewVariantPrice(e.target.value)}
                style={textInputStyle}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!newVariantColor.trim() && !newVariantSize.trim()) return;
                const baseSku = formData.productId.trim() || "PROD";
                setVariants((prev) => [
                  ...prev,
                  {
                    id: `var_${Date.now()}`,
                    sku: `${baseSku}-V${prev.length + 1}`,
                    color: newVariantColor.trim() || "Standard",
                    sizeCm: newVariantSize.trim() || formData.sizeCm,
                    price: newVariantPrice.trim() || formData.sellingPriceVal,
                  },
                ]);
                setNewVariantColor("");
                setNewVariantSize("");
                setNewVariantPrice("");
              }}
              style={{
                height: 44,
                padding: "0 20px",
                borderRadius: 5,
                border: "none",
                background: "#237868",
                color: "#FFFFFF",
                fontWeight: 600,
                fontSize: 13.5,
                cursor: "pointer",
              }}
            >
              + Add Variant
            </button>
          </div>

          {variants.length === 0 ? (
            <div
              style={{
                padding: "42px 24px",
                border: "1px dashed #D1D5DB",
                borderRadius: 8,
                textAlign: "center",
                color: "#6B7280",
                fontSize: 13.5,
              }}
            >
              No variants added yet. Add a variant above and click Save Changes.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {variants.map((v) => (
                <div
                  key={v.id}
                  style={{
                    padding: "12px 16px",
                    borderRadius: 6,
                    border: "1px solid #E5E7EB",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <strong style={{ fontSize: 14, color: "#111827" }}>{v.sku}</strong>
                    <span style={{ fontSize: 13, color: "#6B7280", marginLeft: 14 }}>
                      Color: {v.color} {v.sizeCm ? `• Size: ${v.sizeCm}` : ""}{" "}
                      {v.price ? `• $${v.price}` : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVariants((prev) => prev.filter((item) => item.id !== v.id))}
                    style={{
                      border: "none",
                      background: "none",
                      color: "#DC2626",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          OUTER TAB 3: PACKING & LOADABILITY
          ======================================================================== */}
      {outerTab === "packing" && (
        <div style={{ maxWidth: 680 }}>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Size (CM)</label>
            <input
              type="text"
              value={formData.sizeCm}
              onChange={(e) => handleInputChange("sizeCm", e.target.value)}
              style={textInputStyle}
            />
          </div>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>CBM</label>
            <input
              type="text"
              value={formData.cbm}
              onChange={(e) => handleInputChange("cbm", e.target.value)}
              style={textInputStyle}
            />
          </div>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>20'ft</label>
            <input
              type="text"
              value={formData.ft20}
              onChange={(e) => handleInputChange("ft20", e.target.value)}
              style={textInputStyle}
            />
          </div>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>40'ft GP</label>
            <input
              type="text"
              value={formData.gp40ft}
              onChange={(e) => handleInputChange("gp40ft", e.target.value)}
              style={textInputStyle}
            />
          </div>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Loadability (40'ft HC)</label>
            <input
              type="text"
              value={formData.loadability40ftHc}
              onChange={(e) => handleInputChange("loadability40ftHc", e.target.value)}
              style={textInputStyle}
            />
          </div>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Net Weight (KG)</label>
            <input
              type="text"
              value={formData.netWeight}
              onChange={(e) => handleInputChange("netWeight", e.target.value)}
              style={textInputStyle}
            />
          </div>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Gross Weight (KG)</label>
            <input
              type="text"
              value={formData.grossWeight}
              onChange={(e) => handleInputChange("grossWeight", e.target.value)}
              style={textInputStyle}
            />
          </div>
        </div>
      )}

      {/* ========================================================================
          OUTER TAB 4: COSTING
          ======================================================================== */}
      {outerTab === "costing" && (
        <div style={{ maxWidth: 680 }}>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Selling Price</label>
            <div style={{ display: "grid", gridTemplateColumns: "155px 1fr 155px", gap: 10 }}>
              <select
                value={formData.sellingPriceCurrency}
                onChange={(e) => handleInputChange("sellingPriceCurrency", e.target.value)}
                style={selectInputStyle}
              >
                <option value="">Select Currency</option>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={formData.sellingPriceVal}
                onChange={(e) => handleInputChange("sellingPriceVal", e.target.value)}
                style={textInputStyle}
              />
              <select
                value={formData.sellingPriceUnit}
                onChange={(e) => handleInputChange("sellingPriceUnit", e.target.value)}
                style={selectInputStyle}
              >
                <option value="">Select Unit</option>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Product Cost (Internal)</label>
            <div style={{ display: "grid", gridTemplateColumns: "155px 1fr 155px", gap: 10 }}>
              <select
                value={formData.internalCostPriceCurrency}
                onChange={(e) => handleInputChange("internalCostPriceCurrency", e.target.value)}
                style={selectInputStyle}
              >
                <option value="">Select Currency</option>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={formData.internalCostPriceVal}
                onChange={(e) => handleInputChange("internalCostPriceVal", e.target.value)}
                style={textInputStyle}
              />
              <select
                value={formData.internalCostPriceUnit}
                onChange={(e) => handleInputChange("internalCostPriceUnit", e.target.value)}
                style={selectInputStyle}
              >
                <option value="">Select Unit</option>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          OUTER TAB 5: ATTACHMENTS
          ======================================================================== */}
      {outerTab === "attachments" && (
        <div style={{ maxWidth: 680 }}>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Buyer Code (Optional — used in Factory List Items)</label>
            <input
              type="text"
              value={formData.buyerCode}
              onChange={(e) => handleInputChange("buyerCode", e.target.value)}
              style={textInputStyle}
            />
          </div>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Product Description (Optional)</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => handleInputChange("description", e.target.value)}
              style={{
                ...textInputStyle,
                height: "auto",
                minHeight: 84,
                padding: "10px 14px",
                fontFamily: "inherit",
              }}
            />
          </div>
          <div style={fieldBlockStyle}>
            <label style={labelStyle}>Buyer session notes (Optional)</label>
            <textarea
              rows={3}
              value={formData.buyerSessionNotes}
              onChange={(e) => handleInputChange("buyerSessionNotes", e.target.value)}
              style={{
                ...textInputStyle,
                height: "auto",
                minHeight: 84,
                padding: "10px 14px",
                fontFamily: "inherit",
              }}
            />
          </div>
        </div>
      )}

      {/* ── STICKY BOTTOM SAVE BAR ── */}
      <div
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          background: "#FFFFFF",
          borderTop: "1px solid #E5E7EB",
          padding: "12px 40px",
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 12,
          zIndex: 50,
          boxShadow: "0 -4px 16px rgba(15, 23, 42, 0.04)",
        }}
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          style={{
            height: 40,
            padding: "0 22px",
            borderRadius: 6,
            border: "1px solid #D1D5DB",
            background: "#FFFFFF",
            color: "#374151",
            fontSize: 13.5,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Cancel
        </button>

        <button
          type="button"
          disabled={isSaving}
          onClick={() => handleSaveProduct()}
          style={{
            height: 40,
            padding: "0 28px",
            borderRadius: 6,
            border: "none",
            background: "#237868",
            color: "#FFFFFF",
            fontSize: 13.5,
            fontWeight: 600,
            cursor: isSaving ? "wait" : "pointer",
          }}
        >
          {isSaving ? "Saving..." : isEditMode ? "Save Changes" : "Save Product"}
        </button>
      </div>

      {/* ── ALL PHOTOS MANAGER MODAL (OPENED VIA "+ N More") ── */}
      {showAllPhotosModal && (
        <div
          onClick={() => setShowAllPhotosModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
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
              maxWidth: 780,
              maxHeight: "86vh",
              overflowY: "auto",
              background: "#FFFFFF",
              borderRadius: 8,
              padding: "22px 26px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 18,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                All Product Photos ({orderedGallery.length}) — Drag or Choose Position
              </h3>
              <button
                type="button"
                onClick={() => setShowAllPhotosModal(false)}
                style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer" }}
              >
                ×
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(185px, 1fr))",
                gap: 16,
              }}
            >
              {orderedGallery.map((im, idx) => {
                const isDragTarget = dragOverImageId === im.id && draggedImageId !== im.id;
                return (
                  <div
                    key={im.id}
                    draggable={orderedGallery.length > 1}
                    onDragStart={() => setDraggedImageId(im.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverImageId !== im.id) setDragOverImageId(im.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverImageId === im.id) setDragOverImageId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedImageId && draggedImageId !== im.id) {
                        handleMoveImageToPosition(draggedImageId, idx);
                      }
                      setDraggedImageId(null);
                      setDragOverImageId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedImageId(null);
                      setDragOverImageId(null);
                    }}
                    style={{
                      border: isDragTarget
                        ? "2px dashed #1E7E6C"
                        : idx === 0
                        ? "1.5px solid #1E7E6C"
                        : "1px solid #E5E7EB",
                      background: isDragTarget ? "#EFF8F6" : "#FFFFFF",
                      borderRadius: 8,
                      padding: 10,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      cursor: orderedGallery.length > 1 ? "grab" : "default",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: idx === 0 ? "#0F766E" : "#475569",
                          background: idx === 0 ? "#EFF8F6" : "#F1F5F9",
                          padding: "2px 7px",
                          borderRadius: 999,
                        }}
                      >
                        {idx === 0 ? "#1 Main" : `#${idx + 1}`}
                      </span>
                      {orderedGallery.length > 1 && (
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <button
                            type="button"
                            title="Move left"
                            disabled={idx === 0}
                            onClick={() => handleMoveImageToPosition(im.id, idx - 1)}
                            style={{
                              width: 22,
                              height: 22,
                              border: "1px solid #D1D5DB",
                              background: "#FFFFFF",
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 700,
                              color: idx === 0 ? "#CBD5E1" : "#374151",
                              cursor: idx === 0 ? "not-allowed" : "pointer",
                              padding: 0,
                            }}
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            title="Move right"
                            disabled={idx === orderedGallery.length - 1}
                            onClick={() => handleMoveImageToPosition(im.id, idx + 1)}
                            style={{
                              width: 22,
                              height: 22,
                              border: "1px solid #D1D5DB",
                              background: "#FFFFFF",
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 700,
                              color: idx === orderedGallery.length - 1 ? "#CBD5E1" : "#374151",
                              cursor:
                                idx === orderedGallery.length - 1 ? "not-allowed" : "pointer",
                              padding: 0,
                            }}
                          >
                            →
                          </button>
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        height: 120,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <img
                        src={im.previewUrl}
                        alt={im.label}
                        style={{
                          maxWidth: "100%",
                          maxHeight: "100%",
                          objectFit: "contain",
                          pointerEvents: "none",
                        }}
                      />
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                    >
                      <select
                        aria-label={`Set position for photo ${idx + 1}`}
                        value={idx}
                        onChange={(e) => handleMoveImageToPosition(im.id, Number(e.target.value))}
                        style={{
                          height: 26,
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: "#0F766E",
                          border: "1px solid #D1D5DB",
                          borderRadius: 5,
                          background: "#FFFFFF",
                          padding: "0 6px",
                          cursor: "pointer",
                        }}
                      >
                        {orderedGallery.map((_, posIdx) => (
                          <option key={posIdx} value={posIdx}>
                            {posIdx === 0 ? "Pos 1 (Main)" : `Pos ${posIdx + 1}`}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRemoveImage(im.id)}
                        style={{
                          border: "none",
                          background: "none",
                          color: "#DC2626",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── SELECT LABEL RIGHT SLIDE-OVER DRAWER ("Customize attributes you want to show on Label") ── */}
      {isLabelDrawerOpen && (
        <div
          onClick={() => setIsLabelDrawerOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17, 24, 39, 0.36)",
            zIndex: 1150,
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width:
                selectedLabelFormat === "details_qr" || selectedLabelFormat === "image_details_qr"
                  ? 880
                  : 440,
              maxWidth: "96vw",
              height: "100vh",
              background: "#FFFFFF",
              boxShadow: "-10px 0 32px rgba(15, 23, 42, 0.14)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "24px",
                display: "flex",
                gap: 24,
                alignItems: "flex-start",
              }}
            >
              <div
                style={{
                  width:
                    selectedLabelFormat === "details_qr" || selectedLabelFormat === "image_details_qr"
                      ? 390
                      : "100%",
                  flexShrink: 0,
                }}
              >
                <div style={{ fontSize: 18, fontWeight: 600, color: "#1F2937" }}>Select label</div>
                <div style={{ fontSize: 13.5, color: "#4B5563", marginTop: 6 }}>
                  Customize attributes you want to show on Label
                </div>
                <div style={{ fontSize: 12, color: "#4B5563", marginTop: 20, marginBottom: 10 }}>
                  3 formats available
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {[
                    {
                      id: "only_qr" as LabelFormatType,
                      title: "Only QR Code & ID",
                      bullets: ["Size - 0.98 X 1.18 inch", "no attributes can be added"],
                    },
                    {
                      id: "details_qr" as LabelFormatType,
                      title: "Details with QR Code & ID",
                      bullets: [
                        "Size - 3.34 x 2.36 inch to 3.34 x 4.92 inch",
                        "Upto 9 attributes can be added",
                      ],
                    },
                    {
                      id: "image_details_qr" as LabelFormatType,
                      title: "QR Code, ID, Image & Details",
                      bullets: [
                        "Size - 3.34 x 2.36 inch to 3.34 x 4.92 inch",
                        "Upto 9 attributes can be added",
                      ],
                    },
                  ].map((fmt) => {
                    const selected = selectedLabelFormat === fmt.id;
                    return (
                      <div
                        key={fmt.id}
                        onClick={() => setSelectedLabelFormat(fmt.id)}
                        style={{
                          padding: "16px 18px",
                          borderRadius: 8,
                          border: selected ? "1.25px solid #237868" : "1px solid #C8CDD3",
                          background: selected ? "#EFF8F6" : "#FFFFFF",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ fontSize: 15, fontWeight: 600, color: "#374151", marginBottom: 8 }}>
                          {fmt.title}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, color: "#6B7280", lineHeight: 1.5 }}>
                          {fmt.bullets.map((b) => (
                            <li key={b}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>

              {(selectedLabelFormat === "details_qr" || selectedLabelFormat === "image_details_qr") && (
                <div
                  style={{
                    flex: 1,
                    background: "#F5F6F7",
                    borderRadius: 8,
                    padding: "20px 24px",
                  }}
                >
                  <div style={{ fontSize: 15, fontWeight: 600, color: "#374151", marginBottom: 18 }}>
                    You can select upto 9 attributes only
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", rowGap: 14, columnGap: 20 }}>
                    {LABEL_ATTRIBUTES_GRID.map((attr) => {
                      const checked = activeLabelAttrs.includes(attr);
                      return (
                        <label
                          key={attr}
                          onClick={(e) => {
                            e.preventDefault();
                            handleToggleLabelAttr(attr);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            cursor: "pointer",
                            fontSize: 13.5,
                            color: "#1F2937",
                          }}
                        >
                          <span
                            style={{
                              width: 19,
                              height: 19,
                              borderRadius: 4,
                              border: checked ? "1.5px solid #237868" : "1px solid #E5E7EB",
                              background: checked ? "#237868" : "#FFFFFF",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            {checked && (
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3">
                                <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                          </span>
                          <span>{attr}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div
              style={{
                borderTop: "1px solid #E5E7EB",
                padding: "14px 24px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <label
                onClick={(e) => {
                  e.preventDefault();
                  setSetAsDefaultLabel((v) => !v);
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <input type="checkbox" checked={setAsDefaultLabel} readOnly style={{ accentColor: "#237868" }} />
                <span>Set as default</span>
              </label>

              <button
                type="button"
                disabled={!selectedLabelFormat}
                onClick={() => {
                  if (!selectedLabelFormat) return;
                  if (setAsDefaultLabel) {
                    localStorage.setItem(
                      "lii_sourcewiz_label_default_v1",
                      JSON.stringify({
                        format: selectedLabelFormat,
                        detailsQrAttrs,
                        imageDetailsQrAttrs,
                      })
                    );
                  }
                  setIsLabelDrawerOpen(false);
                  showToast("Label configuration saved!");
                }}
                style={{
                  height: 40,
                  padding: "0 24px",
                  borderRadius: 6,
                  border: "1px solid #D1D5DB",
                  background: selectedLabelFormat ? "#FFFFFF" : "#F3F4F6",
                  color: selectedLabelFormat ? "#111827" : "#9CA3AF",
                  fontWeight: 600,
                  cursor: selectedLabelFormat ? "pointer" : "not-allowed",
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Sourcewiz Clean Form Styles ── */
const backCircleBtnStyle: React.CSSProperties = {
  width: 30,
  height: 30,
  borderRadius: "50%",
  border: "none",
  background: "#EAECEF",
  color: "#374151",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  padding: 0,
};

const viewModeBtnStyle: React.CSSProperties = {
  height: 38,
  padding: "0 18px",
  borderRadius: 6,
  border: "1px solid #D1D5DB",
  background: "#FFFFFF",
  color: "#1F2937",
  fontSize: 13.5,
  fontWeight: 600,
  cursor: "pointer",
};

const sectionTitleStyle: React.CSSProperties = {
  fontSize: 15.5,
  fontWeight: 700,
  color: "#111827",
  marginBottom: 18,
};

const fieldBlockStyle: React.CSSProperties = {
  marginBottom: 20,
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 14,
  fontWeight: 500,
  color: "#1F2937",
  marginBottom: 8,
};

const optionalSpanStyle: React.CSSProperties = {
  color: "#9CA3AF",
  fontWeight: 400,
  fontSize: 13,
};

const textInputStyle: React.CSSProperties = {
  width: "100%",
  height: 44,
  padding: "0 14px",
  borderRadius: 4,
  border: "1px solid #E5E7EB",
  background: "#FFFFFF",
  color: "#111827",
  fontSize: 14,
  outline: "none",
  boxSizing: "border-box",
};

const selectInputStyle: React.CSSProperties = {
  width: "100%",
  height: 44,
  padding: "0 34px 0 14px",
  borderRadius: 4,
  border: "1px solid #E5E7EB",
  background: "#FFFFFF",
  color: "#111827",
  fontSize: 14,
  outline: "none",
  appearance: "none",
  WebkitAppearance: "none",
  cursor: "pointer",
  boxSizing: "border-box",
};

const selectChevronStyle: React.CSSProperties = {
  position: "absolute",
  right: 12,
  top: "50%",
  transform: "translateY(-54%)",
  color: "#9CA3AF",
  fontSize: 14,
  pointerEvents: "none",
};

const switchTrackStyle = (on: boolean): React.CSSProperties => ({
  width: 44,
  height: 24,
  borderRadius: 9999,
  border: "none",
  background: on ? "#1E7E6C" : "#D1D5DB",
  position: "relative",
  cursor: "pointer",
  padding: 0,
  flexShrink: 0,
  transition: "background 0.18s ease",
});

const switchThumbStyle = (on: boolean): React.CSSProperties => ({
  position: "absolute",
  top: 3,
  left: on ? 23 : 3,
  width: 18,
  height: 18,
  borderRadius: "50%",
  background: "#FFFFFF",
  boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
  transition: "left 0.18s ease",
});
