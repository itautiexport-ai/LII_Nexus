import { Router, Request, Response } from "express";
import { v4 as uuid } from "uuid";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { authMiddleware, AuthenticatedRequest } from "../../../../shared/middlewares/auth.middleware";
import { requireSystemAdmin } from "../../../../shared/middlewares/rbac.middleware";

const router = Router();
router.use(authMiddleware);
// Preserve the Nexus policy: destructive actions remain System Admin only.
router.use((req, res, next) => req.method === "DELETE" ? requireSystemAdmin()(req, res, next) : next());

let purchaseTablesEnsured = false;

async function ensurePurchaseTables() {
  if (purchaseTablesEnsured) return;

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS purchase_items (
      id VARCHAR(64) PRIMARY KEY,
      item_code VARCHAR(100) DEFAULT NULL,
      group_name VARCHAR(255) DEFAULT NULL,
      sub_group_name VARCHAR(255) DEFAULT NULL,
      material_name VARCHAR(255) NOT NULL,
      alias_code VARCHAR(150) DEFAULT NULL,
      stock_unit VARCHAR(100) DEFAULT NULL,
      rack_almirah VARCHAR(150) DEFAULT NULL,
      store_location VARCHAR(255) DEFAULT NULL,
      purchase_type VARCHAR(150) DEFAULT NULL,
      hsn VARCHAR(100) DEFAULT NULL,
      gst_percent DECIMAL(6,2) DEFAULT NULL,
      price DECIMAL(14,2) DEFAULT NULL,
      iron_type VARCHAR(150) DEFAULT NULL,
      image_url LONGTEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_purchase_group (group_name),
      INDEX idx_purchase_material (material_name)
    )
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS purchase_item_lookups (
      id VARCHAR(64) PRIMARY KEY,
      category VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      parent_name VARCHAR(255) DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lookup_category (category)
    )
  `);

  for (const colSql of [
    `ALTER TABLE purchase_items ADD COLUMN item_code VARCHAR(100) DEFAULT NULL AFTER id`,
    `ALTER TABLE purchase_items ADD COLUMN packaging_unit VARCHAR(100) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN pieces_per_packaging DECIMAL(12,2) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN billing_unit VARCHAR(100) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN purchase_price DECIMAL(14,2) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN purchase_currency VARCHAR(20) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN selling_price DECIMAL(14,2) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN selling_currency VARCHAR(20) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN size VARCHAR(255) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN description TEXT DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN opening_stock DECIMAL(14,3) DEFAULT 0`,
    `ALTER TABLE purchase_items ADD COLUMN avg_daily_consumption DECIMAL(14,3) DEFAULT 0`,
    `ALTER TABLE purchase_items ADD COLUMN lead_time_days DECIMAL(10,2) DEFAULT 7`,
    `ALTER TABLE purchase_items ADD COLUMN safety_factor DECIMAL(10,2) DEFAULT 1`,
    `ALTER TABLE purchase_items ADD COLUMN standard_order_qty DECIMAL(14,3) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN booked_qty DECIMAL(14,3) DEFAULT 0`,
    `ALTER TABLE purchase_items ADD COLUMN is_authorized TINYINT(1) NOT NULL DEFAULT 0`,
    `ALTER TABLE purchase_items ADD COLUMN authorized_at DATETIME DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN authorized_by VARCHAR(150) DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN is_approved TINYINT(1) NOT NULL DEFAULT 0`,
    `ALTER TABLE purchase_items ADD COLUMN approved_at DATETIME DEFAULT NULL`,
    `ALTER TABLE purchase_items ADD COLUMN approved_by VARCHAR(150) DEFAULT NULL`,
    `ALTER TABLE purchase_item_lookups ADD COLUMN code VARCHAR(100) DEFAULT NULL`,
    `ALTER TABLE purchase_item_lookups ADD COLUMN location VARCHAR(255) DEFAULT NULL`,
    `ALTER TABLE purchase_item_lookups ADD COLUMN in_charge VARCHAR(255) DEFAULT NULL`,
    `ALTER TABLE purchase_item_lookups ADD COLUMN description TEXT DEFAULT NULL`,
    `ALTER TABLE purchase_item_lookups ADD COLUMN department VARCHAR(255) DEFAULT NULL`,
    `ALTER TABLE purchase_item_lookups ADD COLUMN process_name VARCHAR(255) DEFAULT NULL`,
    `ALTER TABLE purchase_item_lookups ADD COLUMN meta_json LONGTEXT DEFAULT NULL`,
    `ALTER TABLE purchase_item_lookups ADD COLUMN approval_status VARCHAR(40) DEFAULT 'Pending'`,
  ]) {
    try {
      await pool.execute(colSql);
    } catch (err: any) {
      if (err?.errno !== 1060) {
        console.error("Failed to ensure purchase column:", err?.message || err);
      }
    }
  }

  // Ensure Store 1 .. Store 7 exist in Master Data (purchase_item_lookups: store_location)
  try {
    const [existingStores] = await pool.query<any[]>(
      `SELECT name, code FROM purchase_item_lookups WHERE category = 'store_location'`
    );
    const existingNames = new Set(
      (existingStores || []).map((s: any) => String(s.name || "").trim().toLowerCase())
    );
    const existingCodes = new Set(
      (existingStores || []).map((s: any) => String(s.code || "").trim().toUpperCase())
    );
    for (let i = 1; i <= 7; i++) {
      const defaultName = `Store ${i}`;
      const defaultCode = `STORE-${i}`;
      if (!existingNames.has(defaultName.toLowerCase()) && !existingCodes.has(defaultCode)) {
        await pool.execute(
          `INSERT INTO purchase_item_lookups (id, category, name, code, approval_status)
           VALUES (?, 'store_location', ?, ?, 'Approved')`,
          [uuid(), defaultName, defaultCode]
        );
      }
    }
  } catch (err: any) {
    console.warn("Failed to seed default Store 1..7 lookups:", err?.message || err);
  }

  purchaseTablesEnsured = true;
}

// GET /api/v1/purchase/items
router.get("/items", async (_req: Request, res: Response) => {
  await ensurePurchaseTables();
  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_items ORDER BY created_at DESC`
  );
  return res.json({ success: true, data: rows || [] });
});

async function generateUniqueFiveDigitItemCode(): Promise<string> {
  const [rows] = await pool.query<any[]>(
    `SELECT item_code FROM purchase_items WHERE item_code IS NOT NULL AND item_code <> ''`
  );
  const used = new Set<string>(
    (rows || []).map((r: any) => String(r.item_code || "").trim())
  );
  for (let attempt = 0; attempt < 500; attempt++) {
    const candidate = String(Math.floor(10000 + Math.random() * 90000));
    if (!used.has(candidate)) return candidate;
  }
  // Fallback deterministic scan across 10000..99999
  for (let n = 10000; n <= 99999; n++) {
    const s = String(n);
    if (!used.has(s)) return s;
  }
  return String(Math.floor(10000 + Math.random() * 90000));
}

