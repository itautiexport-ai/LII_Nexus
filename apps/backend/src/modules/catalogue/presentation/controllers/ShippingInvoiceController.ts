import { Request, Response } from "express";
import path from "path";
import fs from "fs";
import ExcelJS from "exceljs";
import { v4 as uuid } from "uuid";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { AuthenticatedRequest } from "../../../../shared/middlewares/auth.middleware";
import { extractSheetFormSchema, SheetFormSchema } from "./excelFormExtractor";

const UPLOADS_DIR = path.join(__dirname, "../../../../../uploads");
const MAX_COLS = 60;
const MAX_ROWS = 400;

/* ---------------------------------------------------------------------------
   Template model shared with frontend
   --------------------------------------------------------------------------- */
export interface TemplateCellStyle {
  b?: boolean;
  i?: boolean;
  u?: boolean;
  sz?: number;
  color?: string;
  bg?: string;
  ha?: string;
  va?: string;
  wrap?: boolean;
  bt?: string;
  br?: string;
  bb?: string;
  bl?: string;
}

export interface TemplateCell {
  v: string; // current display / edited value
  ov: string; // original display value from the format file
  f?: boolean; // original cell holds a formula
  s?: TemplateCellStyle;
}

export interface TemplateSheet {
  name: string;
  hidden?: boolean;
  colWidths: number[]; // px
  rowHeights: number[]; // px
  merges: Array<{ r1: number; c1: number; r2: number; c2: number }>; // 1-based inclusive
  cells: Record<string, TemplateCell>; // key "r,c" 1-based
  images: Array<{ col: number; row: number; colOff: number; rowOff: number; w: number; h: number; src: string }>;
}

