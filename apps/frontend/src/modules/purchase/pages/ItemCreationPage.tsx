import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { masterDataApi } from "../../admin/masterdata/api/masterDataApi";

export interface PurchaseItem {
  id: string;
  item_code: string | null;
  group_name: string | null;
  sub_group_name: string | null;
  material_name: string;
  size?: string | null;
  description?: string | null;
  alias_code: string | null;
  stock_unit: string | null;
  packaging_unit?: string | null;
  pieces_per_packaging?: number | string | null;
  billing_unit?: string | null;
  rack_almirah: string | null;
  store_location: string | null;
  purchase_type: string | null;
  hsn: string | null;
  gst_percent: number | string | null;
  price: number | string | null;
  purchase_price?: number | string | null;
  purchase_currency?: string | null;
  selling_price?: number | string | null;
  selling_currency?: string | null;
  iron_type: string | null;
  image_url: string | null;
  opening_stock?: number | string | null;
  avg_daily_consumption?: number | string | null;
  lead_time_days?: number | string | null;
  safety_factor?: number | string | null;
  standard_order_qty?: number | string | null;
  booked_qty?: number | string | null;
  is_authorized?: number | boolean;
  authorized_at?: string | null;
  authorized_by?: string | null;
  is_approved?: number | boolean;
  approved_at?: string | null;
  approved_by?: string | null;
  created_at?: string;
}

interface LookupItem {
  id: string;
  category: string;
  name: string;
  parent_name: string | null;
}

const PURCHASE_TYPE_OPTIONS = [
  "Local Purchase",
  "Import",
  "Job Work",
  "Direct Purchase",
  "Consignment",
];

const IRON_TYPE_OPTIONS = [
  "N/A",
  "Mild Steel (MS)",
  "Stainless Steel (SS)",
  "Cast Iron",
  "Wrought Iron",
  "Galvanized Iron (GI)",
  "Brass",
  "Aluminium",
  "Copper",
];