// POST /api/v1/purchase/items
router.post("/items", async (req: Request, res: Response) => {
  await ensurePurchaseTables();
  const b = req.body || {};
  const materialName = String(b.material_name || b.materialName || "").trim();
  if (!materialName) {
    return res.status(400).json({
      success: false,
      error: { message: "Material Name is required." },
    });
  }

  let itemCode = String(b.item_code || b.itemCode || "").trim();
  if (!/^\d{5}$/.test(itemCode)) {
    itemCode = await generateUniqueFiveDigitItemCode();
  } else {
    const [dup] = await pool.query<any[]>(
      `SELECT id FROM purchase_items WHERE item_code = ? LIMIT 1`,
      [itemCode]
    );
    if (dup && dup.length > 0) {
      itemCode = await generateUniqueFiveDigitItemCode();
    }
  }

  const id = uuid();
  const gstVal =
    b.gst_percent !== undefined && b.gst_percent !== "" && b.gst_percent !== null
      ? Number(b.gst_percent)
      : null;
  const purchasePriceVal =
    b.purchase_price !== undefined && b.purchase_price !== "" && b.purchase_price !== null
      ? Number(b.purchase_price)
      : b.price !== undefined && b.price !== "" && b.price !== null
      ? Number(b.price)
      : null;
  const sellingPriceVal =
    b.selling_price !== undefined && b.selling_price !== "" && b.selling_price !== null
      ? Number(b.selling_price)
      : null;
  const priceVal = purchasePriceVal;
  const piecesPerPkgVal =
    b.pieces_per_packaging !== undefined &&
    b.pieces_per_packaging !== "" &&
    b.pieces_per_packaging !== null
      ? Number(b.pieces_per_packaging)
      : null;
  const openingStockVal =
    b.opening_stock !== undefined && b.opening_stock !== "" && b.opening_stock !== null
      ? Number(b.opening_stock)
      : 0;
  const adcVal =
    b.avg_daily_consumption !== undefined &&
    b.avg_daily_consumption !== "" &&
    b.avg_daily_consumption !== null
      ? Number(b.avg_daily_consumption)
      : 0;
  const leadTimeVal =
    b.lead_time_days !== undefined && b.lead_time_days !== "" && b.lead_time_days !== null
      ? Number(b.lead_time_days)
      : 7;
  const safetyFactorVal =
    b.safety_factor !== undefined && b.safety_factor !== "" && b.safety_factor !== null
      ? Number(b.safety_factor)
      : 1;
  const stdOrderQtyVal =
    b.standard_order_qty !== undefined &&
    b.standard_order_qty !== "" &&
    b.standard_order_qty !== null
      ? Number(b.standard_order_qty)
      : null;
  const bookedQtyVal =
    b.booked_qty !== undefined && b.booked_qty !== "" && b.booked_qty !== null
      ? Number(b.booked_qty)
      : 0;

  await pool.execute(
    `INSERT INTO purchase_items (
      id, item_code, group_name, sub_group_name, material_name, size, description, alias_code, stock_unit,
      packaging_unit, pieces_per_packaging, billing_unit,
      rack_almirah, store_location, purchase_type, hsn, gst_percent, price,
      purchase_price, purchase_currency, selling_price, selling_currency,
      iron_type, image_url,
      opening_stock, avg_daily_consumption, lead_time_days, safety_factor, standard_order_qty, booked_qty
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      itemCode,
      String(b.group_name || "").trim() || null,
      String(b.sub_group_name || "").trim() || null,
      materialName,
      String(b.size || "").trim() || null,
      String(b.description || "").trim() || null,
      String(b.alias_code || "").trim() || null,
      String(b.stock_unit || "").trim() || null,
      String(b.packaging_unit || "").trim() || null,
      Number.isFinite(piecesPerPkgVal as number) ? piecesPerPkgVal : null,
      String(b.billing_unit || "").trim() || null,
      String(b.rack_almirah || "").trim() || null,
      String(b.store_location || "").trim() || null,
      String(b.purchase_type || "").trim() || null,
      String(b.hsn || "").trim() || null,
      Number.isFinite(gstVal as number) ? gstVal : null,
      Number.isFinite(priceVal as number) ? priceVal : null,
      Number.isFinite(purchasePriceVal as number) ? purchasePriceVal : null,
      String(b.purchase_currency || "").trim() || null,
      Number.isFinite(sellingPriceVal as number) ? sellingPriceVal : null,
      String(b.selling_currency || "").trim() || null,
      String(b.iron_type || "").trim() || null,
      String(b.image_url || "").trim() || null,
      Number.isFinite(openingStockVal) ? openingStockVal : 0,
      Number.isFinite(adcVal) ? adcVal : 0,
      Number.isFinite(leadTimeVal) ? leadTimeVal : 7,
      Number.isFinite(safetyFactorVal) ? safetyFactorVal : 1,
      Number.isFinite(stdOrderQtyVal as number) ? stdOrderQtyVal : null,
      Number.isFinite(bookedQtyVal) ? bookedQtyVal : 0,
    ]
  );

  const [saved] = await pool.query<any[]>(
    `SELECT * FROM purchase_items WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({ success: true, data: saved?.[0] || null });
});

// PUT /api/v1/purchase/items/:id
router.put("/items/:id", async (req: Request, res: Response) => {
  await ensurePurchaseTables();
  const id = String(req.params.id || "").trim();
  const b = req.body || {};
  const materialName = String(b.material_name || b.materialName || "").trim();
  if (!materialName) {
    return res.status(400).json({
      success: false,
      error: { message: "Material Name is required." },
    });
  }

  const gstVal =
    b.gst_percent !== undefined && b.gst_percent !== "" && b.gst_percent !== null
      ? Number(b.gst_percent)
      : null;
  const purchasePriceVal =
    b.purchase_price !== undefined && b.purchase_price !== "" && b.purchase_price !== null
      ? Number(b.purchase_price)
      : b.price !== undefined && b.price !== "" && b.price !== null
      ? Number(b.price)
      : null;
  const sellingPriceVal =
    b.selling_price !== undefined && b.selling_price !== "" && b.selling_price !== null
      ? Number(b.selling_price)
      : null;
  const priceVal = purchasePriceVal;
  const piecesPerPkgVal =
    b.pieces_per_packaging !== undefined &&
    b.pieces_per_packaging !== "" &&
    b.pieces_per_packaging !== null
      ? Number(b.pieces_per_packaging)
      : null;

  const hasOpening = b.opening_stock !== undefined;
  const openingStockVal =
    b.opening_stock !== undefined && b.opening_stock !== "" && b.opening_stock !== null
      ? Number(b.opening_stock)
      : 0;
  const hasAdc = b.avg_daily_consumption !== undefined;
  const adcVal =
    b.avg_daily_consumption !== undefined &&
    b.avg_daily_consumption !== "" &&
    b.avg_daily_consumption !== null
      ? Number(b.avg_daily_consumption)
      : 0;
  const hasLeadTime = b.lead_time_days !== undefined;
  const leadTimeVal =
    b.lead_time_days !== undefined && b.lead_time_days !== "" && b.lead_time_days !== null
      ? Number(b.lead_time_days)
      : 7;
  const hasSafety = b.safety_factor !== undefined;
  const safetyFactorVal =
    b.safety_factor !== undefined && b.safety_factor !== "" && b.safety_factor !== null
      ? Number(b.safety_factor)
      : 1;
  const hasStdOrder = b.standard_order_qty !== undefined;
  const stdOrderQtyVal =
    b.standard_order_qty !== undefined &&
    b.standard_order_qty !== "" &&
    b.standard_order_qty !== null
      ? Number(b.standard_order_qty)
      : null;
  const hasBooked = b.booked_qty !== undefined;
  const bookedQtyVal =
    b.booked_qty !== undefined && b.booked_qty !== "" && b.booked_qty !== null
      ? Number(b.booked_qty)
      : 0;

  await pool.execute(
    `UPDATE purchase_items SET
      item_code = ?,
      group_name = ?,
      sub_group_name = ?,
      material_name = ?,
      size = ?,
      description = ?,
      alias_code = ?,
      stock_unit = ?,
      packaging_unit = ?,
      pieces_per_packaging = ?,
      billing_unit = ?,
      rack_almirah = ?,
      store_location = ?,
      purchase_type = ?,
      hsn = ?,
      gst_percent = ?,
      price = ?,
      purchase_price = ?,
      purchase_currency = ?,
      selling_price = ?,
      selling_currency = ?,
      iron_type = ?,
      image_url = ?,
      opening_stock = IF(? = 1, ?, opening_stock),
      avg_daily_consumption = IF(? = 1, ?, avg_daily_consumption),
      lead_time_days = IF(? = 1, ?, lead_time_days),
      safety_factor = IF(? = 1, ?, safety_factor),
      standard_order_qty = IF(? = 1, ?, standard_order_qty),
      booked_qty = IF(? = 1, ?, booked_qty),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?`,
    [
      String(b.item_code || b.itemCode || "").trim() || null,
      String(b.group_name || "").trim() || null,
      String(b.sub_group_name || "").trim() || null,
      materialName,
      String(b.size || "").trim() || null,
      String(b.description || "").trim() || null,
      String(b.alias_code || "").trim() || null,
      String(b.stock_unit || "").trim() || null,
      String(b.packaging_unit || "").trim() || null,
      Number.isFinite(piecesPerPkgVal as number) ? piecesPerPkgVal : null,
      String(b.billing_unit || "").trim() || null,
      String(b.rack_almirah || "").trim() || null,
      String(b.store_location || "").trim() || null,
      String(b.purchase_type || "").trim() || null,
      String(b.hsn || "").trim() || null,
      Number.isFinite(gstVal as number) ? gstVal : null,
      Number.isFinite(priceVal as number) ? priceVal : null,
      Number.isFinite(purchasePriceVal as number) ? purchasePriceVal : null,
      String(b.purchase_currency || "").trim() || null,
      Number.isFinite(sellingPriceVal as number) ? sellingPriceVal : null,
      String(b.selling_currency || "").trim() || null,
      String(b.iron_type || "").trim() || null,
      String(b.image_url || "").trim() || null,
      hasOpening ? 1 : 0,
      Number.isFinite(openingStockVal) ? openingStockVal : 0,
      hasAdc ? 1 : 0,
      Number.isFinite(adcVal) ? adcVal : 0,
      hasLeadTime ? 1 : 0,
      Number.isFinite(leadTimeVal) ? leadTimeVal : 7,
      hasSafety ? 1 : 0,
      Number.isFinite(safetyFactorVal) ? safetyFactorVal : 1,
      hasStdOrder ? 1 : 0,
      Number.isFinite(stdOrderQtyVal as number) ? stdOrderQtyVal : null,
      hasBooked ? 1 : 0,
      Number.isFinite(bookedQtyVal) ? bookedQtyVal : 0,
      id,
    ]
  );

  const [saved] = await pool.query<any[]>(
    `SELECT * FROM purchase_items WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({ success: true, data: saved?.[0] || null });
});

// PATCH /api/v1/purchase/items/:id/workflow (authorize -> approve)
router.patch("/items/:id/workflow", async (req: AuthenticatedRequest, res: Response) => {
  await ensurePurchaseTables();
  const id = String(req.params.id || "").trim();
  const action = String(req.body?.action || "").trim().toLowerCase();
  const actor = String(req.user?.email || req.user?.sub || "").trim() || null;

  if (action !== "authorize" && action !== "approve") {
    return res.status(400).json({
      success: false,
      error: { message: "Action must be 'authorize' or 'approve'." },
    });
  }

  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_items WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!rows || rows.length === 0) {
    return res.status(404).json({
      success: false,
      error: { message: "Item not found." },
    });
  }

  const item = rows[0];
  if (action === "authorize") {
    await pool.execute(
      `UPDATE purchase_items
       SET is_authorized = 1, authorized_at = CURRENT_TIMESTAMP, authorized_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [actor, id]
    );
  } else {
    if (!Number(item.is_authorized)) {
      return res.status(400).json({
        success: false,
        error: { message: "Item must be authorized before it can be approved." },
      });
    }
    await pool.execute(
      `UPDATE purchase_items
       SET is_approved = 1, approved_at = CURRENT_TIMESTAMP, approved_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [actor, id]
    );
  }

  const [saved] = await pool.query<any[]>(
    `SELECT * FROM purchase_items WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({ success: true, data: saved?.[0] || null });
});

// DELETE /api/v1/purchase/items/:id
router.delete("/items/:id", async (req: Request, res: Response) => {
  await ensurePurchaseTables();
  const id = String(req.params.id || "").trim();
  await pool.execute(`DELETE FROM purchase_items WHERE id = ?`, [id]);
  return res.json({ success: true, data: { deleted: true } });
});

// GET /api/v1/purchase/lookups
router.get("/lookups", async (_req: Request, res: Response) => {
  await ensurePurchaseTables();
  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_item_lookups ORDER BY name ASC`
  );
  return res.json({ success: true, data: rows || [] });
});

// POST /api/v1/purchase/lookups
router.post("/lookups", async (req: Request, res: Response) => {
  await ensurePurchaseTables();
  const category = String(req.body?.category || "").trim();
  const name = String(req.body?.name || "").trim();
  const parentName = String(req.body?.parent_name || req.body?.parentName || "").trim() || null;
  const code = String(req.body?.code || "").trim() || null;
  const location = String(req.body?.location || "").trim() || null;
  const inCharge = String(req.body?.in_charge || req.body?.inCharge || "").trim() || null;
  const description = String(req.body?.description || "").trim() || null;
  const department = String(req.body?.department || "").trim() || null;
  const processName = String(req.body?.process_name || req.body?.processName || "").trim() || null;
  const metaJson =
    req.body?.meta_json !== undefined
      ? typeof req.body.meta_json === "string"
        ? req.body.meta_json
        : JSON.stringify(req.body.meta_json)
      : null;

  if (!category || !name) {
    return res.status(400).json({
      success: false,
      error: { message: "Category and name are required." },
    });
  }

  const [existing] = await pool.query<any[]>(
    `SELECT * FROM purchase_item_lookups WHERE category = ? AND LOWER(name) = LOWER(?) AND (parent_name <=> ?) LIMIT 1`,
    [category, name, parentName]
  );
  if (existing && existing.length > 0) {
    return res.json({ success: true, data: existing[0] });
  }

  const id = uuid();
  await pool.execute(
    `INSERT INTO purchase_item_lookups (id, category, name, parent_name, code, location, in_charge, description, department, process_name, meta_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, category, name, parentName, code, location, inCharge, description, department, processName, metaJson]
  );
  const [saved] = await pool.query<any[]>(
    `SELECT * FROM purchase_item_lookups WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({ success: true, data: saved?.[0] || null });
});

// PUT /api/v1/purchase/lookups/:id
router.put("/lookups/:id", async (req: Request, res: Response) => {
  await ensurePurchaseTables();
  const id = String(req.params.id || "").trim();
  const name = String(req.body?.name || "").trim();
  const parentName = String(req.body?.parent_name || req.body?.parentName || "").trim() || null;
  const code = String(req.body?.code || "").trim() || null;
  const location = String(req.body?.location || "").trim() || null;
  const inCharge = String(req.body?.in_charge || req.body?.inCharge || "").trim() || null;
  const description = String(req.body?.description || "").trim() || null;
  const department = String(req.body?.department || "").trim() || null;
  const processName = String(req.body?.process_name || req.body?.processName || "").trim() || null;
  const metaJson =
    req.body?.meta_json !== undefined
      ? typeof req.body.meta_json === "string"
        ? req.body.meta_json
        : JSON.stringify(req.body.meta_json)
      : null;

  if (!name) {
    return res.status(400).json({
      success: false,
      error: { message: "Name is required." },
    });
  }

  await pool.execute(
    `UPDATE purchase_item_lookups
     SET name = ?, parent_name = ?, code = ?, location = ?, in_charge = ?, description = ?, department = ?, process_name = ?, meta_json = ?
     WHERE id = ?`,
    [name, parentName, code, location, inCharge, description, department, processName, metaJson, id]
  );
  const [saved] = await pool.query<any[]>(
    `SELECT * FROM purchase_item_lookups WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({ success: true, data: saved?.[0] || null });
});

// PATCH /api/v1/purchase/lookups/:id/approval
router.patch("/lookups/:id/approval", async (req: Request, res: Response) => {
  await ensurePurchaseTables();
  const id = String(req.params.id || "").trim();
  const raw = String(req.body?.status || "").trim();
  const status =
    raw === "Approved" || raw === "Not Approved" ? raw : "Pending";

  await pool.execute(
    `UPDATE purchase_item_lookups SET approval_status = ? WHERE id = ?`,
    [status, id]
  );
  const [saved] = await pool.query<any[]>(
    `SELECT * FROM purchase_item_lookups WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({ success: true, data: saved?.[0] || null });
});

// DELETE /api/v1/purchase/lookups/:id
router.delete("/lookups/:id", async (req: Request, res: Response) => {
  await ensurePurchaseTables();
  const id = String(req.params.id || "").trim();
  await pool.execute(`DELETE FROM purchase_item_lookups WHERE id = ?`, [id]);
  return res.json({ success: true, data: { deleted: true } });
});

// ========================
// Production -> PPIC -> BOM
// ========================
let bomTableEnsured = false;

async function ensureBomTable() {
  if (bomTableEnsured) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS production_boms (
      id VARCHAR(64) PRIMARY KEY,
      product_code VARCHAR(150) NOT NULL,
      alias_code VARCHAR(150) DEFAULT NULL,
      category VARCHAR(150) DEFAULT NULL,
      p_shape VARCHAR(150) DEFAULT NULL,
      product_name VARCHAR(255) NOT NULL,
      buyer_sku VARCHAR(150) DEFAULT NULL,
      chief_materials_json LONGTEXT DEFAULT NULL,
      processes_json LONGTEXT DEFAULT NULL,
      process_materials_json LONGTEXT DEFAULT NULL,
      packing_details_json LONGTEXT DEFAULT NULL,
      created_by VARCHAR(150) DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_bom_product_code (product_code)
    )
  `);
  bomTableEnsured = true;
}

function mapBomRow(r: any) {
  const parseArr = (raw: any) => {
    try {
      const parsed = JSON.parse(raw || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  return {
    id: String(r.id),
    productCode: String(r.product_code || ""),
    aliasCode: String(r.alias_code || ""),
    category: String(r.category || ""),
    pShape: String(r.p_shape || ""),
    productName: String(r.product_name || ""),
    buyerSku: String(r.buyer_sku || ""),
    chiefMaterials: parseArr(r.chief_materials_json),
    processes: parseArr(r.processes_json),
    processMaterials: parseArr(r.process_materials_json),
    packingDetails: parseArr(r.packing_details_json),
    createdBy: r.created_by ? String(r.created_by) : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// GET /api/v1/purchase/boms
router.get("/boms", async (_req: Request, res: Response) => {
  await ensureBomTable();
  const [rows] = await pool.query<any[]>(
    `SELECT * FROM production_boms ORDER BY updated_at DESC`
  );
  return res.json({ success: true, data: (rows || []).map(mapBomRow) });
});

// POST /api/v1/purchase/boms
router.post("/boms", async (req: AuthenticatedRequest, res: Response) => {
  await ensureBomTable();
  const b = req.body || {};
  const productCode = String(b.productCode || "").trim();
  const productName = String(b.productName || "").trim();
  if (!productCode || !productName) {
    return res.status(400).json({
      success: false,
      error: { message: "Product Code and Product Name are required." },
    });
  }

  const id = String(b.id || "").trim() || uuid();
  const actor = String(req.user?.email || req.user?.sub || "").trim() || null;

  await pool.execute(
    `INSERT INTO production_boms (
      id, product_code, alias_code, category, p_shape, product_name, buyer_sku,
      chief_materials_json, processes_json, process_materials_json, packing_details_json, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      product_code = VALUES(product_code),
      alias_code = VALUES(alias_code),
      category = VALUES(category),
      p_shape = VALUES(p_shape),
      product_name = VALUES(product_name),
      buyer_sku = VALUES(buyer_sku),
      chief_materials_json = VALUES(chief_materials_json),
      processes_json = VALUES(processes_json),
      process_materials_json = VALUES(process_materials_json),
      packing_details_json = VALUES(packing_details_json),
      updated_at = CURRENT_TIMESTAMP`,
    [
      id,
      productCode,
      String(b.aliasCode || "").trim() || null,
      String(b.category || "").trim() || null,
      String(b.pShape || "").trim() || null,
      productName,
      String(b.buyerSku || "").trim() || null,
      JSON.stringify(Array.isArray(b.chiefMaterials) ? b.chiefMaterials : []),
      JSON.stringify(Array.isArray(b.processes) ? b.processes : []),
      JSON.stringify(Array.isArray(b.processMaterials) ? b.processMaterials : []),
      JSON.stringify(Array.isArray(b.packingDetails) ? b.packingDetails : []),
      actor,
    ]
  );

  const [saved] = await pool.query<any[]>(
    `SELECT * FROM production_boms WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({ success: true, data: saved?.[0] ? mapBomRow(saved[0]) : null });
});

// DELETE /api/v1/purchase/boms/:id
router.delete("/boms/:id", async (req: Request, res: Response) => {
  await ensureBomTable();
  const id = String(req.params.id || "").trim();
  await pool.execute(`DELETE FROM production_boms WHERE id = ?`, [id]);
  return res.json({ success: true, data: { deleted: true } });
});

// ========================
// Unique Serialized Barcodes (One-Time Scan -> Auto-Update Inventory Stock)
// ========================
let barcodeTableEnsured = false;

async function ensureBarcodeTable() {
  if (barcodeTableEnsured) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS purchase_item_barcodes (
      barcode_uid VARCHAR(80) PRIMARY KEY,
      item_id VARCHAR(64) NOT NULL,
      item_code VARCHAR(100) DEFAULT NULL,
      material_name VARCHAR(255) NOT NULL,
      is_scanned TINYINT(1) NOT NULL DEFAULT 0,
      scanned_at DATETIME DEFAULT NULL,
      scanned_by VARCHAR(150) DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_barcode_item_id (item_id),
      INDEX idx_barcode_scanned (is_scanned)
    )
  `);
  barcodeTableEnsured = true;
}

function randomAlphaNum(len = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

// POST /api/v1/purchase/barcodes/generate
router.post("/barcodes/generate", async (req: Request, res: Response) => {
  await ensurePurchaseTables();
  await ensureBarcodeTable();

  const itemId = String(req.body?.itemId || "").trim();
  const count = Math.max(1, Math.min(200, Number(req.body?.count) || 1));

  if (!itemId) {
    return res.status(400).json({
      success: false,
      error: { message: "itemId is required." },
    });
  }

  const [items] = await pool.query<any[]>(
    `SELECT * FROM purchase_items WHERE id = ? LIMIT 1`,
    [itemId]
  );
  if (!items || items.length === 0) {
    return res.status(404).json({
      success: false,
      error: { message: "Item not found." },
    });
  }

  const item = items[0];
  const prefix = String(item.item_code || "ITEM").trim().replace(/[^A-Za-z0-9]/g, "") || "ITEM";
  const generated: string[] = [];

  for (let i = 0; i < count; i++) {
    let uid = "";
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = `${prefix}-${randomAlphaNum(6)}`;
      try {
        await pool.execute(
          `INSERT INTO purchase_item_barcodes (barcode_uid, item_id, item_code, material_name, is_scanned)
           VALUES (?, ?, ?, ?, 0)`,
          [candidate, item.id, item.item_code || null, item.material_name]
        );
        uid = candidate;
        break;
      } catch (err: any) {
        if (err?.errno !== 1062) throw err; // retry only on duplicate PK
      }
    }
    if (uid) generated.push(uid);
  }

  return res.json({
    success: true,
    data: {
      itemId: item.id,
      itemCode: item.item_code,
      materialName: item.material_name,
      barcodes: generated,
    },
  });
});

// POST /api/v1/purchase/barcodes/scan (One-time scan: blocks duplicate scans & auto-adds to Inventory)
router.post("/barcodes/scan", async (req: AuthenticatedRequest, res: Response) => {
  await ensurePurchaseTables();
  await ensureBarcodeTable();

  const barcodeUid = String(req.body?.barcodeUid || req.body?.code || "").trim().toUpperCase();
  if (!barcodeUid) {
    return res.status(400).json({
      success: false,
      error: { message: "Barcode ID is required." },
    });
  }

  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_item_barcodes WHERE UPPER(barcode_uid) = ? LIMIT 1`,
    [barcodeUid]
  );

  if (!rows || rows.length === 0) {
    return res.status(404).json({
      success: false,
      error: { message: `Invalid Barcode "${barcodeUid}". Please generate a valid unique barcode from List of Items.` },
    });
  }

  const rec = rows[0];
  if (Number(rec.is_scanned) === 1) {
    const when = rec.scanned_at ? new Date(rec.scanned_at).toLocaleString() : "earlier";
    return res.status(409).json({
      success: false,
      alreadyScanned: true,
      error: {
        message: `Duplicate Scan Blocked! Barcode "${rec.barcode_uid}" was already scanned (${when}). Cannot scan twice.`,
      },
    });
  }

  const [items] = await pool.query<any[]>(
    `SELECT * FROM purchase_items WHERE id = ? LIMIT 1`,
    [rec.item_id]
  );
  if (!items || items.length === 0) {
    return res.status(404).json({
      success: false,
      error: { message: "Linked item no longer exists in Item Creation." },
    });
  }

  const item = items[0];
  const actor = String(req.user?.email || req.user?.sub || "").trim() || null;

  // Atomically mark barcode as scanned (prevents race-condition double scans)
  const [upd]: any = await pool.execute(
    `UPDATE purchase_item_barcodes
     SET is_scanned = 1, scanned_at = CURRENT_TIMESTAMP, scanned_by = ?
     WHERE barcode_uid = ? AND is_scanned = 0`,
    [actor, rec.barcode_uid]
  );

  if (!upd || upd.affectedRows === 0) {
    return res.status(409).json({
      success: false,
      alreadyScanned: true,
      error: {
        message: `Duplicate Scan Blocked! Barcode "${rec.barcode_uid}" has already been scanned.`,
      },
    });
  }

  // Ensure material_inwards has item_code and store_name columns, then auto-insert Approved stock entry
  for (const colStmt of [
    `ALTER TABLE material_inwards ADD COLUMN item_code VARCHAR(120) NULL`,
    `ALTER TABLE material_inwards ADD COLUMN store_name VARCHAR(150) NULL`,
  ]) {
    try {
      await pool.execute(colStmt);
    } catch (err: any) {
      if (err?.errno !== 1060 && err?.code !== "ER_DUP_FIELDNAME") {
        // ignore if already exists
      }
    }
  }

  const addedUnit = String(item.packaging_unit || item.stock_unit || "Pcs").trim();
  const addedQty = 1;
  const inwardId = uuid();
  const inwardNo = `BAR-${rec.barcode_uid}`;

  await pool.execute(
    `INSERT INTO material_inwards (
      id, inward_no, store_name, item_code, inward_date, supplier_name,
      material_name, quantity_received, uom, remarks, photo_url, status
    ) VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, 'Approved')`,
    [
      inwardId,
      inwardNo,
      item.store_location || null,
      item.item_code || null,
      "Barcode Auto-Scan",
      item.material_name,
      addedQty,
      addedUnit,
      `Unique Barcode Scanned: ${rec.barcode_uid}`,
      item.image_url || null,
    ]
  );

  const ppp = Number(item.pieces_per_packaging) || 0;
  const baseQtyAdded =
    item.packaging_unit && ppp > 0 ? addedQty * ppp : addedQty;
  const baseUnit = String(item.stock_unit || addedUnit).trim();

  return res.json({
    success: true,
    data: {
      barcodeUid: rec.barcode_uid,
      itemId: item.id,
      itemCode: item.item_code,
      materialName: item.material_name,
      addedQty,
      addedUnit,
      baseQtyAdded,
      baseUnit,
    },
  });
});

// ============================================================
// PPIC JOB ORDERS (Laxmi Ideal Interiors Job Order Voucher)
// ============================================================
let jobOrdersTableEnsured = false;

async function ensureJobOrdersTable() {
  if (jobOrdersTableEnsured) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS production_job_orders (
      id VARCHAR(191) PRIMARY KEY,
      job_no VARCHAR(120) NOT NULL,
      job_date VARCHAR(40) NULL,
      delivery_date VARCHAR(40) NULL,
      contractor_name VARCHAR(255) NULL,
      contractor_address TEXT NULL,
      batch_no VARCHAR(120) NULL,
      contact_no VARCHAR(120) NULL,
      alias_code VARCHAR(255) NULL,
      description VARCHAR(500) NULL,
      size VARCHAR(255) NULL,
      cbm VARCHAR(120) NULL,
      finish VARCHAR(255) NULL,
      job_qty DECIMAL(14,2) DEFAULT 0,
      process_name VARCHAR(255) NULL,
      product_image LONGTEXT NULL,
      floor_manager VARCHAR(255) NULL,
      supervisor VARCHAR(255) NULL,
      delivery_address VARCHAR(255) NULL,
      items_json LONGTEXT NULL,
      remarks TEXT NULL,
      sub_total DECIMAL(14,2) DEFAULT 0,
      grand_total DECIMAL(14,2) DEFAULT 0,
      created_by VARCHAR(180) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  try {
    await pool.execute(`ALTER TABLE production_job_orders MODIFY COLUMN id VARCHAR(191) NOT NULL`);
  } catch (err: any) {
    console.error("Failed to widen production_job_orders.id:", err?.message || err);
  }
  jobOrdersTableEnsured = true;
}

function mapJobOrderRow(r: any) {
  let items: any[] = [];
  try {
    items = r.items_json ? JSON.parse(r.items_json) : [];
  } catch {
    items = [];
  }
  return {
    id: r.id,
    jobNo: r.job_no || "",
    jobDate: r.job_date || "",
    deliveryDate: r.delivery_date || "",
    contractorName: r.contractor_name || "",
    contractorAddress: r.contractor_address || "",
    batchNo: r.batch_no || "",
    contactNo: r.contact_no || "",
    aliasCode: r.alias_code || "",
    description: r.description || "",
    size: r.size || "",
    cbm: r.cbm || "",
    finish: r.finish || "",
    jobQty: Number(r.job_qty) || 0,
    processName: r.process_name || "",
    productImage: r.product_image || "",
    floorManager: r.floor_manager || "",
    supervisor: r.supervisor || "",
    deliveryAddress: r.delivery_address || "",
    items: Array.isArray(items) ? items : [],
    remarks: r.remarks || "",
    subTotal: Number(r.sub_total) || 0,
    grandTotal: Number(r.grand_total) || 0,
    createdBy: r.created_by || "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// GET /api/v1/purchase/job-orders
router.get("/job-orders", async (_req: AuthenticatedRequest, res: Response) => {
  await ensureJobOrdersTable();
  const [rows] = await pool.query<any[]>(
    `SELECT * FROM production_job_orders ORDER BY created_at DESC`
  );
  return res.json({
    success: true,
    data: (rows || []).map(mapJobOrderRow),
  });
});

// POST /api/v1/purchase/job-orders (create or update)
router.post("/job-orders", async (req: AuthenticatedRequest, res: Response) => {
  await ensureJobOrdersTable();
  const b = req.body || {};
  const id = String(b.id || "").trim() || uuid();
  let jobNo = String(b.jobNo || "").trim();

  if (b.keepExistingJobNo && id) {
    const [existingRows] = await pool.query<any[]>(
      `SELECT job_no FROM production_job_orders WHERE id = ? LIMIT 1`,
      [id]
    );
    if (existingRows && existingRows[0]?.job_no) {
      jobNo = String(existingRows[0].job_no).trim();
    }
  }

  if (!jobNo) {
    const [cntRows] = await pool.query<any[]>(
      `SELECT COUNT(*) AS cnt FROM production_job_orders`
    );
    const nextSeq = Number(cntRows?.[0]?.cnt || 0) + 1;
    const now = new Date();
    const y = now.getFullYear() % 100;
    const fyStart = now.getMonth() >= 3 ? y : y - 1;
    const fyEnd = (fyStart + 1) % 100;
    const fy = `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;
    jobNo = `JW/${fy}/${String(nextSeq).padStart(4, "0")}`;
  }

  const itemsArr = Array.isArray(b.items) ? b.items : [];
  const computedTotal = itemsArr.reduce((acc: number, row: any) => {
    const qty = Number(row.qty) || 0;
    const rate = Number(row.rate) || 0;
    return acc + qty * rate;
  }, 0);
  const subTotal = Number.isFinite(Number(b.subTotal)) ? Number(b.subTotal) : computedTotal;
  const grandTotal = Number.isFinite(Number(b.grandTotal)) ? Number(b.grandTotal) : subTotal;
  const actor = String(req.user?.email || req.user?.sub || "").trim() || null;

  await pool.execute(
    `INSERT INTO production_job_orders (
      id, job_no, job_date, delivery_date, contractor_name, contractor_address,
      batch_no, contact_no, alias_code, description, size, cbm, finish,
      job_qty, process_name, product_image, floor_manager, supervisor,
      delivery_address, items_json, remarks, sub_total, grand_total, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      job_no = VALUES(job_no),
      job_date = VALUES(job_date),
      delivery_date = VALUES(delivery_date),
      contractor_name = VALUES(contractor_name),
      contractor_address = VALUES(contractor_address),
      batch_no = VALUES(batch_no),
      contact_no = VALUES(contact_no),
      alias_code = VALUES(alias_code),
      description = VALUES(description),
      size = VALUES(size),
      cbm = VALUES(cbm),
      finish = VALUES(finish),
      job_qty = VALUES(job_qty),
      process_name = VALUES(process_name),
      product_image = VALUES(product_image),
      floor_manager = VALUES(floor_manager),
      supervisor = VALUES(supervisor),
      delivery_address = VALUES(delivery_address),
      items_json = VALUES(items_json),
      remarks = VALUES(remarks),
      sub_total = VALUES(sub_total),
      grand_total = VALUES(grand_total)`,
    [
      id,
      jobNo,
      String(b.jobDate || "").trim() || null,
      String(b.deliveryDate || "").trim() || null,
      String(b.contractorName || "").trim() || null,
      String(b.contractorAddress || "").trim() || null,
      String(b.batchNo || "").trim() || null,
      String(b.contactNo || "").trim() || null,
      String(b.aliasCode || "").trim() || null,
      String(b.description || "").trim() || null,
      String(b.size || "").trim() || null,
      String(b.cbm || "").trim() || null,
      String(b.finish || "").trim() || null,
      Number(b.jobQty) || 0,
      String(b.processName || "").trim() || null,
      b.productImage || null,
      String(b.floorManager || "").trim() || null,
      String(b.supervisor || "").trim() || null,
      String(b.deliveryAddress || "").trim() || null,
      JSON.stringify(itemsArr),
      String(b.remarks || "").trim() || null,
      subTotal,
      grandTotal,
      actor,
    ]
  );

  const [savedRows] = await pool.query<any[]>(
    `SELECT * FROM production_job_orders WHERE id = ? LIMIT 1`,
    [id]
  );

  return res.json({
    success: true,
    data: savedRows && savedRows[0] ? mapJobOrderRow(savedRows[0]) : { id, jobNo },
  });
});

// DELETE /api/v1/purchase/job-orders/:id
router.delete("/job-orders/:id", async (req: AuthenticatedRequest, res: Response) => {
  await ensureJobOrdersTable();
  const { id } = req.params;
  await pool.execute(`DELETE FROM production_job_orders WHERE id = ?`, [id]);
  return res.json({ success: true });
});

// ============================================================
// PURCHASE INDENT REQUESTS
// ============================================================
let indentsTableEnsured = false;

async function ensureIndentsTable() {
  if (indentsTableEnsured) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS purchase_indents (
      id VARCHAR(191) PRIMARY KEY,
      indent_no VARCHAR(120) NOT NULL,
      indent_date VARCHAR(40) NULL,
      required_by VARCHAR(40) NULL,
      department VARCHAR(255) NULL,
      project_job_no VARCHAR(255) NULL,
      purposes_json TEXT NULL,
      purpose_other VARCHAR(255) NULL,
      priority VARCHAR(40) NULL,
      items_json LONGTEXT NULL,
      remarks TEXT NULL,
      requested_by_name VARCHAR(255) NULL,
      requested_by_designation VARCHAR(255) NULL,
      requested_by_signature VARCHAR(255) NULL,
      dept_head_name VARCHAR(255) NULL,
      dept_head_designation VARCHAR(255) NULL,
      dept_head_signature VARCHAR(255) NULL,
      approval_status VARCHAR(40) NULL,
      approval_signature VARCHAR(255) NULL,
      approval_date VARCHAR(40) NULL,
      po_created TINYINT(1) NOT NULL DEFAULT 0,
      po_no VARCHAR(120) NULL,
      po_created_at DATETIME NULL,
      created_by VARCHAR(180) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  for (const sql of [
    `ALTER TABLE purchase_indents ADD COLUMN po_created TINYINT(1) NOT NULL DEFAULT 0`,
    `ALTER TABLE purchase_indents ADD COLUMN po_no VARCHAR(120) NULL`,
    `ALTER TABLE purchase_indents ADD COLUMN po_created_at DATETIME NULL`,
  ]) {
    try {
      await pool.execute(sql);
    } catch (err: any) {
      if (err?.errno !== 1060) {
        console.error("Failed to ensure purchase_indents column:", err?.message || err);
      }
    }
  }
  indentsTableEnsured = true;
}

function mapIndentRow(r: any) {
  let purposes: string[] = [];
  let items: any[] = [];
  try {
    purposes = r.purposes_json ? JSON.parse(r.purposes_json) : [];
  } catch {
    purposes = [];
  }
  try {
    items = r.items_json ? JSON.parse(r.items_json) : [];
  } catch {
    items = [];
  }
  return {
    id: r.id,
    indentNo: r.indent_no || "",
    indentDate: r.indent_date || "",
    requiredBy: r.required_by || "",
    department: r.department || "",
    projectJobNo: r.project_job_no || "",
    purposes: Array.isArray(purposes) ? purposes : [],
    purposeOther: r.purpose_other || "",
    priority: r.priority || "Normal",
    items: Array.isArray(items) ? items : [],
    remarks: r.remarks || "",
    requestedByName: r.requested_by_name || "",
    requestedByDesignation: r.requested_by_designation || "",
    requestedBySignature: r.requested_by_signature || "",
    deptHeadName: r.dept_head_name || "",
    deptHeadDesignation: r.dept_head_designation || "",
    deptHeadSignature: r.dept_head_signature || "",
    approvalStatus: r.approval_status || "",
    approvalSignature: r.approval_signature || "",
    approvalDate: r.approval_date || "",
    poCreated: Boolean(Number(r.po_created)),
    poNo: r.po_no || "",
    poCreatedAt: r.po_created_at || null,
    createdBy: r.created_by || "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// GET /api/v1/purchase/indents
router.get("/indents", async (_req: AuthenticatedRequest, res: Response) => {
  await ensureIndentsTable();
  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_indents ORDER BY created_at DESC`
  );
  return res.json({
    success: true,
    data: (rows || []).map(mapIndentRow),
  });
});

// POST /api/v1/purchase/indents (create or update)
router.post("/indents", async (req: AuthenticatedRequest, res: Response) => {
  await ensureIndentsTable();
  const b = req.body || {};
  const id = String(b.id || "").trim() || uuid();
  let indentNo = String(b.indentNo || "").trim();

  if (!indentNo) {
    const [cntRows] = await pool.query<any[]>(
      `SELECT COUNT(*) AS cnt FROM purchase_indents`
    );
    const nextSeq = Number(cntRows?.[0]?.cnt || 0) + 1;
    const now = new Date();
    const y = now.getFullYear() % 100;
    const fyStart = now.getMonth() >= 3 ? y : y - 1;
    const fyEnd = (fyStart + 1) % 100;
    const fy = `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;
    indentNo = `IND/${fy}/${String(nextSeq).padStart(4, "0")}`;
  }

  const purposesArr = Array.isArray(b.purposes) ? b.purposes : [];
  const itemsArr = Array.isArray(b.items) ? b.items : [];
  const actor = String(req.user?.email || req.user?.sub || "").trim() || null;

  await pool.execute(
    `INSERT INTO purchase_indents (
      id, indent_no, indent_date, required_by, department, project_job_no,
      purposes_json, purpose_other, priority, items_json, remarks,
      requested_by_name, requested_by_designation, requested_by_signature,
      dept_head_name, dept_head_designation, dept_head_signature,
      approval_status, approval_signature, approval_date, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      indent_no = VALUES(indent_no),
      indent_date = VALUES(indent_date),
      required_by = VALUES(required_by),
      department = VALUES(department),
      project_job_no = VALUES(project_job_no),
      purposes_json = VALUES(purposes_json),
      purpose_other = VALUES(purpose_other),
      priority = VALUES(priority),
      items_json = VALUES(items_json),
      remarks = VALUES(remarks),
      requested_by_name = VALUES(requested_by_name),
      requested_by_designation = VALUES(requested_by_designation),
      requested_by_signature = VALUES(requested_by_signature),
      dept_head_name = VALUES(dept_head_name),
      dept_head_designation = VALUES(dept_head_designation),
      dept_head_signature = VALUES(dept_head_signature),
      approval_status = VALUES(approval_status),
      approval_signature = VALUES(approval_signature),
      approval_date = VALUES(approval_date)`,
    [
      id,
      indentNo,
      String(b.indentDate || "").trim() || null,
      String(b.requiredBy || "").trim() || null,
      String(b.department || "").trim() || null,
      String(b.projectJobNo || "").trim() || null,
      JSON.stringify(purposesArr),
      String(b.purposeOther || "").trim() || null,
      String(b.priority || "Normal").trim() || "Normal",
      JSON.stringify(itemsArr),
      String(b.remarks || "").trim() || null,
      String(b.requestedByName || "").trim() || null,
      String(b.requestedByDesignation || "").trim() || null,
      String(b.requestedBySignature || "").trim() || null,
      String(b.deptHeadName || "").trim() || null,
      String(b.deptHeadDesignation || "").trim() || null,
      String(b.deptHeadSignature || "").trim() || null,
      String(b.approvalStatus || "").trim() || null,
      String(b.approvalSignature || "").trim() || null,
      String(b.approvalDate || "").trim() || null,
      actor,
    ]
  );

  const [savedRows] = await pool.query<any[]>(
    `SELECT * FROM purchase_indents WHERE id = ? LIMIT 1`,
    [id]
  );

  return res.json({
    success: true,
    data: savedRows && savedRows[0] ? mapIndentRow(savedRows[0]) : { id, indentNo },
  });
});

// PATCH /api/v1/purchase/indents/:id/approval
router.patch("/indents/:id/approval", async (req: AuthenticatedRequest, res: Response) => {
  await ensureIndentsTable();
  const id = String(req.params.id || "").trim();
  const rawStatus = String(req.body?.status || "").trim();
  const status =
    rawStatus === "Approved" || rawStatus === "Rejected" ? rawStatus : "";
  const actor = String(req.user?.email || req.user?.sub || "").trim() || null;
  const todayIso = new Date().toISOString().split("T")[0];

  await pool.execute(
    `UPDATE purchase_indents
     SET approval_status = ?, approval_signature = ?, approval_date = ?
     WHERE id = ?`,
    [status || null, status ? actor : null, status ? todayIso : null, id]
  );

  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_indents WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({
    success: true,
    data: rows && rows[0] ? mapIndentRow(rows[0]) : null,
  });
});

// POST /api/v1/purchase/indents/:id/create-po (locked until Approved)
router.post("/indents/:id/create-po", async (req: AuthenticatedRequest, res: Response) => {
  await ensureIndentsTable();
  const id = String(req.params.id || "").trim();

  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_indents WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!rows || rows.length === 0) {
    return res.status(404).json({
      success: false,
      error: { message: "Indent not found." },
    });
  }

  const rec = rows[0];
  if (String(rec.approval_status || "").trim() !== "Approved") {
    return res.status(400).json({
      success: false,
      error: { message: "Indent must be Approved before creating a Purchase Order." },
    });
  }

  let poNo = String(rec.po_no || "").trim();
  if (!poNo) {
    const [cntRows] = await pool.query<any[]>(
      `SELECT COUNT(*) AS cnt FROM purchase_indents WHERE po_created = 1`
    );
    const nextSeq = Number(cntRows?.[0]?.cnt || 0) + 1;
    const now = new Date();
    const y = now.getFullYear() % 100;
    const fyStart = now.getMonth() >= 3 ? y : y - 1;
    const fyEnd = (fyStart + 1) % 100;
    const fy = `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;
    poNo = `PO/${fy}/${String(nextSeq).padStart(4, "0")}`;
  }

  await pool.execute(
    `UPDATE purchase_indents
     SET po_created = 1, po_no = ?, po_created_at = COALESCE(po_created_at, CURRENT_TIMESTAMP)
     WHERE id = ?`,
    [poNo, id]
  );

  const [updated] = await pool.query<any[]>(
    `SELECT * FROM purchase_indents WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({
    success: true,
    data: updated && updated[0] ? mapIndentRow(updated[0]) : null,
  });
});

// DELETE /api/v1/purchase/indents/:id
router.delete("/indents/:id", async (req: AuthenticatedRequest, res: Response) => {
  await ensureIndentsTable();
  const { id } = req.params;
  await pool.execute(`DELETE FROM purchase_indents WHERE id = ?`, [id]);
  return res.json({ success: true });
});

// ============================================================
// PURCHASE ORDERS (PO Creation)
// ============================================================
let purchaseOrdersTableEnsured = false;

async function ensurePurchaseOrdersTable() {
  if (purchaseOrdersTableEnsured) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS purchase_orders (
      id VARCHAR(191) PRIMARY KEY,
      po_no VARCHAR(120) NOT NULL,
      indent_id VARCHAR(191) NULL,
      supplier_type VARCHAR(60) NULL,
      supplier_name VARCHAR(255) NOT NULL,
      contact_no VARCHAR(120) NULL,
      location VARCHAR(255) NULL,
      items_json LONGTEXT NULL,
      company_name VARCHAR(255) NULL,
      issue_location VARCHAR(255) NULL,
      delivery_date VARCHAR(40) NULL,
      cartage DECIMAL(14,2) DEFAULT 0,
      cartage_tax_percent DECIMAL(8,2) DEFAULT 0,
      loading_charges DECIMAL(14,2) DEFAULT 0,
      add_less_type VARCHAR(20) DEFAULT 'Add',
      add_less_amount DECIMAL(14,2) DEFAULT 0,
      grand_total DECIMAL(14,2) DEFAULT 0,
      fsc_wood VARCHAR(20) DEFAULT 'NO',
      payment_terms VARCHAR(255) NULL,
      deliver_to VARCHAR(60) DEFAULT 'Organization',
      delivery_company_name VARCHAR(255) NULL,
      delivery_location VARCHAR(255) NULL,
      remark TEXT NULL,
      made_by VARCHAR(255) NULL,
      approved_by VARCHAR(255) NULL,
      created_by VARCHAR(180) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  for (const sql of [
    `ALTER TABLE purchase_orders ADD COLUMN po_date VARCHAR(40) NULL`,
    `ALTER TABLE purchase_orders ADD COLUMN made_by VARCHAR(255) NULL`,
    `ALTER TABLE purchase_orders ADD COLUMN approved_by VARCHAR(255) NULL`,
    `ALTER TABLE purchase_orders ADD COLUMN party_details_json LONGTEXT NULL`,
    `ALTER TABLE purchase_orders ADD COLUMN is_authorized TINYINT(1) NOT NULL DEFAULT 0`,
    `ALTER TABLE purchase_orders ADD COLUMN authorized_at DATETIME NULL`,
    `ALTER TABLE purchase_orders ADD COLUMN authorized_by VARCHAR(180) NULL`,
    `ALTER TABLE purchase_orders ADD COLUMN is_approved TINYINT(1) NOT NULL DEFAULT 0`,
    `ALTER TABLE purchase_orders ADD COLUMN approved_at DATETIME NULL`,
    `ALTER TABLE purchase_orders ADD COLUMN approved_by_user VARCHAR(180) NULL`,
  ]) {
    try {
      await pool.execute(sql);
    } catch (err: any) {
      if (err?.errno !== 1060) {
        console.error("Failed to ensure purchase_orders column:", err?.message || err);
      }
    }
  }
  purchaseOrdersTableEnsured = true;
}

async function resolveActorFullName(
  req: AuthenticatedRequest,
  fallbackName?: string
): Promise<string> {
  const userId = String(req.user?.sub || "").trim();
  const email = String(req.user?.email || "").trim();
  try {
    const [rows] = await pool.query<any[]>(
      `SELECT full_name FROM users WHERE id = ? OR email = ? LIMIT 1`,
      [userId, email]
    );
    const fullName = String(rows?.[0]?.full_name || "").trim();
    if (fullName) return fullName;
  } catch {
    // Fall back below if users lookup fails
  }
  const fb = String(fallbackName || "").trim();
  if (fb) return fb;
  return email || userId;
}

async function loadUserNameByEmail(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  try {
    const [rows] = await pool.query<any[]>(`SELECT email, full_name FROM users`);
    for (const row of rows || []) {
      const email = String(row.email || "").trim().toLowerCase();
      const fullName = String(row.full_name || "").trim();
      if (email && fullName) map.set(email, fullName);
    }
  } catch {
    // Return empty map on transient failure
  }
  return map;
}

function mapPurchaseOrderRow(r: any, userNameByEmail?: Map<string, string>) {
  const toDisplayName = (val: any): string => {
    const s = String(val || "").trim();
    if (!s) return "";
    return userNameByEmail?.get(s.toLowerCase()) || s;
  };
  let items: any[] = [];
  let partyDetails: any = null;
  try {
    items = r.items_json ? JSON.parse(r.items_json) : [];
  } catch {
    items = [];
  }
  try {
    partyDetails = r.party_details_json ? JSON.parse(r.party_details_json) : null;
  } catch {
    partyDetails = null;
  }
  return {
    id: r.id,
    poNo: r.po_no || "",
    poDate: r.po_date || "",
    indentId: r.indent_id || "",
    supplierType: r.supplier_type || "Supplier",
    supplierName: r.supplier_name || "",
    contactNo: r.contact_no || "",
    location: r.location || "",
    partyDetails,
    items: Array.isArray(items) ? items : [],
    companyName: r.company_name || "LAXMI IDEAL INTERIORS",
    issueLocation: r.issue_location || "",
    deliveryDate: r.delivery_date || "",
    cartage: Number(r.cartage) || 0,
    cartageTaxPercent: Number(r.cartage_tax_percent) || 0,
    loadingCharges: Number(r.loading_charges) || 0,
    addLessType: r.add_less_type || "Add",
    addLessAmount: Number(r.add_less_amount) || 0,
    grandTotal: Number(r.grand_total) || 0,
    fscWood: r.fsc_wood || "NO",
    paymentTerms: r.payment_terms || "",
    deliverTo: r.deliver_to || "Organization",
    deliveryCompanyName: r.delivery_company_name || "LAXMI IDEAL INTERIORS",
    deliveryLocation: r.delivery_location || "",
    remark: r.remark || "",
    madeBy: toDisplayName(r.made_by) || toDisplayName(r.created_by),
    approvedBy: Number(r.is_approved)
      ? toDisplayName(r.approved_by) || toDisplayName(r.approved_by_user)
      : toDisplayName(r.approved_by),
    isAuthorized: Boolean(Number(r.is_authorized)),
    authorizedAt: r.authorized_at || null,
    authorizedBy: toDisplayName(r.authorized_by),
    isApproved: Boolean(Number(r.is_approved)),
    approvedAt: r.approved_at || null,
    approvedByUser: toDisplayName(r.approved_by_user),
    createdBy: r.created_by || "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// GET /api/v1/purchase/purchase-orders
router.get("/purchase-orders", async (_req: AuthenticatedRequest, res: Response) => {
  await ensurePurchaseOrdersTable();
  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_orders ORDER BY created_at DESC`
  );
  const userNameByEmail = await loadUserNameByEmail();
  return res.json({
    success: true,
    data: (rows || []).map((r) => mapPurchaseOrderRow(r, userNameByEmail)),
  });
});

// POST /api/v1/purchase/purchase-orders
router.post("/purchase-orders", async (req: AuthenticatedRequest, res: Response) => {
  await ensurePurchaseOrdersTable();
  const b = req.body || {};
  const id = String(b.id || "").trim() || uuid();
  const supplierName = String(b.supplierName || "").trim();
  if (!supplierName) {
    return res.status(400).json({
      success: false,
      error: { message: "Supplier / Vendor Name is required." },
    });
  }

  let poNo = String(b.poNo || "").trim();
  if (!poNo) {
    const [cntRows] = await pool.query<any[]>(
      `SELECT COUNT(*) AS cnt FROM purchase_orders`
    );
    const nextSeq = Number(cntRows?.[0]?.cnt || 0) + 1;
    const now = new Date();
    const y = now.getFullYear() % 100;
    const fyStart = now.getMonth() >= 3 ? y : y - 1;
    const fyEnd = (fyStart + 1) % 100;
    const fy = `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;
    poNo = `PO/${fy}/${String(nextSeq).padStart(4, "0")}`;
  }

  const itemsArr = Array.isArray(b.items) ? b.items : [];
  const poDate = String(b.poDate || "").trim() || new Date().toISOString().split("T")[0];
  const actorName = await resolveActorFullName(req, b.madeBy);
  const actor = String(req.user?.email || req.user?.sub || "").trim() || null;

  await pool.execute(
    `INSERT INTO purchase_orders (
      id, po_no, po_date, indent_id, supplier_type, supplier_name, contact_no, location,
      items_json, company_name, issue_location, delivery_date, cartage,
      cartage_tax_percent, loading_charges, add_less_type, add_less_amount,
      grand_total, fsc_wood, payment_terms, deliver_to, delivery_company_name,
      delivery_location, remark, made_by, approved_by, party_details_json, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      po_no = VALUES(po_no),
      po_date = VALUES(po_date),
      indent_id = VALUES(indent_id),
      supplier_type = VALUES(supplier_type),
      supplier_name = VALUES(supplier_name),
      contact_no = VALUES(contact_no),
      location = VALUES(location),
      items_json = VALUES(items_json),
      company_name = VALUES(company_name),
      issue_location = VALUES(issue_location),
      delivery_date = VALUES(delivery_date),
      cartage = VALUES(cartage),
      cartage_tax_percent = VALUES(cartage_tax_percent),
      loading_charges = VALUES(loading_charges),
      add_less_type = VALUES(add_less_type),
      add_less_amount = VALUES(add_less_amount),
      grand_total = VALUES(grand_total),
      fsc_wood = VALUES(fsc_wood),
      payment_terms = VALUES(payment_terms),
      deliver_to = VALUES(deliver_to),
      delivery_company_name = VALUES(delivery_company_name),
      delivery_location = VALUES(delivery_location),
      remark = VALUES(remark),
      made_by = VALUES(made_by),
      approved_by = VALUES(approved_by),
      party_details_json = VALUES(party_details_json)`,
    [
      id,
      poNo,
      poDate,
      String(b.indentId || "").trim() || null,
      String(b.supplierType || "Supplier").trim(),
      supplierName,
      String(b.contactNo || "").trim() || null,
      String(b.location || "").trim() || null,
      JSON.stringify(itemsArr),
      String(b.companyName || "LAXMI IDEAL INTERIORS").trim(),
      String(b.issueLocation || "").trim() || null,
      String(b.deliveryDate || "").trim() || null,
      Number(b.cartage) || 0,
      Number(b.cartageTaxPercent) || 0,
      Number(b.loadingCharges) || 0,
      String(b.addLessType || "Add").trim(),
      Number(b.addLessAmount) || 0,
      Number(b.grandTotal) || 0,
      String(b.fscWood || "NO").trim(),
      String(b.paymentTerms || "").trim() || null,
      String(b.deliverTo || "Organization").trim(),
      String(b.deliveryCompanyName || "LAXMI IDEAL INTERIORS").trim(),
      String(b.deliveryLocation || "").trim() || null,
      String(b.remark || "").trim() || null,
      String(b.madeBy || "").trim() || actorName || null,
      String(b.approvedBy || "").trim() || null,
      b.partyDetails ? JSON.stringify(b.partyDetails) : null,
      actor,
    ]
  );

  const [savedRows] = await pool.query<any[]>(
    `SELECT * FROM purchase_orders WHERE id = ? LIMIT 1`,
    [id]
  );
  const userNameByEmail = await loadUserNameByEmail();
  return res.json({
    success: true,
    data:
      savedRows && savedRows[0]
        ? mapPurchaseOrderRow(savedRows[0], userNameByEmail)
        : { id, poNo },
  });
});

// PATCH /api/v1/purchase/purchase-orders/:id/workflow (authorize -> approve)
router.patch("/purchase-orders/:id/workflow", async (req: AuthenticatedRequest, res: Response) => {
  await ensurePurchaseOrdersTable();
  const id = String(req.params.id || "").trim();
  const action = String(req.body?.action || "").trim().toLowerCase();
  const actorName = (await resolveActorFullName(req, req.body?.actorName)) || null;

  if (action !== "authorize" && action !== "approve") {
    return res.status(400).json({
      success: false,
      error: { message: "Action must be 'authorize' or 'approve'." },
    });
  }

  const [rows] = await pool.query<any[]>(
    `SELECT * FROM purchase_orders WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!rows || rows.length === 0) {
    return res.status(404).json({
      success: false,
      error: { message: "Purchase Order not found." },
    });
  }

  const rec = rows[0];
  if (action === "authorize") {
    await pool.execute(
      `UPDATE purchase_orders
       SET is_authorized = 1, authorized_at = CURRENT_TIMESTAMP, authorized_by = ?
       WHERE id = ?`,
      [actorName, id]
    );
  } else {
    if (!Number(rec.is_authorized)) {
      return res.status(400).json({
        success: false,
        error: { message: "Purchase Order must be authorized before it can be approved." },
      });
    }
    await pool.execute(
      `UPDATE purchase_orders
       SET is_approved = 1, approved_at = CURRENT_TIMESTAMP, approved_by_user = ?,
           approved_by = ?
       WHERE id = ?`,
      [actorName, actorName, id]
    );
  }

  const [saved] = await pool.query<any[]>(
    `SELECT * FROM purchase_orders WHERE id = ? LIMIT 1`,
    [id]
  );
  const userNameByEmail = await loadUserNameByEmail();
  return res.json({
    success: true,
    data: saved && saved[0] ? mapPurchaseOrderRow(saved[0], userNameByEmail) : null,
  });
});

// DELETE /api/v1/purchase/purchase-orders/:id
router.delete("/purchase-orders/:id", async (req: AuthenticatedRequest, res: Response) => {
  await ensurePurchaseOrdersTable();
  const { id } = req.params;
  await pool.execute(`DELETE FROM purchase_orders WHERE id = ?`, [id]);
  return res.json({ success: true });
});

// PATCH /api/v1/purchase/items/:id/ims-params (quick inline IMS parameters update)
router.patch("/items/:id/ims-params", async (req: AuthenticatedRequest, res: Response) => {
  await ensurePurchaseTables();
  const id = String(req.params.id || "").trim();
  const b = req.body || {};

  const numOr = (v: any, fallback: number | null): number | null => {
    if (v === undefined || v === "" || v === null) return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  await pool.execute(
    `UPDATE purchase_items SET
      opening_stock = ?,
      avg_daily_consumption = ?,
      lead_time_days = ?,
      safety_factor = ?,
      booked_qty = ?,
      standard_order_qty = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?`,
    [
      numOr(b.opening_stock ?? b.openingStock, 0),
      numOr(b.avg_daily_consumption ?? b.avgDailyConsumption, 0),
      numOr(b.lead_time_days ?? b.leadTimeDays, 7),
      numOr(b.safety_factor ?? b.safetyFactor, 1),
      numOr(b.booked_qty ?? b.bookedQty, 0),
      numOr(b.standard_order_qty ?? b.standardOrderQty, null),
      id,
    ]
  );

  const [saved] = await pool.query<any[]>(
    `SELECT * FROM purchase_items WHERE id = ? LIMIT 1`,
    [id]
  );
  return res.json({ success: true, data: saved?.[0] || null });
});

// ============================================================
// STORE -> MATERIAL ISSUE (OUTWARD) & CONTRACTOR DEBIT NOTE LEDGER
// ============================================================
let materialIssuesTableEnsured = false;

async function ensureMaterialIssuesTable() {
  if (materialIssuesTableEnsured) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS inventory_material_issues (
      id VARCHAR(64) PRIMARY KEY,
      issue_no VARCHAR(80) NOT NULL,
      issue_date VARCHAR(40) NOT NULL,
      item_id VARCHAR(64) NULL,
      item_code VARCHAR(100) NULL,
      material_name VARCHAR(255) NOT NULL,
      group_name VARCHAR(255) NULL,
      sub_group_name VARCHAR(255) NULL,
      uom VARCHAR(80) NULL,
      quantity_issued DECIMAL(14,3) NOT NULL DEFAULT 0,
      unit_rate DECIMAL(14,2) DEFAULT 0,
      issue_to_type VARCHAR(40) NOT NULL DEFAULT 'Contractor',
      issue_to_name VARCHAR(255) NOT NULL,
      department VARCHAR(255) NULL,
      store_location VARCHAR(255) NULL,
      work_order_no VARCHAR(120) NULL,
      job_order_no VARCHAR(120) NULL,
      remarks TEXT NULL,
      issued_by VARCHAR(180) NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_issue_date (issue_date),
      INDEX idx_issue_item_code (item_code),
      INDEX idx_issue_to_name (issue_to_name)
    )
  `);
  materialIssuesTableEnsured = true;
}

function mapMaterialIssueRow(r: any) {
  return {
    id: String(r.id),
    issueNo: String(r.issue_no || ""),
    issueDate: String(r.issue_date || ""),
    itemId: r.item_id ? String(r.item_id) : null,
    itemCode: r.item_code ? String(r.item_code) : null,
    materialName: String(r.material_name || ""),
    groupName: r.group_name ? String(r.group_name) : "",
    subGroupName: r.sub_group_name ? String(r.sub_group_name) : "",
    uom: String(r.uom || "Pcs"),
    quantityIssued: Number(r.quantity_issued) || 0,
    unitRate: Number(r.unit_rate) || 0,
    issueToType: String(r.issue_to_type || "Contractor"),
    issueToName: String(r.issue_to_name || ""),
    department: r.department ? String(r.department) : "",
    storeLocation: r.store_location ? String(r.store_location) : "",
    workOrderNo: r.work_order_no ? String(r.work_order_no) : "",
    jobOrderNo: r.job_order_no ? String(r.job_order_no) : "",
    remarks: r.remarks ? String(r.remarks) : "",
    issuedBy: r.issued_by ? String(r.issued_by) : "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// GET /api/v1/purchase/material-issues
router.get("/material-issues", async (_req: AuthenticatedRequest, res: Response) => {
  await ensureMaterialIssuesTable();
  const [rows] = await pool.query<any[]>(
    `SELECT * FROM inventory_material_issues ORDER BY issue_date DESC, created_at DESC`
  );
  return res.json({
    success: true,
    data: (rows || []).map(mapMaterialIssueRow),
  });
});

// POST /api/v1/purchase/material-issues (supports batch items[] or single row)
router.post("/material-issues", async (req: AuthenticatedRequest, res: Response) => {
  await ensureMaterialIssuesTable();
  const b = req.body || {};
  const issueDate =
    String(b.issueDate || "").trim() || new Date().toISOString().split("T")[0];
  const issueToType =
    String(b.issueToType || "Contractor").trim() === "Company"
      ? "Company"
      : "Contractor";
  const issueToName = String(b.issueToName || "").trim();
  if (!issueToName) {
    return res.status(400).json({
      success: false,
      error: { message: "Issued To (Contractor / Company Name) is required." },
    });
  }

  const lineItems: any[] = Array.isArray(b.items) && b.items.length > 0 ? b.items : [b];
  const validLines = lineItems.filter(
    (it) => String(it.materialName || "").trim() && Number(it.quantityIssued) > 0
  );
  if (validLines.length === 0) {
    return res.status(400).json({
      success: false,
      error: { message: "At least one item with Issue Qty > 0 is required." },
    });
  }

  const [cntRows] = await pool.query<any[]>(
    `SELECT COUNT(*) AS cnt FROM inventory_material_issues`
  );
  let seq = Number(cntRows?.[0]?.cnt || 0) + 1;
  const now = new Date();
  const y = now.getFullYear() % 100;
  const fyStart = now.getMonth() >= 3 ? y : y - 1;
  const fyEnd = (fyStart + 1) % 100;
  const fy = `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;

  const actorName = await resolveActorFullName(req, b.issuedBy);
  const createdIds: string[] = [];

  for (const it of validLines) {
    const id = uuid();
    const issueNo = `ISS/${fy}/${String(seq++).padStart(4, "0")}`;
    await pool.execute(
      `INSERT INTO inventory_material_issues (
        id, issue_no, issue_date, item_id, item_code, material_name,
        group_name, sub_group_name, uom, quantity_issued, unit_rate,
        issue_to_type, issue_to_name, department, store_location,
        work_order_no, job_order_no, remarks, issued_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        issueNo,
        issueDate,
        String(it.itemId || "").trim() || null,
        String(it.itemCode || "").trim() || null,
        String(it.materialName || "").trim(),
        String(it.groupName || "").trim() || null,
        String(it.subGroupName || "").trim() || null,
        String(it.uom || "Pcs").trim(),
        Number(it.quantityIssued) || 0,
        Number(it.unitRate) || 0,
        issueToType,
        issueToName,
        String(b.department ?? it.department ?? "").trim() || null,
        String(b.storeLocation ?? it.storeLocation ?? "").trim() || null,
        String(b.workOrderNo ?? it.workOrderNo ?? "").trim() || null,
        String(b.jobOrderNo ?? it.jobOrderNo ?? "").trim() || null,
        String(it.remarks ?? b.remarks ?? "").trim() || null,
        actorName || null,
      ]
    );
    createdIds.push(id);
  }

  const placeholders = createdIds.map(() => "?").join(",");
  const [savedRows] = await pool.query<any[]>(
    `SELECT * FROM inventory_material_issues WHERE id IN (${placeholders}) ORDER BY issue_no ASC`,
    createdIds
  );
  return res.json({
    success: true,
    data: (savedRows || []).map(mapMaterialIssueRow),
  });
});

// DELETE /api/v1/purchase/material-issues/:id
router.delete("/material-issues/:id", async (req: AuthenticatedRequest, res: Response) => {
  await ensureMaterialIssuesTable();
  const id = String(req.params.id || "").trim();
  await pool.execute(`DELETE FROM inventory_material_issues WHERE id = ?`, [id]);
  return res.json({ success: true });
});

export default router;