function decodeA1(ref: string): { r: number; c: number } {
  const m = /^([A-Z]+)(\d+)$/i.exec(ref.replace(/\$/g, "").trim());
  if (!m) return { r: 1, c: 1 };
  let c = 0;
  for (const ch of m[1].toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return { r: parseInt(m[2], 10), c };
}

function argbToCss(color: any): string | undefined {
  const argb: string | undefined = color?.argb;
  if (!argb || typeof argb !== "string") return undefined;
  const hex = argb.length === 8 ? argb.slice(2) : argb;
  if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return undefined;
  return `#${hex.toUpperCase()}`;
}

function borderToCss(b: any): string | undefined {
  if (!b || !b.style) return undefined;
  const color = argbToCss(b.color) || "#000000";
  const widthMap: Record<string, string> = {
    thin: "1px solid",
    hair: "1px solid",
    dotted: "1px dotted",
    dashed: "1px dashed",
    medium: "2px solid",
    mediumDashed: "2px dashed",
    thick: "3px solid",
    double: "3px double",
  };
  return `${widthMap[b.style] || "1px solid"} ${color}`;
}

function excelSerialToDate(serial: number): Date {
  const utcDays = Math.floor(serial - 25569);
  return new Date(utcDays * 86400 * 1000);
}

function formatDate(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}.${mm}.${d.getUTCFullYear()}`;
}

function formatNumber(n: number, numFmt?: string): string {
  if (numFmt && /[dmy]{1,4}/i.test(numFmt) && !/0\.0/.test(numFmt) && n > 20000 && n < 80000) {
    return formatDate(excelSerialToDate(n));
  }
  if (numFmt) {
    const dec = /0\.(0+)/.exec(numFmt);
    if (dec) {
      const fixed = n.toFixed(dec[1].length);
      return numFmt.includes(",") ? Number(fixed).toLocaleString("en-US", { minimumFractionDigits: dec[1].length, maximumFractionDigits: dec[1].length }) : fixed;
    }
    if (numFmt.includes("%")) return `${(n * 100).toFixed(0)}%`;
  }
  if (!Number.isInteger(n)) return String(Number(n.toFixed(6)));
  return String(n);
}

function cellDisplay(cell: ExcelJS.Cell): { text: string; isFormula: boolean } {
  const v: any = cell.value;
  const numFmt = (cell as any).numFmt as string | undefined;
  if (v === null || v === undefined) return { text: "", isFormula: false };
  if (v instanceof Date) return { text: formatDate(v), isFormula: false };
  if (typeof v === "number") return { text: formatNumber(v, numFmt), isFormula: false };
  if (typeof v === "boolean") return { text: v ? "TRUE" : "FALSE", isFormula: false };
  if (typeof v === "string") return { text: v, isFormula: false };
  if (typeof v === "object") {
    if (Array.isArray(v.richText)) {
      return { text: v.richText.map((t: any) => t.text || "").join(""), isFormula: false };
    }
    if ("formula" in v || "sharedFormula" in v) {
      const res = v.result;
      if (res === null || res === undefined) return { text: "", isFormula: true };
      if (res instanceof Date) return { text: formatDate(res), isFormula: true };
      if (typeof res === "number") return { text: formatNumber(res, numFmt), isFormula: true };
      if (typeof res === "object" && res.error) return { text: "", isFormula: true };
      return { text: String(res), isFormula: true };
    }
    if ("text" in v) return { text: String(v.text || ""), isFormula: false };
    if ("error" in v) return { text: "", isFormula: false };
  }
  return { text: String(v), isFormula: false };
}

function extractStyle(cell: ExcelJS.Cell): TemplateCellStyle | undefined {
  const s: TemplateCellStyle = {};
  const font: any = cell.font || {};
  if (font.bold) s.b = true;
  if (font.italic) s.i = true;
  if (font.underline) s.u = true;
  if (font.size && font.size !== 11) s.sz = font.size;
  const fc = argbToCss(font.color);
  if (fc && fc !== "#000000") s.color = fc;
  const fill: any = cell.fill;
  if (fill && fill.type === "pattern" && fill.pattern && fill.pattern !== "none") {
    const bg = argbToCss(fill.fgColor) || argbToCss(fill.bgColor);
    if (bg && bg !== "#FFFFFF") s.bg = bg;
  }
  const al: any = cell.alignment || {};
  if (al.horizontal) s.ha = al.horizontal;
  if (al.vertical) s.va = al.vertical;
  if (al.wrapText) s.wrap = true;
  const bd: any = cell.border || {};
  const bt = borderToCss(bd.top);
  const br = borderToCss(bd.right);
  const bb = borderToCss(bd.bottom);
  const bl = borderToCss(bd.left);
  if (bt) s.bt = bt;
  if (br) s.br = br;
  if (bb) s.bb = bb;
  if (bl) s.bl = bl;
  return Object.keys(s).length > 0 ? s : undefined;
}

export function resolveUploadPath(fileUrl: string): string | null {
  if (!fileUrl) return null;
  const base = path.basename(String(fileUrl).split("?")[0]);
  if (!base || base.includes("..")) return null;
  const full = path.join(UPLOADS_DIR, base);
  return fs.existsSync(full) ? full : null;
}

export async function parseWorkbookToTemplate(filePath: string): Promise<TemplateSheet[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const sheets: TemplateSheet[] = [];

  wb.eachSheet((ws) => {
    const merges: TemplateSheet["merges"] = [];
    const mergeList: string[] = ((ws as any).model?.merges as string[]) || [];
    for (const m of mergeList) {
      const [a, b] = m.split(":");
      const p1 = decodeA1(a);
      const p2 = decodeA1(b || a);
      merges.push({ r1: p1.r, c1: p1.c, r2: p2.r, c2: p2.c });
    }

    // Determine used range from values & merges (ignore styled-only empty columns)
    let maxRow = 0;
    let maxCol = 0;
    ws.eachRow({ includeEmpty: false }, (row, rNum) => {
      row.eachCell({ includeEmpty: false }, (cell, cNum) => {
        const { text } = cellDisplay(cell);
        if (text !== "") {
          if (rNum > maxRow) maxRow = rNum;
          if (cNum > maxCol) maxCol = cNum;
        }
      });
    });
    merges.forEach((m) => {
      if (m.c2 <= MAX_COLS && m.r2 > maxRow && m.r2 <= MAX_ROWS) maxRow = m.r2;
      if (m.c2 <= MAX_COLS && m.c2 > maxCol) maxCol = m.c2;
    });
    maxRow = Math.min(Math.max(maxRow + 1, 1), MAX_ROWS);
    maxCol = Math.min(Math.max(maxCol, 1), MAX_COLS);

    const colWidths: number[] = [];
    for (let c = 1; c <= maxCol; c++) {
      const col = ws.getColumn(c);
      if ((col as any).hidden) {
        colWidths.push(0);
        continue;
      }
      const w = col.width && col.width > 0 ? col.width : 8.43;
      colWidths.push(Math.round(w * 7 + 5));
    }

    const rowHeights: number[] = [];
    const cells: Record<string, TemplateCell> = {};
    for (let r = 1; r <= maxRow; r++) {
      const row = ws.getRow(r);
      rowHeights.push(row.hidden ? 0 : Math.round(((row.height && row.height > 0 ? row.height : 15) * 4) / 3));
      for (let c = 1; c <= maxCol; c++) {
        const cell = row.getCell(c);
        const { text, isFormula } = cellDisplay(cell);
        const style = extractStyle(cell);
        if (text === "" && !style && !isFormula) continue;
        const entry: TemplateCell = { v: text, ov: text };
        if (isFormula) entry.f = true;
        if (style) entry.s = style;
        cells[`${r},${c}`] = entry;
      }
    }

    // Embedded images (logos / stamps)
    const images: TemplateSheet["images"] = [];
    try {
      const imgs = (ws as any).getImages?.() || [];
      for (const img of imgs) {
        const media: any = (wb as any).getImage(Number(img.imageId));
        if (!media) continue;
        const ext = media.extension || "png";
        let b64 = "";
        if (media.buffer) b64 = Buffer.from(media.buffer).toString("base64");
        else if (media.base64) b64 = String(media.base64).replace(/^data:[^,]+,/, "");
        if (!b64) continue;
        const tl = img.range?.tl || {};
        const br = img.range?.br;
        const ext2 = img.range?.ext;
        const col = Math.floor(tl.nativeCol ?? tl.col ?? 0) + 1;
        const row = Math.floor(tl.nativeRow ?? tl.row ?? 0) + 1;
        let w = ext2?.width ? Math.round(ext2.width) : 0;
        let h = ext2?.height ? Math.round(ext2.height) : 0;
        if ((!w || !h) && br) {
          const brCol = Math.floor(br.nativeCol ?? br.col ?? col) + 1;
          const brRow = Math.floor(br.nativeRow ?? br.row ?? row) + 1;
          w = 0;
          for (let c = col; c < brCol && c <= colWidths.length; c++) w += colWidths[c - 1];
          h = 0;
          for (let r = row; r < brRow && r <= rowHeights.length; r++) h += rowHeights[r - 1];
        }
        images.push({
          col,
          row,
          colOff: 0,
          rowOff: 0,
          w: w || 120,
          h: h || 60,
          src: `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${b64}`,
        });
      }
    } catch {
      // images are optional
    }

    sheets.push({
      name: ws.name,
      hidden: ws.state === "hidden" || ws.state === "veryHidden",
      colWidths,
      rowHeights,
      merges: merges.filter((m) => m.r1 <= maxRow && m.c1 <= maxCol),
      cells,
      images,
    });
  });

  return sheets;
}

/* ---------------------------------------------------------------------------
   Controller
   --------------------------------------------------------------------------- */
export class ShippingInvoiceController {
  private static tableEnsured = false;
  private static sigTableEnsured = false;
  private static stuffingTableEnsured = false;
  private static siTableEnsured = false;
  private static vgmTableEnsured = false;
  private static manpowerTableEnsured = false;
  private static liveMfgTableEnsured = false;
  private static productApprovalTableEnsured = false;

  private async ensureProductApprovalTable(): Promise<void> {
    if (ShippingInvoiceController.productApprovalTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS catalogue_product_approvals (
        product_id VARCHAR(120) PRIMARY KEY,
        authorized TINYINT(1) DEFAULT 0,
        authorized_by VARCHAR(255) DEFAULT NULL,
        authorized_at DATETIME DEFAULT NULL,
        approved TINYINT(1) DEFAULT 0,
        approved_by VARCHAR(255) DEFAULT NULL,
        approved_at DATETIME DEFAULT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    ShippingInvoiceController.productApprovalTableEnsured = true;
  }

  // GET /catalogue/product-approvals
  listProductApprovals = async (_req: Request, res: Response) => {
    await this.ensureProductApprovalTable();
    const [rows] = await pool.query<any[]>(`SELECT * FROM catalogue_product_approvals`);
    const map: Record<string, any> = {};
    for (const r of rows || []) {
      map[r.product_id] = {
        authorized: Boolean(r.authorized),
        authorizedBy: r.authorized_by || null,
        authorizedAt: r.authorized_at || null,
        approved: Boolean(r.approved),
        approvedBy: r.approved_by || null,
        approvedAt: r.approved_at || null,
      };
    }
    return res.json({ success: true, data: map });
  };

  // PUT /catalogue/product-approvals/:productId
  updateProductApproval = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureProductApprovalTable();
    const productId = String(req.params.productId || "").trim();
    const action = String(req.body?.action || "").trim().toLowerCase();
    if (!productId || !["authorize", "approve"].includes(action)) {
      return res.status(400).json({ success: false, error: { message: "Invalid productId or action." } });
    }

    let actorName = "Admin";
    try {
      const userId = req.user?.sub || req.user?.id;
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
        if (uRows?.[0]?.full_name) actorName = uRows[0].full_name;
      }
    } catch {
      // ignore
    }

    if (action === "authorize") {
      await pool.query(
        `INSERT INTO catalogue_product_approvals (product_id, authorized, authorized_by, authorized_at)
         VALUES (?, 1, ?, NOW())
         ON DUPLICATE KEY UPDATE authorized = 1, authorized_by = VALUES(authorized_by), authorized_at = NOW()`,
        [productId, actorName]
      );
    } else {
      const [checkRows] = await pool.query<any[]>(
        `SELECT authorized FROM catalogue_product_approvals WHERE product_id = ?`,
        [productId]
      );
      if (!checkRows?.[0]?.authorized) {
        return res.status(409).json({
          success: false,
          error: { message: "Product must be authorized before it can be approved." },
        });
      }
      await pool.query(
        `UPDATE catalogue_product_approvals SET approved = 1, approved_by = ?, approved_at = NOW() WHERE product_id = ?`,
        [actorName, productId]
      );
    }

    const [rows] = await pool.query<any[]>(`SELECT * FROM catalogue_product_approvals WHERE product_id = ?`, [productId]);
    const r = rows?.[0];
    return res.json({
      success: true,
      data: {
        authorized: Boolean(r?.authorized),
        authorizedBy: r?.authorized_by || null,
        authorizedAt: r?.authorized_at || null,
        approved: Boolean(r?.approved),
        approvedBy: r?.approved_by || null,
        approvedAt: r?.approved_at || null,
      },
    });
  };

  private async ensureLiveMfgTable(): Promise<void> {
    if (ShippingInvoiceController.liveMfgTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS live_manufacturing_progress (
        id VARCHAR(150) PRIMARY KEY,
        order_id VARCHAR(100) NOT NULL,
        item_id VARCHAR(100) NOT NULL,
        stages_json LONGTEXT NOT NULL,
        updated_by VARCHAR(255) DEFAULT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_live_mfg_order_item (order_id, item_id)
      )
    `);
    ShippingInvoiceController.liveMfgTableEnsured = true;
  }

  // GET /catalogue/live-manufacturing
  listLiveManufacturing = async (_req: Request, res: Response) => {
    await this.ensureLiveMfgTable();
    const [rows] = await pool.query<any[]>(
      `SELECT order_id, item_id, stages_json, updated_by, updated_at FROM live_manufacturing_progress`
    );
    const progressMap: Record<string, any> = {};
    for (const r of rows || []) {
      let stages: Record<string, any> = {};
      try {
        stages = JSON.parse(r.stages_json || "{}");
      } catch {
        stages = {};
      }
      progressMap[`${r.order_id}::${r.item_id}`] = {
        stages,
        updatedBy: r.updated_by,
        updatedAt: r.updated_at,
      };
    }
    return res.json({ success: true, data: progressMap });
  };

  // PUT /catalogue/live-manufacturing/stage
  updateLiveManufacturingStage = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureLiveMfgTable();
    const body = req.body || {};
    const orderId = String(body.orderId || "").trim();
    const itemId = String(body.itemId || "").trim();
    const stageKey = String(body.stageKey || "").trim();
    const orderQty = Math.max(0, Number(body.orderQty || 0) || 0);
    const rawQty = Math.max(0, Number(body.qty || 0) || 0);
    const qty = orderQty > 0 ? Math.min(rawQty, orderQty) : rawQty;
    const forceUnlock = Boolean(body.forceUnlock);

    if (!orderId || !itemId || !stageKey) {
      return res.status(400).json({ success: false, error: { message: "orderId, itemId, and stageKey are required." } });
    }

    const rowKey = `${orderId}::${itemId}`;
    const [existingRows] = await pool.query<any[]>(
      `SELECT stages_json FROM live_manufacturing_progress WHERE order_id = ? AND item_id = ?`,
      [orderId, itemId]
    );
    let stages: Record<string, any> = {};
    if (existingRows?.[0]?.stages_json) {
      try {
        stages = JSON.parse(existingRows[0].stages_json);
      } catch {
        stages = {};
      }
    }

    const prevStage = stages[stageKey];
    const userRoles: string[] = Array.isArray((req.user as any)?.roles) ? (req.user as any).roles : [];
    const isAdmin = userRoles.includes("System Admin") || userRoles.includes("Admin");

    if (prevStage?.locked && !forceUnlock) {
      return res.status(409).json({
        success: false,
        error: { message: "This stage is completed and seized (locked)." },
      });
    }
    if (forceUnlock && !isAdmin) {
      return res.status(403).json({
        success: false,
        error: { message: "Only System Admin can unlock a seized stage." },
      });
    }

    let updatedBy = "";
    try {
      const userId = req.user?.sub || req.user?.id;
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
        updatedBy = uRows?.[0]?.full_name || "";
      }
    } catch {
      // ignore
    }

    if (forceUnlock) {
      stages[stageKey] = {
        qty: prevStage?.qty ?? 0,
        locked: false,
        updatedBy,
        updatedAt: new Date().toISOString(),
      };
    } else {
      const isComplete = orderQty > 0 && qty >= orderQty;
      stages[stageKey] = {
        qty,
        locked: isComplete,
        updatedBy,
        updatedAt: new Date().toISOString(),
      };
    }

    await pool.query(
      `INSERT INTO live_manufacturing_progress (id, order_id, item_id, stages_json, updated_by)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE stages_json = VALUES(stages_json), updated_by = VALUES(updated_by)`,
      [rowKey, orderId, itemId, JSON.stringify(stages), updatedBy || null]
    );

    return res.json({ success: true, data: { key: rowKey, stage: stages[stageKey], stages } });
  };

  private async ensureManpowerTable(): Promise<void> {
    if (ShippingInvoiceController.manpowerTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS hr_manpower_logs (
        id VARCHAR(100) PRIMARY KEY,
        log_date VARCHAR(20) NOT NULL,
        factory_name VARCHAR(255) DEFAULT 'All Units',
        shift_name VARCHAR(100) DEFAULT 'General',
        operators INT DEFAULT 0,
        helpers INT DEFAULT 0,
        contractors INT DEFAULT 0,
        employees INT DEFAULT 0,
        remarks TEXT DEFAULT NULL,
        created_by VARCHAR(255) DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    ShippingInvoiceController.manpowerTableEnsured = true;
  }

  // GET /catalogue/manpower-logs
  listManpowerLogs = async (_req: Request, res: Response) => {
    await this.ensureManpowerTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, log_date, factory_name, shift_name, operators, helpers, contractors, employees, remarks, created_by, created_at, updated_at
       FROM hr_manpower_logs ORDER BY log_date DESC, updated_at DESC`
    );
    return res.json({
      success: true,
      data: (rows || []).map((r) => ({
        id: r.id,
        logDate: r.log_date,
        factoryName: r.factory_name,
        shiftName: r.shift_name,
        operators: Number(r.operators || 0),
        helpers: Number(r.helpers || 0),
        contractors: Number(r.contractors || 0),
        employees: Number(r.employees || 0),
        remarks: r.remarks || "",
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  };

  // POST /catalogue/manpower-logs | PUT /catalogue/manpower-logs/:id
  saveManpowerLog = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureManpowerTable();
    const body = req.body || {};
    const logDate = String(body.logDate || "").trim();
    if (!logDate) {
      return res.status(400).json({ success: false, error: { message: "Date is required." } });
    }
    const factoryName = String(body.factoryName || "All Units").trim() || "All Units";
    const shiftName = String(body.shiftName || "General").trim() || "General";
    const operators = Math.max(0, Number(body.operators || 0) || 0);
    const helpers = Math.max(0, Number(body.helpers || 0) || 0);
    const contractors = Math.max(0, Number(body.contractors || 0) || 0);
    const employees = Math.max(0, Number(body.employees || 0) || 0);
    const remarks = String(body.remarks || "").trim() || null;
    const existingId = req.params.id ? String(req.params.id) : "";

    if (existingId) {
      await pool.query(
        `UPDATE hr_manpower_logs
         SET log_date = ?, factory_name = ?, shift_name = ?, operators = ?, helpers = ?, contractors = ?, employees = ?, remarks = ?
         WHERE id = ?`,
        [logDate, factoryName, shiftName, operators, helpers, contractors, employees, remarks, existingId]
      );
      return res.json({ success: true, data: { id: existingId } });
    }

    let createdBy = "";
    try {
      const userId = req.user?.sub || req.user?.id;
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
        createdBy = uRows?.[0]?.full_name || "";
      }
    } catch {
      // ignore
    }

    const id = uuid();
    await pool.query(
      `INSERT INTO hr_manpower_logs
        (id, log_date, factory_name, shift_name, operators, helpers, contractors, employees, remarks, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, logDate, factoryName, shiftName, operators, helpers, contractors, employees, remarks, createdBy || null]
    );
    return res.status(201).json({ success: true, data: { id } });
  };

  // DELETE /catalogue/manpower-logs/:id
  deleteManpowerLog = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureManpowerTable();
    await pool.query(`DELETE FROM hr_manpower_logs WHERE id = ?`, [String(req.params.id)]);
    return res.json({ success: true });
  };

  private async ensureVgmTable(): Promise<void> {
    if (ShippingInvoiceController.vgmTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS shipping_vgms (
        id VARCHAR(100) PRIMARY KEY,
        booking_no VARCHAR(255) DEFAULT NULL,
        container_no VARCHAR(255) DEFAULT NULL,
        weighing_slip_no VARCHAR(255) DEFAULT NULL,
        vehicle_no VARCHAR(255) DEFAULT NULL,
        vgm_date VARCHAR(50) DEFAULT NULL,
        payload_json LONGTEXT NOT NULL,
        created_by VARCHAR(255) DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    ShippingInvoiceController.vgmTableEnsured = true;
  }

  // GET /catalogue/vgms
  listVgms = async (_req: Request, res: Response) => {
    await this.ensureVgmTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, booking_no, container_no, weighing_slip_no, vehicle_no, vgm_date, created_by, created_at, updated_at
       FROM shipping_vgms ORDER BY updated_at DESC`
    );
    return res.json({
      success: true,
      data: (rows || []).map((r) => ({
        id: r.id,
        bookingNo: r.booking_no,
        containerNo: r.container_no,
        weighingSlipNo: r.weighing_slip_no,
        vehicleNo: r.vehicle_no,
        vgmDate: r.vgm_date,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  };

  // GET /catalogue/vgms/:id
  getVgm = async (req: Request, res: Response) => {
    await this.ensureVgmTable();
    const [rows] = await pool.query<any[]>(`SELECT * FROM shipping_vgms WHERE id = ?`, [String(req.params.id)]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "VGM not found." } });
    }
    const r = rows[0];
    let payload: any = {};
    try {
      payload = JSON.parse(r.payload_json || "{}");
    } catch {
      payload = {};
    }
    return res.json({
      success: true,
      data: {
        id: r.id,
        bookingNo: r.booking_no,
        containerNo: r.container_no,
        weighingSlipNo: r.weighing_slip_no,
        vehicleNo: r.vehicle_no,
        vgmDate: r.vgm_date,
        payload,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      },
    });
  };

  // POST /catalogue/vgms | PUT /catalogue/vgms/:id
  saveVgm = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureVgmTable();
    const body = req.body || {};
    const payload = body.payload || {};
    const bookingNo = String(payload.bookingNo || "").trim() || null;
    const containerNo = String(payload.containerNo || "").trim() || null;
    const weighingSlipNo = String(payload.weighingSlipNo || "").trim() || null;
    const vehicleNo = String(payload.vehicleNo || "").trim() || null;
    const vgmDate = String(payload.signDate || payload.weighingDateTime || "").trim().slice(0, 48) || null;
    const existingId = req.params.id ? String(req.params.id) : "";

    if (existingId) {
      await pool.query(
        `UPDATE shipping_vgms
         SET booking_no = ?, container_no = ?, weighing_slip_no = ?, vehicle_no = ?, vgm_date = ?, payload_json = ?
         WHERE id = ?`,
        [bookingNo, containerNo, weighingSlipNo, vehicleNo, vgmDate, JSON.stringify(payload), existingId]
      );
      return res.json({ success: true, data: { id: existingId } });
    }

    let createdBy = "";
    try {
      const userId = req.user?.sub || req.user?.id;
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
        createdBy = uRows?.[0]?.full_name || "";
      }
    } catch {
      // ignore
    }

    const id = uuid();
    await pool.query(
      `INSERT INTO shipping_vgms
        (id, booking_no, container_no, weighing_slip_no, vehicle_no, vgm_date, payload_json, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, bookingNo, containerNo, weighingSlipNo, vehicleNo, vgmDate, JSON.stringify(payload), createdBy || null]
    );
    return res.status(201).json({ success: true, data: { id } });
  };

  // DELETE /catalogue/vgms/:id
  deleteVgm = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureVgmTable();
    await pool.query(`DELETE FROM shipping_vgms WHERE id = ?`, [String(req.params.id)]);
    return res.json({ success: true });
  };

  private async ensureSiTable(): Promise<void> {
    if (ShippingInvoiceController.siTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS shipping_instructions (
        id VARCHAR(100) PRIMARY KEY,
        booking_no VARCHAR(255) DEFAULT NULL,
        invoice_no VARCHAR(255) DEFAULT NULL,
        po_no VARCHAR(255) DEFAULT NULL,
        consignee VARCHAR(500) DEFAULT NULL,
        container_no VARCHAR(255) DEFAULT NULL,
        payload_json LONGTEXT NOT NULL,
        created_by VARCHAR(255) DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    ShippingInvoiceController.siTableEnsured = true;
  }

  // GET /catalogue/shipping-instructions
  listShippingInstructions = async (_req: Request, res: Response) => {
    await this.ensureSiTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, booking_no, invoice_no, po_no, consignee, container_no, created_by, created_at, updated_at
       FROM shipping_instructions ORDER BY updated_at DESC`
    );
    return res.json({
      success: true,
      data: (rows || []).map((r) => ({
        id: r.id,
        bookingNo: r.booking_no,
        invoiceNo: r.invoice_no,
        poNo: r.po_no,
        consignee: r.consignee,
        containerNo: r.container_no,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  };

  // GET /catalogue/shipping-instructions/:id
  getShippingInstruction = async (req: Request, res: Response) => {
    await this.ensureSiTable();
    const [rows] = await pool.query<any[]>(`SELECT * FROM shipping_instructions WHERE id = ?`, [
      String(req.params.id),
    ]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Shipping Instruction not found." } });
    }
    const r = rows[0];
    let payload: any = {};
    try {
      payload = JSON.parse(r.payload_json || "{}");
    } catch {
      payload = {};
    }
    return res.json({
      success: true,
      data: {
        id: r.id,
        bookingNo: r.booking_no,
        invoiceNo: r.invoice_no,
        poNo: r.po_no,
        consignee: r.consignee,
        containerNo: r.container_no,
        payload,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      },
    });
  };

  // POST /catalogue/shipping-instructions | PUT /catalogue/shipping-instructions/:id
  saveShippingInstruction = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureSiTable();
    const body = req.body || {};
    const payload = body.payload || {};
    const bookingNo = String(payload.bookingNo || "").trim() || null;
    const invoiceNo = String(payload.invoiceNo || "").trim() || null;
    const poNo = String(payload.poNo || "").trim() || null;
    const consignee = String(payload.consignee || "").trim().slice(0, 480) || null;
    const containerNo = String(payload.containerNo || "").trim() || null;
    const existingId = req.params.id ? String(req.params.id) : "";

    if (existingId) {
      await pool.query(
        `UPDATE shipping_instructions
         SET booking_no = ?, invoice_no = ?, po_no = ?, consignee = ?, container_no = ?, payload_json = ?
         WHERE id = ?`,
        [bookingNo, invoiceNo, poNo, consignee, containerNo, JSON.stringify(payload), existingId]
      );
      return res.json({ success: true, data: { id: existingId } });
    }

    let createdBy = "";
    try {
      const userId = req.user?.sub || req.user?.id;
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
        createdBy = uRows?.[0]?.full_name || "";
      }
    } catch {
      // ignore
    }

    const id = uuid();
    await pool.query(
      `INSERT INTO shipping_instructions
        (id, booking_no, invoice_no, po_no, consignee, container_no, payload_json, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, bookingNo, invoiceNo, poNo, consignee, containerNo, JSON.stringify(payload), createdBy || null]
    );
    return res.status(201).json({ success: true, data: { id } });
  };

  // DELETE /catalogue/shipping-instructions/:id
  deleteShippingInstruction = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureSiTable();
    await pool.query(`DELETE FROM shipping_instructions WHERE id = ?`, [String(req.params.id)]);
    return res.json({ success: true });
  };

  private async ensureStuffingTable(): Promise<void> {
    if (ShippingInvoiceController.stuffingTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS shipping_stuffing_sheets (
        id VARCHAR(100) PRIMARY KEY,
        container_no VARCHAR(255) DEFAULT NULL,
        invoice_no VARCHAR(255) DEFAULT NULL,
        po_no VARCHAR(255) DEFAULT NULL,
        alias_name VARCHAR(255) DEFAULT NULL,
        stuffing_date VARCHAR(50) DEFAULT NULL,
        stuffing_by VARCHAR(255) DEFAULT NULL,
        payload_json LONGTEXT NOT NULL,
        created_by VARCHAR(255) DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    ShippingInvoiceController.stuffingTableEnsured = true;
  }

  // GET /catalogue/stuffing-sheets
  listStuffingSheets = async (_req: Request, res: Response) => {
    await this.ensureStuffingTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, container_no, invoice_no, po_no, alias_name, stuffing_date, stuffing_by, created_by, created_at, updated_at
       FROM shipping_stuffing_sheets ORDER BY updated_at DESC`
    );
    return res.json({
      success: true,
      data: (rows || []).map((r) => ({
        id: r.id,
        containerNo: r.container_no,
        invoiceNo: r.invoice_no,
        poNo: r.po_no,
        aliasName: r.alias_name,
        stuffingDate: r.stuffing_date,
        stuffingBy: r.stuffing_by,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  };

  // GET /catalogue/stuffing-sheets/:id
  getStuffingSheet = async (req: Request, res: Response) => {
    await this.ensureStuffingTable();
    const [rows] = await pool.query<any[]>(`SELECT * FROM shipping_stuffing_sheets WHERE id = ?`, [
      String(req.params.id),
    ]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Stuffing sheet not found." } });
    }
    const r = rows[0];
    let payload: any = {};
    try {
      payload = JSON.parse(r.payload_json || "{}");
    } catch {
      payload = {};
    }
    return res.json({
      success: true,
      data: {
        id: r.id,
        containerNo: r.container_no,
        invoiceNo: r.invoice_no,
        poNo: r.po_no,
        aliasName: r.alias_name,
        stuffingDate: r.stuffing_date,
        stuffingBy: r.stuffing_by,
        payload,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      },
    });
  };

  // POST /catalogue/stuffing-sheets | PUT /catalogue/stuffing-sheets/:id
  saveStuffingSheet = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureStuffingTable();
    const body = req.body || {};
    const payload = body.payload || {};
    const list1 = payload.list1 || {};
    const containerNo = String(body.containerNo ?? list1.containerNo ?? "").trim() || null;
    const invoiceNo = String(body.invoiceNo ?? list1.invoiceNo ?? "").trim() || null;
    const poNo = String(body.poNo ?? list1.poNo ?? "").trim() || null;
    const aliasName = String(body.aliasName ?? list1.aliasName ?? "").trim() || null;
    const stuffingDate = String(body.stuffingDate ?? list1.stuffingDate ?? "").trim() || null;
    const stuffingBy = String(body.stuffingBy ?? list1.stuffingBy ?? "").trim() || null;
    const existingId = req.params.id ? String(req.params.id) : "";

    if (existingId) {
      await pool.query(
        `UPDATE shipping_stuffing_sheets
         SET container_no = ?, invoice_no = ?, po_no = ?, alias_name = ?, stuffing_date = ?, stuffing_by = ?, payload_json = ?
         WHERE id = ?`,
        [containerNo, invoiceNo, poNo, aliasName, stuffingDate, stuffingBy, JSON.stringify(payload), existingId]
      );
      return res.json({ success: true, data: { id: existingId } });
    }

    let createdBy = "";
    try {
      const userId = req.user?.sub || req.user?.id;
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
        createdBy = uRows?.[0]?.full_name || "";
      }
    } catch {
      // ignore
    }

    const id = uuid();
    await pool.query(
      `INSERT INTO shipping_stuffing_sheets
        (id, container_no, invoice_no, po_no, alias_name, stuffing_date, stuffing_by, payload_json, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, containerNo, invoiceNo, poNo, aliasName, stuffingDate, stuffingBy, JSON.stringify(payload), createdBy || null]
    );
    return res.status(201).json({ success: true, data: { id } });
  };

  // DELETE /catalogue/stuffing-sheets/:id
  deleteStuffingSheet = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureStuffingTable();
    await pool.query(`DELETE FROM shipping_stuffing_sheets WHERE id = ?`, [String(req.params.id)]);
    return res.json({ success: true });
  };

  // GET /catalogue/stuffing-sheets/:id/export
  exportStuffingSheetExcel = async (req: Request, res: Response) => {
    await this.ensureStuffingTable();
    const [rows] = await pool.query<any[]>(`SELECT * FROM shipping_stuffing_sheets WHERE id = ?`, [
      String(req.params.id),
    ]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Stuffing sheet not found." } });
    }
    const r = rows[0];
    let payload: any = {};
    try {
      payload = JSON.parse(r.payload_json || "{}");
    } catch {
      payload = {};
    }

    const templatePath = path.join(UPLOADS_DIR, "stuffing_sheet_template.xlsx");
    if (!fs.existsSync(templatePath)) {
      return res.status(404).json({ success: false, error: { message: "Stuffing sheet template file missing." } });
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(templatePath);
    const ws = wb.worksheets[0];

    const writeBlock = (block: any, headerStartRow: number, gridStartRow: number, maxGridRows: number) => {
      if (!block) return;
      ws.getCell(headerStartRow, 2).value = String(block.containerNo || "");
      ws.getCell(headerStartRow, 7).value = String(block.aliasName || "");
      ws.getCell(headerStartRow + 1, 2).value = String(block.invoiceNo || "");
      ws.getCell(headerStartRow + 1, 7).value = String(block.stuffingDate || "");
      ws.getCell(headerStartRow + 2, 2).value = String(block.poNo || "");
      ws.getCell(headerStartRow + 2, 7).value = String(block.stuffingBy || "");

      const colHeaders: string[] = Array.isArray(block.columnHeaders) ? block.columnHeaders : [];
      const hasHeaders = colHeaders.some((h) => String(h || "").trim() !== "");
      let rowOffset = 0;
      if (hasHeaders) {
        for (let c = 1; c <= 7; c++) {
          const cell = ws.getCell(gridStartRow, c);
          cell.value = String(colHeaders[c - 1] || "");
          cell.font = { ...(cell.font || {}), bold: true };
        }
        rowOffset = 1;
      }

      const gridRows: string[][] = Array.isArray(block.rows) ? block.rows : [];
      for (let i = 0; i < gridRows.length && i + rowOffset < maxGridRows; i++) {
        const vals = Array.isArray(gridRows[i]) ? gridRows[i] : [];
        for (let c = 1; c <= 7; c++) {
          const raw = String(vals[c - 1] ?? "");
          if (raw !== "") {
            const num = /^-?\d+(\.\d+)?$/.test(raw.trim()) ? Number(raw.trim()) : null;
            ws.getCell(gridStartRow + rowOffset + i, c).value = num !== null ? num : raw;
          }
        }
      }
    };

    writeBlock(payload.list1, 6, 9, 43);
    writeBlock(payload.list2, 57, 60, 41);

    const buffer = await wb.xlsx.writeBuffer();
    const safeName = `Stuffing_Sheet_${String(r.container_no || r.invoice_no || r.id).replace(/[^a-zA-Z0-9_-]+/g, "_")}.xlsx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    return res.send(Buffer.from(buffer as ArrayBuffer));
  };

  private async ensureSignatoryTable(): Promise<void> {
    if (ShippingInvoiceController.sigTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS shipping_authorized_signatories (
        id VARCHAR(100) PRIMARY KEY,
        signatory_name VARCHAR(255) NOT NULL,
        designation VARCHAR(255) DEFAULT 'Authorised Signatory',
        company_label VARCHAR(255) DEFAULT 'FOR LAXMI IDEAL INTERIORS',
        file_name VARCHAR(255) NOT NULL,
        file_url VARCHAR(1000) NOT NULL,
        is_active TINYINT(1) DEFAULT 1,
        uploaded_by VARCHAR(255) DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    ShippingInvoiceController.sigTableEnsured = true;
  }

  private async getActiveSignatoryRow(): Promise<any | null> {
    await this.ensureSignatoryTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, signatory_name, designation, company_label, file_name, file_url, is_active, uploaded_by, created_at
       FROM shipping_authorized_signatories
       WHERE is_active = 1
       ORDER BY created_at DESC
       LIMIT 1`
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  // GET /catalogue/authorized-signatories
  listSignatories = async (_req: Request, res: Response) => {
    await this.ensureSignatoryTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, signatory_name, designation, company_label, file_name, file_url, is_active, uploaded_by, created_at
       FROM shipping_authorized_signatories
       ORDER BY is_active DESC, created_at DESC`
    );
    return res.json({
      success: true,
      data: (rows || []).map((r) => ({
        id: r.id,
        signatoryName: r.signatory_name,
        designation: r.designation,
        companyLabel: r.company_label,
        fileName: r.file_name,
        fileUrl: r.file_url,
        isActive: Boolean(r.is_active),
        uploadedBy: r.uploaded_by,
        createdAt: r.created_at,
      })),
    });
  };

  // GET /catalogue/authorized-signatories/active
  getActiveSignatory = async (_req: Request, res: Response) => {
    const r = await this.getActiveSignatoryRow();
    return res.json({
      success: true,
      data: r
        ? {
            id: r.id,
            signatoryName: r.signatory_name,
            designation: r.designation,
            companyLabel: r.company_label,
            fileName: r.file_name,
            fileUrl: r.file_url,
            isActive: true,
            uploadedBy: r.uploaded_by,
            createdAt: r.created_at,
          }
        : null,
    });
  };

  // POST /catalogue/authorized-signatories
  saveSignatory = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureSignatoryTable();
    const body = req.body || {};
    const signatoryName = String(body.signatoryName || "").trim();
    const designation = String(body.designation || "Authorised Signatory").trim() || "Authorised Signatory";
    const companyLabel = String(body.companyLabel || "FOR LAXMI IDEAL INTERIORS").trim() || "FOR LAXMI IDEAL INTERIORS";
    const fileName = String(body.fileName || "").trim();
    const fileUrl = String(body.fileUrl || "").trim();

    if (!signatoryName || !fileUrl) {
      return res.status(400).json({
        success: false,
        error: { message: "Signatory name and signature file are required." },
      });
    }

    let uploadedBy = "";
    try {
      const userId = req.user?.sub || req.user?.id;
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
        uploadedBy = uRows?.[0]?.full_name || "";
      }
    } catch {
      // ignore
    }

    // Deactivate previous active signatory so the newly uploaded file takes effect across all documents
    await pool.query(`UPDATE shipping_authorized_signatories SET is_active = 0`);

    const id = uuid();
    await pool.query(
      `INSERT INTO shipping_authorized_signatories
        (id, signatory_name, designation, company_label, file_name, file_url, is_active, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      [id, signatoryName, designation, companyLabel, fileName || path.basename(fileUrl), fileUrl, uploadedBy || null]
    );
    return res.status(201).json({ success: true, data: { id } });
  };

  // PUT /catalogue/authorized-signatories/:id/activate
  activateSignatory = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureSignatoryTable();
    const id = String(req.params.id);
    await pool.query(`UPDATE shipping_authorized_signatories SET is_active = 0`);
    await pool.query(`UPDATE shipping_authorized_signatories SET is_active = 1 WHERE id = ?`, [id]);
    return res.json({ success: true });
  };

  // DELETE /catalogue/authorized-signatories/:id
  deleteSignatory = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureSignatoryTable();
    const id = String(req.params.id);
    const [existing] = await pool.query<any[]>(
      `SELECT is_active FROM shipping_authorized_signatories WHERE id = ?`,
      [id]
    );
    await pool.query(`DELETE FROM shipping_authorized_signatories WHERE id = ?`, [id]);
    if (existing?.[0]?.is_active) {
      const [latest] = await pool.query<any[]>(
        `SELECT id FROM shipping_authorized_signatories ORDER BY created_at DESC LIMIT 1`
      );
      if (latest?.[0]?.id) {
        await pool.query(`UPDATE shipping_authorized_signatories SET is_active = 1 WHERE id = ?`, [latest[0].id]);
      }
    }
    return res.json({ success: true });
  };

  private async ensureTable(): Promise<void> {
    if (ShippingInvoiceController.tableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS shipping_invoices (
        id VARCHAR(100) PRIMARY KEY,
        invoice_no VARCHAR(255) DEFAULT NULL,
        invoice_date VARCHAR(50) DEFAULT NULL,
        buyer_name VARCHAR(255) DEFAULT NULL,
        format_id VARCHAR(100) DEFAULT NULL,
        format_name VARCHAR(255) DEFAULT NULL,
        format_file_url VARCHAR(1000) DEFAULT NULL,
        sheets_json LONGTEXT NOT NULL,
        created_by VARCHAR(255) DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    ShippingInvoiceController.tableEnsured = true;
  }

  private async getFormatRow(formatId: string): Promise<any | null> {
    const [rows] = await pool.query<any[]>(
      `SELECT id, format_name, buyer_name, file_name, file_url FROM shipping_invoice_formats WHERE id = ?`,
      [formatId]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  // GET /catalogue/invoice-formats/:id/template
  getFormatTemplate = async (req: Request, res: Response) => {
    const fmt = await this.getFormatRow(String(req.params.id));
    if (!fmt) {
      return res.status(404).json({ success: false, error: { message: "Invoice format not found." } });
    }
    const ext = path.extname(String(fmt.file_name || fmt.file_url)).toLowerCase();
    if (![".xlsx", ".xlsm"].includes(ext)) {
      return res.status(422).json({
        success: false,
        error: {
          message: "Only Excel (.xlsx) formats can be converted into an editable invoice page. Please upload this format as .xlsx.",
        },
      });
    }
    const filePath = resolveUploadPath(fmt.file_url);
    if (!filePath) {
      return res.status(404).json({ success: false, error: { message: "Format file is missing on the server." } });
    }
    const sheets = await parseWorkbookToTemplate(filePath);
    const formSchemas: SheetFormSchema[] = sheets.filter((s) => !s.hidden).map(extractSheetFormSchema);
    return res.json({
      success: true,
      data: {
        formatId: fmt.id,
        formatName: fmt.format_name,
        buyerName: fmt.buyer_name,
        fileUrl: fmt.file_url,
        sheets,
        formSchemas,
      },
    });
  };

  // GET /catalogue/shipping-invoices
  list = async (_req: Request, res: Response) => {
    await this.ensureTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, invoice_no, invoice_date, buyer_name, format_id, format_name, created_by, created_at, updated_at
       FROM shipping_invoices ORDER BY updated_at DESC`
    );
    return res.json({
      success: true,
      data: (rows || []).map((r) => ({
        id: r.id,
        invoiceNo: r.invoice_no,
        invoiceDate: r.invoice_date,
        buyerName: r.buyer_name,
        formatId: r.format_id,
        formatName: r.format_name,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  };

  // GET /catalogue/shipping-invoices/:id
  getOne = async (req: Request, res: Response) => {
    await this.ensureTable();
    const [rows] = await pool.query<any[]>(`SELECT * FROM shipping_invoices WHERE id = ?`, [String(req.params.id)]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Invoice not found." } });
    }
    const r = rows[0];
    let sheets: TemplateSheet[] = [];
    try {
      sheets = JSON.parse(r.sheets_json || "[]");
    } catch {
      sheets = [];
    }
    const formSchemas: SheetFormSchema[] = sheets.filter((s) => !s.hidden).map(extractSheetFormSchema);
    return res.json({
      success: true,
      data: {
        id: r.id,
        invoiceNo: r.invoice_no,
        invoiceDate: r.invoice_date,
        buyerName: r.buyer_name,
        formatId: r.format_id,
        formatName: r.format_name,
        fileUrl: r.format_file_url,
        sheets,
        formSchemas,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      },
    });
  };

  // POST /catalogue/shipping-invoices  |  PUT /catalogue/shipping-invoices/:id
  save = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureTable();
    const body = req.body || {};
    const sheets = Array.isArray(body.sheets) ? body.sheets : [];
    if (sheets.length === 0) {
      return res.status(400).json({ success: false, error: { message: "Invoice content is empty." } });
    }
    const existingId = req.params.id ? String(req.params.id) : "";
    const invoiceNo = String(body.invoiceNo || "").trim() || null;
    const invoiceDate = String(body.invoiceDate || "").trim() || null;

    if (existingId) {
      await pool.query(
        `UPDATE shipping_invoices SET invoice_no = ?, invoice_date = ?, sheets_json = ? WHERE id = ?`,
        [invoiceNo, invoiceDate, JSON.stringify(sheets), existingId]
      );
      return res.json({ success: true, data: { id: existingId } });
    }

    let createdBy = "";
    try {
      const userId = req.user?.sub || req.user?.id;
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
        createdBy = uRows?.[0]?.full_name || "";
      }
    } catch {
      // ignore
    }

    const id = uuid();
    await pool.query(
      `INSERT INTO shipping_invoices
        (id, invoice_no, invoice_date, buyer_name, format_id, format_name, format_file_url, sheets_json, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        invoiceNo,
        invoiceDate,
        String(body.buyerName || "").trim() || null,
        String(body.formatId || "").trim() || null,
        String(body.formatName || "").trim() || null,
        String(body.fileUrl || "").trim() || null,
        JSON.stringify(sheets),
        createdBy || null,
      ]
    );
    return res.status(201).json({ success: true, data: { id } });
  };

  // DELETE /catalogue/shipping-invoices/:id
  remove = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureTable();
    await pool.query(`DELETE FROM shipping_invoices WHERE id = ?`, [String(req.params.id)]);
    return res.json({ success: true });
  };

  // GET /catalogue/shipping-invoices/:id/export  -> original format file with edited values written in
  exportExcel = async (req: Request, res: Response) => {
    await this.ensureTable();
    const [rows] = await pool.query<any[]>(`SELECT * FROM shipping_invoices WHERE id = ?`, [String(req.params.id)]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Invoice not found." } });
    }
    const r = rows[0];
    const filePath = resolveUploadPath(r.format_file_url);
    if (!filePath) {
      return res.status(404).json({ success: false, error: { message: "Original format file is missing." } });
    }
    let sheets: TemplateSheet[] = [];
    try {
      sheets = JSON.parse(r.sheets_json || "[]");
    } catch {
      sheets = [];
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(filePath);
    for (const sheet of sheets) {
      const ws = wb.getWorksheet(sheet.name);
      if (!ws) continue;
      for (const [key, cell] of Object.entries(sheet.cells || {})) {
        if (!cell || cell.v === cell.ov) continue;
        const [rr, cc] = key.split(",").map((n) => parseInt(n, 10));
        const target = ws.getCell(rr, cc);
        const raw = String(cell.v ?? "");
        const num = raw.trim() !== "" && /^-?\d+(\.\d+)?$/.test(raw.trim()) ? Number(raw.trim()) : null;
        target.value = num !== null ? num : raw;
      }
    }

    // If an active Authorized Signatory image is configured in Masters, replace embedded signature images in the workbook
    try {
      const activeSig = await this.getActiveSignatoryRow();
      const sigPath = activeSig?.file_url ? resolveUploadPath(activeSig.file_url) : null;
      if (sigPath) {
        const sigBuf = fs.readFileSync(sigPath);
        const rawExt = path.extname(sigPath).replace(".", "").toLowerCase();
        const ext = rawExt === "jpg" ? "jpeg" : rawExt === "png" || rawExt === "jpeg" ? rawExt : "png";
        const mediaArr: any[] = (wb as any).model?.media || [];
        for (const m of mediaArr) {
          if (m && m.type === "image") {
            m.buffer = sigBuf;
            m.extension = ext;
          }
        }
      }
    } catch {
      // keep original embedded signature if replacement fails
    }

    const buffer = await wb.xlsx.writeBuffer();
    const safeName = `Invoice_${String(r.invoice_no || r.id).replace(/[^a-zA-Z0-9_-]+/g, "_")}.xlsx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    return res.send(Buffer.from(buffer as ArrayBuffer));
  };

  // =========================================================================
  // 10. LAXMI GALLERY — PHOTO OFFER EXCEL EXPORT (EXACT FORMAT WITH IMAGES)
  // =========================================================================
  private resolveImageForExcel = async (
    rawUrl?: string | null
  ): Promise<{ buffer: Buffer; extension: "png" | "jpeg" } | null> => {
    const src = String(rawUrl || "").trim();
    if (!src) return null;

    // 1. Data URI (base64)
    const dataMatch = src.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (dataMatch) {
      const extRaw = dataMatch[1].toLowerCase();
      if (extRaw === "webp") return null; // ExcelJS supports png/jpeg
      const ext: "png" | "jpeg" = extRaw === "png" ? "png" : "jpeg";
      try {
        return { buffer: Buffer.from(dataMatch[2], "base64"), extension: ext };
      } catch {
        return null;
      }
    }

    // 2. Local /uploads/... file path
    if (src.startsWith("/uploads/") || src.includes("/uploads/")) {
      const idx = src.indexOf("/uploads/");
      const rel = src.slice(idx);
      const localPath = resolveUploadPath(rel);
      if (localPath && fs.existsSync(localPath)) {
        const extRaw = path.extname(localPath).replace(".", "").toLowerCase();
        if (extRaw === "png" || extRaw === "jpg" || extRaw === "jpeg") {
          return {
            buffer: fs.readFileSync(localPath),
            extension: extRaw === "png" ? "png" : "jpeg",
          };
        }
      }
    }

    // 3. Remote http(s) URL
    if (/^https?:\/\//i.test(src)) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(src, { signal: controller.signal });
        clearTimeout(timer);
        if (!resp.ok) return null;
        const ct = (resp.headers.get("content-type") || "").toLowerCase();
        const arrBuf = await resp.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        if (buf.length === 0) return null;
        const isPng = ct.includes("png") || /\.png(\?|$)/i.test(src);
        return { buffer: buf, extension: isPng ? "png" : "jpeg" };
      } catch {
        return null;
      }
    }

    return null;
  };

  exportPhotoOfferExcel = async (req: Request, res: Response) => {
    const products: any[] = Array.isArray(req.body?.products) ? req.body.products : [];
    const customerName = String(req.body?.customerName || "").trim();
    const deckTitle = String(req.body?.deckTitle || "PHOTO_OFFER").trim();
    const paymentTerms = String(req.body?.paymentTerms || "").trim();

    if (products.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: "No products provided for Photo Offer Excel export." },
      });
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = "Laxmi Ideal Interiors";
    wb.created = new Date();

    const ws = wb.addWorksheet("Sheet1", {
      views: [{ state: "frozen", ySplit: 9 }],
    });

    // Exact 14 column widths matching original PHOTO OFFER sheet (A through N)
    ws.columns = [
      { key: "A", width: 54.86 }, // Category + Logo + Company block
      { key: "B", width: 17.29 }, // Sub Category
      { key: "C", width: 22.01 }, // Image
      { key: "D", width: 14.0 },  // Product ID
      { key: "E", width: 16.0 },  // Collection Name
      { key: "F", width: 12.0 },  // Color
      { key: "G", width: 26.0 },  // Material
      { key: "H", width: 17.71 }, // Size (CM)
      { key: "I", width: 21.29 }, // Product Name
      { key: "J", width: 20.0 },  // Original Selling Price
      { key: "K", width: 20.0 },  // Shared Selling Price
      { key: "L", width: 22.29 }, // Metal Finish
      { key: "M", width: 24.29 }, // Wood Finish
      { key: "N", width: 20.14 }, // CBM
    ];

    const today = new Date();
    const dd = String(today.getDate()).padStart(2, "0");
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const yyyy = today.getFullYear();
    const dateStr = `${dd}-${mm}-${yyyy}`;

    // Row 1: Original Logo (A1:A2) + Original Header Banner (B1:J1) + Date (M1:N1)
    ws.getRow(1).height = 56.25;
    ws.mergeCells("J1:L1");
    ws.mergeCells("M1:N1");
    const dateCell = ws.getCell("M1");
    dateCell.value = `DATE : ${dateStr}`;
    dateCell.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF008000" } };
    dateCell.alignment = { vertical: "middle", horizontal: "center" };

    // Embed exact original Laxmi Ideal Interiors logo (366x101 px) at A1:A2
    const candidateLogos = [
      path.resolve(process.cwd(), "uploads/photo_offer_logo.jpeg"),
      path.resolve(__dirname, "../../../../../../backend/uploads/photo_offer_logo.jpeg"),
      path.resolve(process.cwd(), "../frontend/public/logo.jpg"),
    ];
    const logoFile = candidateLogos.find((p) => fs.existsSync(p));
    if (logoFile) {
      try {
        const logoBuf = fs.readFileSync(logoFile);
        const logoId = wb.addImage({
          buffer: logoBuf as any,
          extension: "jpeg",
        });
        ws.addImage(logoId, {
          tl: { col: 0, row: 0 },
          ext: { width: 366, height: 101 },
        });
      } catch {
        // continue without logo if unreadable
      }
    }

    // Embed exact original header banner (895x71 px) at B1:J1
    const candidateBanners = [
      path.resolve(process.cwd(), "uploads/photo_offer_banner.jpeg"),
      path.resolve(__dirname, "../../../../../../backend/uploads/photo_offer_banner.jpeg"),
    ];
    const bannerFile = candidateBanners.find((p) => fs.existsSync(p));
    if (bannerFile) {
      try {
        const bannerBuf = fs.readFileSync(bannerFile);
        const bannerId = wb.addImage({
          buffer: bannerBuf as any,
          extension: "jpeg",
        });
        ws.addImage(bannerId, {
          tl: { col: 1, row: 0 },
          ext: { width: 895, height: 71 },
        });
      } catch {
        // continue without banner if unreadable
      }
    }

    // Row 2: PHOTO OFFER title merged across A2:N2 (Calibri 20pt Bold Green #008000)
    ws.getRow(2).height = 31.5;
    ws.mergeCells("A2:N2");
    const titleCell = ws.getCell("A2");
    titleCell.value = "PHOTO OFFER";
    titleCell.font = { name: "Calibri", size: 20, bold: true, color: { argb: "FF008000" } };
    titleCell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

    // Rows 3-7: Full-width solid green band (#008000) across A3:N7 with EB Garamond 12pt Bold White
    const greenFill: ExcelJS.Fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF008000" },
    };
    const greenTextFont: Partial<ExcelJS.Font> = {
      name: "EB Garamond",
      size: 12,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };

    const leftLines = [
      "LAXMI IDEAL INTERIORS",
      "Jaipur (India)",
      "Email: sales@laxmiexport.com",
      "Web: www.laxmiidealinteriors.com",
      "Mob:- +91 99825 55559",
    ];
    const midLines = [
      "PRICES: FOB MUNDRA PORT",
      "VALIDITY: 6 MONTHS",
      "MOQ: MIX ITEMS IN A CONTAINER",
      `PAYMENT TERMS: ${paymentTerms}`,
      "DELIVERY  : 90 DAYS",
    ];

    for (let i = 0; i < 5; i++) {
      const rNum = 3 + i;
      const row = ws.getRow(rNum);
      row.height = 21.75;

      // Paint entire row A..N solid green #008000 so there are zero white gaps
      for (let colIdx = 1; colIdx <= 14; colIdx++) {
        const c = row.getCell(colIdx);
        c.fill = greenFill;
        c.font = greenTextFont;
        c.alignment = { vertical: "middle", horizontal: "left" };
      }

      // Merge left info block (A:C), commercial terms block (D:L), and buyer block (M:N)
      ws.mergeCells(`A${rNum}:C${rNum}`);
      ws.mergeCells(`D${rNum}:L${rNum}`);
      ws.mergeCells(`M${rNum}:N${rNum}`);

      ws.getCell(`A${rNum}`).value = leftLines[i];
      ws.getCell(`D${rNum}`).value = midLines[i];
      if (i === 0) {
        ws.getCell(`M${rNum}`).value = customerName ? `BUYER NAME: ${customerName}` : "BUYER NAME:";
      }
    }

    // Row 8: Spacer
    ws.getRow(8).height = 14;

    // Row 9: Frozen Table Header (exact 14 columns, height 60, Proxima Nova Bold)
    const headers = [
      "Category",
      "Sub Category",
      "Image",
      "Product ID",
      "Collection Name",
      "Color",
      "Material",
      "Size (CM)",
      "Product Name",
      "Original Selling Price",
      "Shared Selling Price",
      "Metal Finish",
      "Wood Finish",
      "CBM",
    ];
    const headerRow = ws.getRow(9);
    headerRow.height = 60;
    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: "thin", color: { argb: "FFD1D5DB" } },
      bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
      left: { style: "thin", color: { argb: "FFD1D5DB" } },
      right: { style: "thin", color: { argb: "FFD1D5DB" } },
    };

    headers.forEach((h, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = h;
      cell.font = { name: "Proxima Nova", size: 11, bold: true, color: { argb: "FF000000" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: idx % 2 === 0 ? "FFF3F6F4" : "FFEEEEEE" },
      };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = thinBorder;
    });

    const whiteFill: ExcelJS.Fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFFFFFFF" },
    };

    // Rows 10+: Product rows (exact original height 146.75, Proxima Nova 11pt centered)
    for (let i = 0; i < products.length; i++) {
      const p = products[i] || {};
      const rNum = 10 + i;
      const row = ws.getRow(rNum);
      row.height = 146.75;

      // Resolve primary product image URL
      let primaryImgUrl = "";
      if (Array.isArray(p.images) && p.images.length > 0) {
        const mainObj = p.images.find((im: any) => im && typeof im === "object" && im.isMain) || p.images[0];
        primaryImgUrl =
          typeof mainObj === "string"
            ? mainObj
            : String(mainObj?.previewUrl || mainObj?.url || mainObj?.src || "");
      }
      if (!primaryImgUrl && typeof p.image === "string") {
        primaryImgUrl = p.image;
      }

      const rawPrice = Number(p.fobPriceUsd ?? p.sellingPrice ?? 0);
      const origPriceStr =
        rawPrice > 0
          ? `USD ${Number.isInteger(rawPrice) ? rawPrice : Number(rawPrice.toFixed(2))} per-piece`
          : "";
      const sharedPriceStr = rawPrice > 0 ? `USD ${rawPrice.toFixed(1)} per-piece` : "";
      const cbmNum = Number(p.cbm || 0);

      const vals: (string | number)[] = [
        String(p.category || "Furniture"),
        String(p.subCategory || ""),
        "", // Column C holds embedded image
        String(p.sku || p.id || ""),
        String(p.collectionName || ""),
        String(p.color || ""),
        String(p.material || ""),
        String(p.sizeCm || p.dimensions || ""),
        String(p.name || ""),
        origPriceStr,
        sharedPriceStr,
        String(p.metalFinish || ""),
        String(p.woodFinish || ""),
        cbmNum,
      ];

      vals.forEach((v, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        cell.value = v;
        cell.fill = whiteFill;
        cell.font = { name: "Proxima Nova", size: 11, color: { argb: "FF000000" } };
        cell.alignment = {
          vertical: "middle",
          horizontal: "center",
          wrapText: true,
        };
        cell.border = thinBorder;
        if (cIdx === 13) {
          cell.numFmt = "0.000";
        }
      });

      // Embed real product photo into Column C
      if (primaryImgUrl) {
        const resolved = await this.resolveImageForExcel(primaryImgUrl);
        if (resolved) {
          try {
            const imgId = wb.addImage({
              buffer: resolved.buffer as any,
              extension: resolved.extension,
            });
            ws.addImage(imgId, {
              tl: { col: 2.06, row: rNum - 1 + 0.06 },
              ext: { width: 146, height: 176 },
            });
          } catch {
            // skip corrupt image gracefully
          }
        }
      }
    }

    const buffer = await wb.xlsx.writeBuffer();
    const safeTitle = (customerName ? `${customerName}_` : "") + deckTitle.replace(/[^a-zA-Z0-9_-]+/g, "_");
    const fileName = `${safeTitle}_PHOTO_OFFER_${yyyy}-${mm}-${dd}.xlsx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(Buffer.from(buffer as ArrayBuffer));
  };

  // =========================================================================
  // 11. PRODUCTION — SAMPLING MANAGEMENT (REQUESTS, LIST & TRACKER)
  // =========================================================================
  private static samplingTableEnsured = false;

  private ensureSamplingTable = async () => {
    if (ShippingInvoiceController.samplingTableEnsured) return;
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS production_sampling_requests (
        id VARCHAR(64) PRIMARY KEY,
        sample_no VARCHAR(64) NOT NULL,
        buyer_id VARCHAR(100) DEFAULT NULL,
        buyer_name VARCHAR(255) NOT NULL,
        alias_name VARCHAR(255) DEFAULT NULL,
        sample_name VARCHAR(255) NOT NULL,
        sample_size VARCHAR(150) DEFAULT NULL,
        material VARCHAR(255) DEFAULT NULL,
        quantity INT DEFAULT 1,
        completion_date VARCHAR(30) DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        images_json LONGTEXT DEFAULT NULL,
        wood_finish VARCHAR(255) DEFAULT NULL,
        metal_finish VARCHAR(255) DEFAULT NULL,
        status VARCHAR(40) NOT NULL DEFAULT 'Not Started',
        created_by VARCHAR(150) DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_sampling_status (status),
        INDEX idx_sampling_created (created_at)
      )
    `);
    for (const colSql of [
      "ALTER TABLE production_sampling_requests ADD COLUMN alias_name VARCHAR(255) DEFAULT NULL",
      "ALTER TABLE production_sampling_requests ADD COLUMN material VARCHAR(255) DEFAULT NULL",
      "ALTER TABLE production_sampling_requests ADD COLUMN wood_finish VARCHAR(255) DEFAULT NULL",
      "ALTER TABLE production_sampling_requests ADD COLUMN metal_finish VARCHAR(255) DEFAULT NULL",
    ]) {
      try {
        await pool.execute(colSql);
      } catch (err: any) {
        if (err?.errno !== 1060) {
          console.error("Failed to ensure production_sampling_requests finish column:", err?.message || err);
        }
      }
    }
    ShippingInvoiceController.samplingTableEnsured = true;
  };

  private mapSamplingRow = (r: any) => {
    let images: string[] = [];
    try {
      const parsed = JSON.parse(r.images_json || "[]");
      if (Array.isArray(parsed)) images = parsed.filter((u) => typeof u === "string" && u.trim() !== "");
    } catch {
      images = [];
    }
    return {
      id: String(r.id),
      sampleNo: String(r.sample_no || ""),
      buyerId: r.buyer_id ? String(r.buyer_id) : null,
      buyerName: String(r.buyer_name || ""),
      aliasName: String(r.alias_name || ""),
      sampleName: String(r.sample_name || ""),
      sampleSize: String(r.sample_size || ""),
      material: String(r.material || ""),
      quantity: Number(r.quantity || 0),
      completionDate: String(r.completion_date || ""),
      woodFinish: String(r.wood_finish || ""),
      metalFinish: String(r.metal_finish || ""),
      notes: String(r.notes || ""),
      images,
      status: (
        r.status === "Planned" ||
        r.status === "Under Production" ||
        r.status === "Completed" ||
        r.status === "Approved" ||
        r.status === "Not Approved"
          ? r.status
          : "Not Started"
      ) as "Not Started" | "Planned" | "Under Production" | "Completed" | "Approved" | "Not Approved",
      createdBy: r.created_by ? String(r.created_by) : null,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  };

  listSamplingRequests = async (_req: Request, res: Response) => {
    await this.ensureSamplingTable();
    const [rows] = await pool.query<any[]>(
      `SELECT * FROM production_sampling_requests ORDER BY created_at DESC`
    );
    return res.json({ success: true, data: (rows || []).map(this.mapSamplingRow) });
  };

  getSamplingRequest = async (req: Request, res: Response) => {
    await this.ensureSamplingTable();
    const id = String(req.params.id || "").trim();
    const [rows] = await pool.query<any[]>(
      `SELECT * FROM production_sampling_requests WHERE id = ? LIMIT 1`,
      [id]
    );
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Sample not found." } });
    }
    return res.json({ success: true, data: this.mapSamplingRow(rows[0]) });
  };

  saveSamplingRequest = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureSamplingTable();
    const body = req.body || {};
    const paramId = String(req.params.id || "").trim();
    const id = paramId || String(body.id || "").trim() || uuid();
    const buyerId = body.buyerId ? String(body.buyerId).trim() : null;
    const buyerName = String(body.buyerName || "").trim();
    const aliasName = String(body.aliasName || "").trim();
    const sampleName = String(body.sampleName || "").trim();
    const sampleSize = String(body.sampleSize || "").trim();
    const material = String(body.material || "").trim();
    const quantity = Math.max(0, Number(body.quantity || 0) || 0);
    const completionDate = String(body.completionDate || "").trim();
    const woodFinish = String(body.woodFinish || "").trim();
    const metalFinish = String(body.metalFinish || "").trim();
    const notes = String(body.notes || "").trim();
    const images: string[] = Array.isArray(body.images)
      ? body.images.map((u: any) => String(u || "").trim()).filter(Boolean)
      : [];
    const createdBy = String(req.user?.email || req.user?.sub || "").trim() || null;

    if (!buyerName || !sampleName) {
      return res.status(400).json({
        success: false,
        error: { message: "Buyer Name and Sample Name are required." },
      });
    }

    // Check existing record to preserve sample_no and status on edit; new samples always start as "Not Started"
    const [existing] = await pool.query<any[]>(
      `SELECT sample_no, status FROM production_sampling_requests WHERE id = ? LIMIT 1`,
      [id]
    );
    const existingStatus = existing?.[0]?.status ? String(existing[0].status) : "";
    const status =
      existingStatus === "Planned" ||
      existingStatus === "Under Production" ||
      existingStatus === "Completed" ||
      existingStatus === "Approved" ||
      existingStatus === "Not Approved"
        ? existingStatus
        : "Not Started";
    let sampleNo = existing?.[0]?.sample_no ? String(existing[0].sample_no) : "";
    if (!sampleNo) {
      const [cntRows] = await pool.query<any[]>(
        `SELECT COUNT(*) AS cnt FROM production_sampling_requests`
      );
      const nextNum = Number(cntRows?.[0]?.cnt || 0) + 1;
      sampleNo = `SMP-${new Date().getFullYear()}-${String(nextNum).padStart(3, "0")}`;
    }

    await pool.execute(
      `INSERT INTO production_sampling_requests
        (id, sample_no, buyer_id, buyer_name, alias_name, sample_name, sample_size, material, quantity, completion_date, wood_finish, metal_finish, notes, images_json, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         buyer_id = VALUES(buyer_id),
         buyer_name = VALUES(buyer_name),
         alias_name = VALUES(alias_name),
         sample_name = VALUES(sample_name),
         sample_size = VALUES(sample_size),
         material = VALUES(material),
         quantity = VALUES(quantity),
         completion_date = VALUES(completion_date),
         wood_finish = VALUES(wood_finish),
         metal_finish = VALUES(metal_finish),
         notes = VALUES(notes),
         images_json = VALUES(images_json),
         status = VALUES(status),
         updated_at = CURRENT_TIMESTAMP`,
      [
        id,
        sampleNo,
        buyerId,
        buyerName,
        aliasName,
        sampleName,
        sampleSize,
        material,
        quantity,
        completionDate,
        woodFinish,
        metalFinish,
        notes,
        JSON.stringify(images),
        status,
        createdBy,
      ]
    );

    const [saved] = await pool.query<any[]>(
      `SELECT * FROM production_sampling_requests WHERE id = ? LIMIT 1`,
      [id]
    );
    return res.json({ success: true, data: this.mapSamplingRow(saved[0]) });
  };

  updateSamplingStatus = async (req: Request, res: Response) => {
    await this.ensureSamplingTable();
    const id = String(req.params.id || "").trim();
    const rawStatus = String(req.body?.status || "").trim();
    const normalizedStatus = rawStatus === "Not Started Yet" ? "Not Started" : rawStatus;
    if (!["Not Started", "Planned", "Under Production", "Completed", "Approved", "Not Approved"].includes(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        error: { message: "Status must be Not Started, Planned, Under Production, Completed, Approved, or Not Approved." },
      });
    }
    await pool.execute(
      `UPDATE production_sampling_requests SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [normalizedStatus, id]
    );
    const [saved] = await pool.query<any[]>(
      `SELECT * FROM production_sampling_requests WHERE id = ? LIMIT 1`,
      [id]
    );
    if (!saved || saved.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Sample not found." } });
    }
    return res.json({ success: true, data: this.mapSamplingRow(saved[0]) });
  };

  deleteSamplingRequest = async (req: Request, res: Response) => {
    await this.ensureSamplingTable();
    const id = String(req.params.id || "").trim();
    await pool.execute(`DELETE FROM production_sampling_requests WHERE id = ?`, [id]);
    return res.json({ success: true, data: { deleted: true } });
  };

  // ========================
  // Laxmi Gallery: Product Technical Library
  // ========================
  private static technicalLibraryEnsured = false;

  private ensureTechnicalLibraryTable = async () => {
    if (ShippingInvoiceController.technicalLibraryEnsured) return;
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS product_technical_library (
        product_id VARCHAR(120) PRIMARY KEY,
        technical_drawing_url LONGTEXT DEFAULT NULL,
        technical_drawing_name VARCHAR(255) DEFAULT NULL,
        cutting_list_url LONGTEXT DEFAULT NULL,
        cutting_list_name VARCHAR(255) DEFAULT NULL,
        qc_points_url LONGTEXT DEFAULT NULL,
        qc_points_name VARCHAR(255) DEFAULT NULL,
        callout_points_url LONGTEXT DEFAULT NULL,
        callout_points_name VARCHAR(255) DEFAULT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    ShippingInvoiceController.technicalLibraryEnsured = true;
  };

  listTechnicalLibrary = async (_req: Request, res: Response) => {
    await this.ensureTechnicalLibraryTable();
    const [rows] = await pool.query<any[]>(`SELECT * FROM product_technical_library`);
    const map: Record<string, any> = {};
    for (const r of rows || []) {
      map[String(r.product_id)] = {
        productId: String(r.product_id),
        technical_drawing: r.technical_drawing_url
          ? { url: String(r.technical_drawing_url), name: String(r.technical_drawing_name || "Technical Drawing") }
          : null,
        cutting_list: r.cutting_list_url
          ? { url: String(r.cutting_list_url), name: String(r.cutting_list_name || "Cutting List") }
          : null,
        qc_points: r.qc_points_url
          ? { url: String(r.qc_points_url), name: String(r.qc_points_name || "QC Points") }
          : null,
        callout_points: r.callout_points_url
          ? { url: String(r.callout_points_url), name: String(r.callout_points_name || "Call Out Points") }
          : null,
        updatedAt: r.updated_at,
      };
    }
    return res.json({ success: true, data: map });
  };

  updateTechnicalLibraryDoc = async (req: Request, res: Response) => {
    await this.ensureTechnicalLibraryTable();
    const productId = String(req.params.productId || "").trim();
    const docType = String(req.body?.docType || "").trim();
    const url = req.body?.url ? String(req.body.url).trim() : null;
    const fileName = req.body?.fileName ? String(req.body.fileName).trim() : null;

    const columnMap: Record<string, { urlCol: string; nameCol: string }> = {
      technical_drawing: { urlCol: "technical_drawing_url", nameCol: "technical_drawing_name" },
      cutting_list: { urlCol: "cutting_list_url", nameCol: "cutting_list_name" },
      qc_points: { urlCol: "qc_points_url", nameCol: "qc_points_name" },
      callout_points: { urlCol: "callout_points_url", nameCol: "callout_points_name" },
    };

    const cols = columnMap[docType];
    if (!productId || !cols) {
      return res.status(400).json({
        success: false,
        error: { message: "Valid productId and docType (technical_drawing, cutting_list, qc_points, callout_points) are required." },
      });
    }

    await pool.execute(
      `INSERT INTO product_technical_library (product_id, ${cols.urlCol}, ${cols.nameCol})
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         ${cols.urlCol} = VALUES(${cols.urlCol}),
         ${cols.nameCol} = VALUES(${cols.nameCol}),
         updated_at = CURRENT_TIMESTAMP`,
      [productId, url, fileName]
    );

    const [rows] = await pool.query<any[]>(
      `SELECT * FROM product_technical_library WHERE product_id = ? LIMIT 1`,
      [productId]
    );
    const r = rows?.[0];
    return res.json({
      success: true,
      data: r
        ? {
            productId: String(r.product_id),
            technical_drawing: r.technical_drawing_url
              ? { url: String(r.technical_drawing_url), name: String(r.technical_drawing_name || "Technical Drawing") }
              : null,
            cutting_list: r.cutting_list_url
              ? { url: String(r.cutting_list_url), name: String(r.cutting_list_name || "Cutting List") }
              : null,
            qc_points: r.qc_points_url
              ? { url: String(r.qc_points_url), name: String(r.qc_points_name || "QC Points") }
              : null,
            callout_points: r.callout_points_url
              ? { url: String(r.callout_points_url), name: String(r.callout_points_name || "Call Out Points") }
              : null,
            updatedAt: r.updated_at,
          }
        : null,
    });
  };
}