const ALL_CURRENCIES = [
  { code: "INR", label: "INR (₹) - Indian Rupee" },
  { code: "USD", label: "USD ($) - US Dollar" },
  { code: "EUR", label: "EUR (€) - Euro" },
  { code: "GBP", label: "GBP (£) - British Pound" },
  { code: "AED", label: "AED - UAE Dirham" },
  { code: "AFN", label: "AFN - Afghan Afghani" },
  { code: "ALL", label: "ALL - Albanian Lek" },
  { code: "AMD", label: "AMD - Armenian Dram" },
  { code: "ANG", label: "ANG - Netherlands Antillean Guilder" },
  { code: "AOA", label: "AOA - Angolan Kwanza" },
  { code: "ARS", label: "ARS - Argentine Peso" },
  { code: "AUD", label: "AUD (A$) - Australian Dollar" },
  { code: "AWG", label: "AWG - Aruban Florin" },
  { code: "AZN", label: "AZN - Azerbaijani Manat" },
  { code: "BAM", label: "BAM - Bosnia-Herzegovina Mark" },
  { code: "BBD", label: "BBD - Barbadian Dollar" },
  { code: "BDT", label: "BDT - Bangladeshi Taka" },
  { code: "BGN", label: "BGN - Bulgarian Lev" },
  { code: "BHD", label: "BHD - Bahraini Dinar" },
  { code: "BIF", label: "BIF - Burundian Franc" },
  { code: "BMD", label: "BMD - Bermudian Dollar" },
  { code: "BND", label: "BND - Brunei Dollar" },
  { code: "BOB", label: "BOB - Bolivian Boliviano" },
  { code: "BRL", label: "BRL (R$) - Brazilian Real" },
  { code: "BSD", label: "BSD - Bahamian Dollar" },
  { code: "BTN", label: "BTN - Bhutanese Ngultrum" },
  { code: "BWP", label: "BWP - Botswanan Pula" },
  { code: "BYN", label: "BYN - Belarusian Ruble" },
  { code: "BZD", label: "BZD - Belize Dollar" },
  { code: "CAD", label: "CAD (C$) - Canadian Dollar" },
  { code: "CDF", label: "CDF - Congolese Franc" },
  { code: "CHF", label: "CHF - Swiss Franc" },
  { code: "CLP", label: "CLP - Chilean Peso" },
  { code: "CNY", label: "CNY (¥) - Chinese Yuan" },
  { code: "COP", label: "COP - Colombian Peso" },
  { code: "CRC", label: "CRC - Costa Rican Colón" },
  { code: "CUP", label: "CUP - Cuban Peso" },
  { code: "CVE", label: "CVE - Cape Verdean Escudo" },
  { code: "CZK", label: "CZK - Czech Koruna" },
  { code: "DJF", label: "DJF - Djiboutian Franc" },
  { code: "DKK", label: "DKK - Danish Krone" },
  { code: "DOP", label: "DOP - Dominican Peso" },
  { code: "DZD", label: "DZD - Algerian Dinar" },
  { code: "EGP", label: "EGP - Egyptian Pound" },
  { code: "ERN", label: "ERN - Eritrean Nakfa" },
  { code: "ETB", label: "ETB - Ethiopian Birr" },
  { code: "FJD", label: "FJD - Fijian Dollar" },
  { code: "FKP", label: "FKP - Falkland Islands Pound" },
  { code: "GEL", label: "GEL - Georgian Lari" },
  { code: "GHS", label: "GHS - Ghanaian Cedi" },
  { code: "GIP", label: "GIP - Gibraltar Pound" },
  { code: "GMD", label: "GMD - Gambian Dalasi" },
  { code: "GNF", label: "GNF - Guinean Franc" },
  { code: "GTQ", label: "GTQ - Guatemalan Quetzal" },
  { code: "GYD", label: "GYD - Guyanese Dollar" },
  { code: "HKD", label: "HKD (HK$) - Hong Kong Dollar" },
  { code: "HNL", label: "HNL - Honduran Lempira" },
  { code: "HRK", label: "HRK - Croatian Kuna" },
  { code: "HTG", label: "HTG - Haitian Gourde" },
  { code: "HUF", label: "HUF - Hungarian Forint" },
  { code: "IDR", label: "IDR - Indonesian Rupiah" },
  { code: "ILS", label: "ILS (₪) - Israeli New Shekel" },
  { code: "IQD", label: "IQD - Iraqi Dinar" },
  { code: "IRR", label: "IRR - Iranian Rial" },
  { code: "ISK", label: "ISK - Icelandic Króna" },
  { code: "JMD", label: "JMD - Jamaican Dollar" },
  { code: "JOD", label: "JOD - Jordanian Dinar" },
  { code: "JPY", label: "JPY (¥) - Japanese Yen" },
  { code: "KES", label: "KES - Kenyan Shilling" },
  { code: "KGS", label: "KGS - Kyrgystani Som" },
  { code: "KHR", label: "KHR - Cambodian Riel" },
  { code: "KMF", label: "KMF - Comorian Franc" },
  { code: "KRW", label: "KRW (₩) - South Korean Won" },
  { code: "KWD", label: "KWD - Kuwaiti Dinar" },
  { code: "KYD", label: "KYD - Cayman Islands Dollar" },
  { code: "KZT", label: "KZT - Kazakhstani Tenge" },
  { code: "LAK", label: "LAK - Laotian Kip" },
  { code: "LBP", label: "LBP - Lebanese Pound" },
  { code: "LKR", label: "LKR - Sri Lankan Rupee" },
  { code: "LRD", label: "LRD - Liberian Dollar" },
  { code: "LSL", label: "LSL - Lesotho Loti" },
  { code: "LYD", label: "LYD - Libyan Dinar" },
  { code: "MAD", label: "MAD - Moroccan Dirham" },
  { code: "MDL", label: "MDL - Moldovan Leu" },
  { code: "MGA", label: "MGA - Malagasy Ariary" },
  { code: "MKD", label: "MKD - Macedonian Denar" },
  { code: "MMK", label: "MMK - Myanmar Kyat" },
  { code: "MNT", label: "MNT - Mongolian Tugrik" },
  { code: "MOP", label: "MOP - Macanese Pataca" },
  { code: "MRU", label: "MRU - Mauritanian Ouguiya" },
  { code: "MUR", label: "MUR - Mauritian Rupee" },
  { code: "MVR", label: "MVR - Maldivian Rufiyaa" },
  { code: "MWK", label: "MWK - Malawian Kwacha" },
  { code: "MXN", label: "MXN - Mexican Peso" },
  { code: "MYR", label: "MYR - Malaysian Ringgit" },
  { code: "MZN", label: "MZN - Mozambican Metical" },
  { code: "NAD", label: "NAD - Namibian Dollar" },
  { code: "NGN", label: "NGN (₦) - Nigerian Naira" },
  { code: "NIO", label: "NIO - Nicaraguan Córdoba" },
  { code: "NOK", label: "NOK - Norwegian Krone" },
  { code: "NPR", label: "NPR - Nepalese Rupee" },
  { code: "NZD", label: "NZD (NZ$) - New Zealand Dollar" },
  { code: "OMR", label: "OMR - Omani Rial" },
  { code: "PAB", label: "PAB - Panamanian Balboa" },
  { code: "PEN", label: "PEN - Peruvian Sol" },
  { code: "PGK", label: "PGK - Papua New Guinean Kina" },
  { code: "PHP", label: "PHP (₱) - Philippine Peso" },
  { code: "PKR", label: "PKR - Pakistani Rupee" },
  { code: "PLN", label: "PLN - Polish Złoty" },
  { code: "PYG", label: "PYG - Paraguayan Guarani" },
  { code: "QAR", label: "QAR - Qatari Riyal" },
  { code: "RON", label: "RON - Romanian Leu" },
  { code: "RSD", label: "RSD - Serbian Dinar" },
  { code: "RUB", label: "RUB (₽) - Russian Ruble" },
  { code: "RWF", label: "RWF - Rwandan Franc" },
  { code: "SAR", label: "SAR - Saudi Riyal" },
  { code: "SBD", label: "SBD - Solomon Islands Dollar" },
  { code: "SCR", label: "SCR - Seychellois Rupee" },
  { code: "SDG", label: "SDG - Sudanese Pound" },
  { code: "SEK", label: "SEK - Swedish Krona" },
  { code: "SGD", label: "SGD (S$) - Singapore Dollar" },
  { code: "SHP", label: "SHP - Saint Helena Pound" },
  { code: "SLE", label: "SLE - Sierra Leonean Leone" },
  { code: "SOS", label: "SOS - Somali Shilling" },
  { code: "SRD", label: "SRD - Surinamese Dollar" },
  { code: "SSP", label: "SSP - South Sudanese Pound" },
  { code: "STN", label: "STN - São Tomé and Príncipe Dobra" },
  { code: "SYP", label: "SYP - Syrian Pound" },
  { code: "SZL", label: "SZL - Swazi Lilangeni" },
  { code: "THB", label: "THB (฿) - Thai Baht" },
  { code: "TJS", label: "TJS - Tajikistani Somoni" },
  { code: "TMT", label: "TMT - Turkmenistani Manat" },
  { code: "TND", label: "TND - Tunisian Dinar" },
  { code: "TOP", label: "TOP - Tongan Paʻanga" },
  { code: "TRY", label: "TRY (₺) - Turkish Lira" },
  { code: "TTD", label: "TTD - Trinidad & Tobago Dollar" },
  { code: "TWD", label: "TWD (NT$) - New Taiwan Dollar" },
  { code: "TZS", label: "TZS - Tanzanian Shilling" },
  { code: "UAH", label: "UAH (₴) - Ukrainian Hryvnia" },
  { code: "UGX", label: "UGX - Ugandan Shilling" },
  { code: "UYU", label: "UYU - Uruguayan Peso" },
  { code: "UZS", label: "UZS - Uzbekistani Som" },
  { code: "VES", label: "VES - Venezuelan Bolívar" },
  { code: "VND", label: "VND (₫) - Vietnamese Dong" },
  { code: "VUV", label: "VUV - Vanuatu Vatu" },
  { code: "WST", label: "WST - Samoan Tala" },
  { code: "XAF", label: "XAF - Central African CFA Franc" },
  { code: "XCD", label: "XCD - East Caribbean Dollar" },
  { code: "XOF", label: "XOF - West African CFA Franc" },
  { code: "XPF", label: "XPF - CFP Franc" },
  { code: "YER", label: "YER - Yemeni Rial" },
  { code: "ZAR", label: "ZAR - South African Rand" },
  { code: "ZMW", label: "ZMW - Zambian Kwacha" },
  { code: "ZWL", label: "ZWL - Zimbabwean Dollar" },
];

interface ItemFormState {
  image_url: string;
  item_code: string;
  group_name: string;
  sub_group_name: string;
  material_name: string;
  size: string;
  description: string;
  alias_code: string;
  stock_unit: string;
  packaging_unit: string;
  pieces_per_packaging: string;
  billing_unit: string;
  rack_almirah: string;
  store_location: string;
  purchase_type: string;
  hsn: string;
  gst_percent: string;
  purchase_price: string;
  purchase_currency: string;
  selling_price: string;
  selling_currency: string;
  iron_type: string;
  opening_stock: string;
  avg_daily_consumption: string;
  lead_time_days: string;
  safety_factor: string;
  standard_order_qty: string;
}

const INITIAL_FORM: ItemFormState = {
  image_url: "",
  item_code: "",
  group_name: "",
  sub_group_name: "",
  material_name: "",
  size: "",
  description: "",
  alias_code: "",
  stock_unit: "",
  packaging_unit: "",
  pieces_per_packaging: "",
  billing_unit: "",
  rack_almirah: "",
  store_location: "",
  purchase_type: "",
  hsn: "",
  gst_percent: "",
  purchase_price: "",
  purchase_currency: "",
  selling_price: "",
  selling_currency: "",
  iron_type: "",
  opening_stock: "0",
  avg_daily_consumption: "0",
  lead_time_days: "7",
  safety_factor: "1",
  standard_order_qty: "",
};

type QuickAddModalType = null | "sub_group" | "stock_unit" | "store_location";

function generateRandom5DigitCode(existingItems: PurchaseItem[]): string {
  const used = new Set(
    existingItems.map((it) => String(it.item_code || "").trim()).filter(Boolean)
  );
  for (let i = 0; i < 500; i++) {
    const code = String(Math.floor(10000 + Math.random() * 90000));
    if (!used.has(code)) return code;
  }
  return String(Math.floor(10000 + Math.random() * 90000));
}

export default function ItemCreationPage() {
  const { id: editId } = useParams<{ id?: string }>();
  const isEditMode = Boolean(editId);
  const navigate = useNavigate();

  const [form, setForm] = useState<ItemFormState>(INITIAL_FORM);
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [lookups, setLookups] = useState<LookupItem[]>([]);
  const [uoms, setUoms] = useState<string[]>([]);
  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState("");

  // Quick-add modal state for the "+" buttons
  const [quickModal, setQuickModal] = useState<QuickAddModalType>(null);
  const [quickName, setQuickName] = useState("");
  const [quickParentGroup, setQuickParentGroup] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadAll = async () => {
    try {
      const [itemsRes, lookupsRes, uomList] = await Promise.all([
        axiosInstance.get("/purchase/items"),
        axiosInstance.get("/purchase/lookups"),
        masterDataApi.getUoms().catch(() => []),
      ]);
      const fetchedItems: PurchaseItem[] = Array.isArray(itemsRes.data?.data) ? itemsRes.data.data : [];
      setItems(fetchedItems);
      setLookups(Array.isArray(lookupsRes.data?.data) ? lookupsRes.data.data : []);
      setUoms(
        (Array.isArray(uomList) ? uomList : [])
          .map((u: any) => String(u.name || "").trim())
          .filter(Boolean)
      );

      if (editId) {
        const found = fetchedItems.find((it) => it.id === editId);
        if (found) {
          setForm({
            image_url: found.image_url || "",
            item_code: found.item_code || "",
            group_name: found.group_name || "",
            sub_group_name: found.sub_group_name || "",
            material_name: found.material_name || "",
            size: found.size || "",
            description: found.description || "",
            alias_code: found.alias_code || "",
            stock_unit: found.stock_unit || "",
            packaging_unit: found.packaging_unit || "",
            pieces_per_packaging:
              found.pieces_per_packaging !== null && found.pieces_per_packaging !== undefined
                ? String(found.pieces_per_packaging)
                : "",
            billing_unit: found.billing_unit || "",
            rack_almirah: found.rack_almirah || "",
            store_location: found.store_location || "",
            purchase_type: found.purchase_type || "",
            hsn: found.hsn || "",
            gst_percent: found.gst_percent !== null && found.gst_percent !== undefined ? String(found.gst_percent) : "",
            purchase_price:
              found.purchase_price !== null && found.purchase_price !== undefined
                ? String(found.purchase_price)
                : found.price !== null && found.price !== undefined
                ? String(found.price)
                : "",
            purchase_currency: found.purchase_currency || "",
            selling_price:
              found.selling_price !== null && found.selling_price !== undefined
                ? String(found.selling_price)
                : "",
            selling_currency: found.selling_currency || "",
            iron_type: found.iron_type || "",
            opening_stock:
              found.opening_stock !== null && found.opening_stock !== undefined
                ? String(found.opening_stock)
                : "0",
            avg_daily_consumption:
              found.avg_daily_consumption !== null && found.avg_daily_consumption !== undefined
                ? String(found.avg_daily_consumption)
                : "0",
            lead_time_days:
              found.lead_time_days !== null && found.lead_time_days !== undefined
                ? String(found.lead_time_days)
                : "7",
            safety_factor:
              found.safety_factor !== null && found.safety_factor !== undefined
                ? String(found.safety_factor)
                : "1",
            standard_order_qty:
              found.standard_order_qty !== null && found.standard_order_qty !== undefined
                ? String(found.standard_order_qty)
                : "",
          });
        }
      } else {
        setForm((prev) => ({
          ...prev,
          item_code:
            prev.item_code && /^\d{5}$/.test(prev.item_code) &&
            !fetchedItems.some((it) => String(it.item_code || "").trim() === prev.item_code)
              ? prev.item_code
              : generateRandom5DigitCode(fetchedItems),
        }));
      }
    } catch (err) {
      console.error("Failed to load purchase item data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!editId) {
      setForm(INITIAL_FORM);
    }
    loadAll();
  }, [editId]);

  const groupOptions = useMemo(() => {
    const set = new Set<string>();
    lookups.filter((l) => l.category === "group").forEach((l) => set.add(l.name));
    if (form.group_name) set.add(form.group_name);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [lookups, form.group_name]);

  const subGroupOptions = useMemo(() => {
    const set = new Set<string>();
    lookups
      .filter((l) => l.category === "sub_group")
      .forEach((l) => {
        if (!form.group_name || !l.parent_name || l.parent_name === form.group_name) {
          set.add(l.name);
        }
      });
    if (form.sub_group_name) set.add(form.sub_group_name);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [lookups, form.group_name, form.sub_group_name]);

  const stockUnitOptions = useMemo(() => {
    const set = new Set<string>([...uoms]);
    lookups.filter((l) => l.category === "stock_unit").forEach((l) => set.add(l.name));
    if (form.stock_unit) set.add(form.stock_unit);
    if (form.packaging_unit) set.add(form.packaging_unit);
    if (form.billing_unit) set.add(form.billing_unit);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [lookups, uoms, form.stock_unit, form.packaging_unit, form.billing_unit]);

  const storeLocationOptions = useMemo(() => {
    const set = new Set<string>();
    lookups.filter((l) => l.category === "store_location").forEach((l) => set.add(l.name));
    if (form.store_location) set.add(form.store_location);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [lookups, form.store_location]);

  const setField = (key: keyof ItemFormState, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["jpg", "jpeg", "gif", "png", "webp"].includes(ext)) {
      alert("Invalid image extension. Please upload a .jpg or .gif image.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > 500 * 1024) {
      alert("Image size should be less than 500Kb.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const fd = new FormData();
    fd.append("file", file);
    try {
      setUploading(true);
      const res = await axiosInstance.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const url = res.data?.data?.fileUrl;
      if (url) {
        setField("image_url", String(url));
      }
    } catch {
      alert("Failed to upload item image.");
    } finally {
      setUploading(false);
    }
  };

  const handleRefresh = () => {
    if (isEditMode) {
      navigate("/admin/purchase/list-items");
      return;
    }
    setForm({
      ...INITIAL_FORM,
      item_code: generateRandom5DigitCode(items),
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.material_name.trim()) {
      alert("Please enter Material Name.");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        item_code: form.item_code.trim() || null,
        group_name: form.group_name.trim() || null,
        sub_group_name: form.sub_group_name.trim() || null,
        material_name: form.material_name.trim(),
        size: form.size.trim() || null,
        description: form.description.trim() || null,
        alias_code: form.alias_code.trim() || null,
        stock_unit: form.stock_unit.trim() || null,
        packaging_unit: form.packaging_unit.trim() || null,
        pieces_per_packaging:
          form.pieces_per_packaging !== "" ? Number(form.pieces_per_packaging) : null,
        billing_unit: form.billing_unit.trim() || null,
        rack_almirah: form.rack_almirah.trim() || null,
        store_location: form.store_location.trim() || null,
        purchase_type: form.purchase_type.trim() || null,
        hsn: form.hsn.trim() || null,
        gst_percent: form.gst_percent !== "" ? Number(form.gst_percent) : null,
        price: form.purchase_price !== "" ? Number(form.purchase_price) : null,
        purchase_price: form.purchase_price !== "" ? Number(form.purchase_price) : null,
        purchase_currency: form.purchase_currency.trim() || null,
        selling_price: form.selling_price !== "" ? Number(form.selling_price) : null,
        selling_currency: form.selling_currency.trim() || null,
        iron_type: form.iron_type.trim() || null,
        image_url: form.image_url || null,
        opening_stock: form.opening_stock !== "" ? Number(form.opening_stock) : 0,
        avg_daily_consumption:
          form.avg_daily_consumption !== "" ? Number(form.avg_daily_consumption) : 0,
        lead_time_days: form.lead_time_days !== "" ? Number(form.lead_time_days) : 7,
        safety_factor: form.safety_factor !== "" ? Number(form.safety_factor) : 1,
        standard_order_qty:
          form.standard_order_qty !== "" ? Number(form.standard_order_qty) : null,
      };

      if (isEditMode && editId) {
        await axiosInstance.put(`/purchase/items/${encodeURIComponent(editId)}`, payload);
        showToast("Item updated successfully!");
        setTimeout(() => navigate("/admin/purchase/list-items"), 550);
      } else {
        const res = await axiosInstance.post("/purchase/items", payload);
        const savedCode = res.data?.data?.item_code || payload.item_code;
        showToast(`Item saved successfully (Code: ${savedCode})! Added to List of Items.`);
        const nextItems = res.data?.data ? [res.data.data, ...items] : items;
        setForm({
          ...INITIAL_FORM,
          item_code: generateRandom5DigitCode(nextItems),
        });
        if (fileInputRef.current) fileInputRef.current.value = "";
        await loadAll();
      }
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save item.");
    } finally {
      setSaving(false);
    }
  };

  const openQuickModal = (type: QuickAddModalType) => {
    setQuickModal(type);
    setQuickName("");
    setQuickParentGroup(form.group_name || "");
  };

  const handleQuickAddSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickModal || !quickName.trim()) return;

    try {
      setQuickSaving(true);
      await axiosInstance.post("/purchase/lookups", {
        category: quickModal,
        name: quickName.trim(),
        parent_name: quickModal === "sub_group" ? quickParentGroup.trim() || null : null,
      });

      if (quickModal === "sub_group") {
        if (quickParentGroup.trim()) {
          setField("group_name", quickParentGroup.trim());
        }
        setField("sub_group_name", quickName.trim());
      } else if (quickModal === "stock_unit") {
        setField("stock_unit", quickName.trim());
      } else if (quickModal === "store_location") {
        setField("store_location", quickName.trim());
      }

      setQuickModal(null);
      setQuickName("");
      await loadAll();
      showToast("Added successfully!");
    } catch {
      alert("Failed to add entry.");
    } finally {
      setQuickSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 32, color: "#64748B", fontSize: 14 }}>
        Loading item details...
      </div>
    );
  }

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: 1120,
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
            boxShadow: "0 10px 25px rgba(0,0,0,0.22)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {/* Page Header */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
          Purchase / {isEditMode ? "Edit Item" : "Item Creation"}
        </div>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
          {isEditMode ? "Edit Item" : "Item Creation"}
        </h1>
      </div>

      {/* Sequential Form Card */}
      <form
        onSubmit={handleSave}
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "24px 28px",
          boxShadow: "0 1px 4px rgba(15, 23, 42, 0.04)",
        }}
      >
        {/* Step 1: Item Image (First in sequence) */}
        <div
          style={{
            paddingBottom: 20,
            marginBottom: 22,
            borderBottom: "1px solid #F1F5F9",
          }}
        >
          <div style={sectionTitleStyle}>Item Image</div>
          <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            <div
              style={{
                width: 96,
                height: 96,
                borderRadius: 10,
                border: "1px solid #E2E8F0",
                background: "#F8FAFC",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                position: "relative",
                overflow: "hidden",
                flexShrink: 0,
              }}
            >
              {form.image_url ? (
                <>
                  <img
                    src={form.image_url}
                    alt="Item"
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setField("image_url", "");
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    title="Remove image"
                    style={{
                      position: "absolute",
                      top: 4,
                      right: 4,
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      border: "none",
                      background: "#DC2626",
                      color: "#FFFFFF",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                </>
              ) : (
                <span style={{ fontSize: 11, fontWeight: 700, color: "#94A3B8" }}>
                  {uploading ? "..." : "NO IMAGE"}
                </span>
              )}
            </div>

            <div style={{ flex: 1, minWidth: 240 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.gif,.png"
                onChange={handleImageChange}
                style={{
                  display: "block",
                  padding: "7px 10px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  fontSize: 13,
                  background: "#FFFFFF",
                  marginBottom: 6,
                }}
              />
              <div style={{ fontSize: 11.5, color: "#64748B", lineHeight: 1.5 }}>
                Image size should be less than 500Kb* • Image Extension Should be .jpg, .gif*
              </div>
            </div>
          </div>
        </div>

        {/* Step 2: Material Details in Clean Sequential Form Grid */}
        <div style={sectionTitleStyle}>Item Details</div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: 16,
            marginBottom: 26,
          }}
        >
          <div>
            <label style={labelStyle}>Item Code</label>
            <input
              type="text"
              readOnly
              value={form.item_code}
              style={{
                ...inputStyle,
                background: "#F8FAFC",
                fontFamily: "monospace",
                fontWeight: 700,
                color: "#0F766E",
                letterSpacing: "0.08em",
              }}
            />
          </div>

          <div>
            <label style={labelStyle}>Group Name</label>
            <select
              value={form.group_name}
              onChange={(e) => {
                setField("group_name", e.target.value);
                setField("sub_group_name", "");
              }}
              style={inputStyle}
            >
              <option value="">-- Select Group --</option>
              {groupOptions.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Sub Group Name</label>
            <div style={{ display: "flex", gap: 6 }}>
              <select
                value={form.sub_group_name}
                onChange={(e) => setField("sub_group_name", e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 0 }}
              >
                <option value="">-- Select Sub Group --</option>
                {subGroupOptions.map((sg) => (
                  <option key={sg} value={sg}>
                    {sg}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Add Sub Group"
                onClick={() => openQuickModal("sub_group")}
                style={plusBtnStyle}
              >
                +
              </button>
            </div>
          </div>

          <div>
            <label style={labelStyle}>
              Material Name <span style={{ color: "#DC2626" }}>*</span>
            </label>
            <input
              type="text"
              required
              value={form.material_name}
              onChange={(e) => setField("material_name", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Size</label>
            <input
              type="text"
              value={form.size}
              onChange={(e) => setField("size", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Base Stock Unit</label>
            <div style={{ display: "flex", gap: 6 }}>
              <select
                value={form.stock_unit}
                onChange={(e) => setField("stock_unit", e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 0 }}
              >
                <option value="">-- Select Base Stock Unit (UOM) --</option>
                {stockUnitOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Add Unit"
                onClick={() => openQuickModal("stock_unit")}
                style={plusBtnStyle}
              >
                +
              </button>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Packaging Unit</label>
            <select
              value={form.packaging_unit}
              onChange={(e) => setField("packaging_unit", e.target.value)}
              style={inputStyle}
            >
              <option value="">-- Select Packaging Unit (UOM) --</option>
              {stockUnitOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Pieces per Packaging</label>
            <input
              type="number"
              step="any"
              min="0"
              value={form.pieces_per_packaging}
              onChange={(e) => setField("pieces_per_packaging", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Billing Unit</label>
            <select
              value={form.billing_unit}
              onChange={(e) => setField("billing_unit", e.target.value)}
              style={inputStyle}
            >
              <option value="">-- Select Billing Unit (UOM) --</option>
              {stockUnitOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Rack / Almirah</label>
            <input
              type="text"
              value={form.rack_almirah}
              onChange={(e) => setField("rack_almirah", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Store Location</label>
            <div style={{ display: "flex", gap: 6 }}>
              <select
                value={form.store_location}
                onChange={(e) => setField("store_location", e.target.value)}
                style={{ ...inputStyle, flex: 1, minWidth: 0 }}
              >
                <option value="">-- Select Store Location --</option>
                {storeLocationOptions.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Add Store Location"
                onClick={() => openQuickModal("store_location")}
                style={plusBtnStyle}
              >
                +
              </button>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Purchase Type</label>
            <select
              value={form.purchase_type}
              onChange={(e) => setField("purchase_type", e.target.value)}
              style={inputStyle}
            >
              <option value="">-- Select Purchase Type --</option>
              {PURCHASE_TYPE_OPTIONS.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>HSN</label>
            <input
              type="text"
              value={form.hsn}
              onChange={(e) => setField("hsn", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>GST %</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.gst_percent}
              onChange={(e) => setField("gst_percent", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Purchase Price</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.purchase_price}
              onChange={(e) => setField("purchase_price", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Purchase Currency</label>
            <select
              value={form.purchase_currency}
              onChange={(e) => setField("purchase_currency", e.target.value)}
              style={inputStyle}
            >
              <option value="">-- Select Currency --</option>
              {ALL_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Selling Price</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.selling_price}
              onChange={(e) => setField("selling_price", e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Selling Currency</label>
            <select
              value={form.selling_currency}
              onChange={(e) => setField("selling_currency", e.target.value)}
              style={inputStyle}
            >
              <option value="">-- Select Currency --</option>
              {ALL_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Iron Type</label>
            <select
              value={form.iron_type}
              onChange={(e) => setField("iron_type", e.target.value)}
              style={inputStyle}
            >
              <option value="">-- Select Iron Type --</option>
              {IRON_TYPE_OPTIONS.map((it) => (
                <option key={it} value={it}>
                  {it}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Step 3: IMS Stock & Reorder Level Parameters */}
        <div
          style={{
            paddingTop: 18,
            marginBottom: 24,
            borderTop: "1px solid #F1F5F9",
          }}
        >
          <div style={sectionTitleStyle}>IMS Stock &amp; Reorder Parameters</div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(195px, 1fr))",
              gap: 16,
            }}
          >
            <div>
              <label style={labelStyle}>Opening Stock</label>
              <input
                type="number"
                step="any"
                value={form.opening_stock}
                onChange={(e) => setField("opening_stock", e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Avg Daily Consumption</label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.avg_daily_consumption}
                onChange={(e) => setField("avg_daily_consumption", e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Lead Time (Days)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.lead_time_days}
                onChange={(e) => setField("lead_time_days", e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Safety Factor</label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.safety_factor}
                onChange={(e) => setField("safety_factor", e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>MAX Level (ADC × LT × SF)</label>
              <input
                type="text"
                readOnly
                value={Number(
                  (
                    (Number(form.avg_daily_consumption) || 0) *
                    (Number(form.lead_time_days) || 0) *
                    (Number(form.safety_factor) || 0)
                  ).toFixed(3)
                )}
                style={{
                  ...inputStyle,
                  background: "#EFF6FF",
                  borderColor: "#BFDBFE",
                  color: "#1E3A8A",
                  fontWeight: 800,
                }}
              />
            </div>

            <div>
              <label style={labelStyle}>Standard Order Qty</label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.standard_order_qty}
                onChange={(e) => setField("standard_order_qty", e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>
        </div>

        {/* Form Actions: Save & Refresh */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
            paddingTop: 18,
            borderTop: "1px solid #F1F5F9",
          }}
        >
          <button
            type="button"
            onClick={handleRefresh}
            style={actionBtnStyle("#5D93B0", "#FFFFFF")}
          >
            {isEditMode ? "Cancel" : "Refresh"}
          </button>
          <button
            type="submit"
            disabled={saving}
            style={actionBtnStyle("#38B2D8", "#FFFFFF")}
          >
            {saving ? "Saving..." : isEditMode ? "Update" : "Save"}
          </button>
        </div>
      </form>

      {/* Quick-Add Modal for "+" buttons */}
      {quickModal && (
        <div
          onClick={() => setQuickModal(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            zIndex: 1200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#FFFFFF",
              borderRadius: 10,
              width: "100%",
              maxWidth: 420,
              padding: "20px 22px",
              boxShadow: "0 20px 45px rgba(15,23,42,0.22)",
            }}
          >
            <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700, color: "#0F172A" }}>
              {quickModal === "sub_group"
                ? "Add Sub Group Name"
                : quickModal === "stock_unit"
                  ? "Add Stock Unit"
                  : "Add Store Location"}
            </h3>
            <form onSubmit={handleQuickAddSave}>
              {quickModal === "sub_group" && (
                <div style={{ marginBottom: 12 }}>
                  <label style={labelStyle}>Group Name</label>
                  <input
                    type="text"
                    list="quick-group-list"
                    value={quickParentGroup}
                    onChange={(e) => setQuickParentGroup(e.target.value)}
                    placeholder="Select or enter Group Name"
                    style={inputStyle}
                  />
                  <datalist id="quick-group-list">
                    {groupOptions.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>
              )}

              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>
                  {quickModal === "sub_group"
                    ? "Sub Group Name *"
                    : quickModal === "stock_unit"
                      ? "Stock Unit Name *"
                      : "Store Location Name *"}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setQuickModal(null)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    color: "#334155",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={quickSaving}
                  style={{
                    padding: "7px 16px",
                    borderRadius: 6,
                    border: "none",
                    background: "#26A9E0",
                    color: "#FFFFFF",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {quickSaving ? "Adding..." : "Add"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const sectionTitleStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 800,
  color: "#0F766E",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  marginBottom: 14,
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#475569",
  marginBottom: 6,
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 38,
  padding: "0 12px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 13.5,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const plusBtnStyle: React.CSSProperties = {
  width: 36,
  height: 38,
  borderRadius: 8,
  border: "none",
  background: "#38B2D8",
  color: "#FFFFFF",
  fontSize: 18,
  fontWeight: 700,
  lineHeight: 1,
  cursor: "pointer",
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

const actionBtnStyle = (bg: string, color: string): React.CSSProperties => ({
  minWidth: 100,
  height: 38,
  padding: "0 20px",
  borderRadius: 8,
  border: "none",
  background: bg,
  color,
  fontSize: 13.5,
  fontWeight: 700,
  cursor: "pointer",
});
