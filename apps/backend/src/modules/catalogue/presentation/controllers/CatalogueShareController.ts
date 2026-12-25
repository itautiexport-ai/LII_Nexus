import { ForbiddenError } from "../../../../core/domain/errors/DomainError";
import { isSystemAdminUser } from "../../../../shared/middlewares/rbac.middleware";
import { catalogueRecordService, publicCatalogueProduct } from "../../application/services/CatalogueRecordService";
import { Request, Response } from "express";
import crypto from "crypto";
import { v4 as uuid } from "uuid";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { AuthenticatedRequest } from "../../../../shared/middlewares/auth.middleware";
import { NotificationService } from "../../../notifications/application/services/NotificationService";
import { MySqlNotificationRepository } from "../../../notifications/infrastructure/repositories/MySqlNotificationRepository";

export class CatalogueShareController {
  private notificationService: NotificationService;
  private static productsTableEnsured = false;
  private static templatesTableEnsured = false;
  private static documentsTableEnsured = false;

  private static invoiceFormatsTableEnsured = false;

  constructor() {
    this.notificationService = new NotificationService(new MySqlNotificationRepository());
  }

  createSharedDeck = async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.sub || req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: "Unauthorized" } });
    }

    const {
      title = "Curated Product Showcase",
      customerName = "",
      themeId = "obsidian",
      includePricing = true,
      fieldsConfig = null,
      products = [],
    } = req.body;

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ success: false, error: { message: "At least one product is required to generate a presentation deck." } });
    }

    const ids=[...new Set<string>(products.map((product:any)=>String(product.id)))];
    if(ids.length>3000)return res.status(400).json({success:false,error:{message:'Too many products.'}});
    const [sourceProducts]=await pool.query<any[]>('SELECT id,product_json FROM catalogue_products WHERE id IN (?) AND deleted_at IS NULL',[ids]);
    if(sourceProducts.length!==ids.length)return res.status(400).json({success:false,error:{message:'Some selected products are missing or deleted. Reload first.'}});
    const currentProducts=ids.map(id=>{const row=sourceProducts.find(p=>p.id===id)!;return {...(typeof row.product_json==='string'?JSON.parse(row.product_json):row.product_json),id};});

    // Lookup user's name
    let creatorName = "Team Member";
    try {
      const [uRows] = await pool.query<any[]>("SELECT full_name FROM users WHERE id = ?", [userId]);
      if (uRows.length > 0 && uRows[0].full_name) {
        creatorName = uRows[0].full_name;
      }
    } catch {
      // fallback
    }

    const id = uuid();
    const token = crypto.randomBytes(16).toString("hex");

    await pool.query(
      `INSERT INTO catalogue_shared_decks
       (id, token, title, customer_name, theme_id, include_pricing, fields_config_json, products_json, created_by_user_id, created_by_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        token,
        title,
        customerName.trim(),
        themeId,
        includePricing ? 1 : 0,
        fieldsConfig ? JSON.stringify(fieldsConfig) : null,
        JSON.stringify(currentProducts.map(product => publicCatalogueProduct(product, Boolean(includePricing)))),
        userId,
        creatorName,
      ]
    );

    return res.status(201).json({
      success: true,
      data: {
        id,
        token,
        title,
        customerName: customerName.trim(),
        themeId,
        includePricing: Boolean(includePricing),
        fieldsConfig,
        shareUrl: `/view-deck/${token}`,
        createdByName: creatorName,
        createdAt: new Date(),
      },
    });
  };

  getSharedDeckByToken = async (req: Request, res: Response) => {
    await catalogueRecordService.authorizeToken(req.params.token, req.get("X-Catalogue-Passcode"));
    const { token } = req.params;
    if (!token) {
      return res.status(400).json({ success: false, error: { message: "Token is required." } });
    }

    const [rows] = await pool.query<any[]>(
      `SELECT id, token, title, customer_name, theme_id, include_pricing, fields_config_json, products_json,
              created_by_user_id, created_by_name, view_count, last_viewed_at, created_at
       FROM catalogue_shared_decks
       WHERE token = ?`,
      [token]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Presentation deck not found or link has expired." } });
    }

    const deck = rows[0];
    let parsedProducts = [];
    try {
      parsedProducts = JSON.parse(deck.products_json || "[]");
    } catch {
      parsedProducts = [];
    }

    const ids=parsedProducts.map((product:any)=>product.id).filter(Boolean);
    if(ids.length){
      const [current]=await pool.query<any[]>('SELECT id,product_json,deleted_at FROM catalogue_products WHERE id IN (?)',[ids]);
      parsedProducts=parsedProducts.map((product:any)=>{
        const row=current.find(item=>item.id===product.id);
        if(row?.deleted_at)return null;
        return row?{...(typeof row.product_json==='string'?JSON.parse(row.product_json):row.product_json),id:row.id}:product;
      }).filter(Boolean);
    }
    parsedProducts = parsedProducts.map((product: any) => publicCatalogueProduct(product, Boolean(deck.include_pricing)));

    let parsedFieldsConfig = null;
    try {
      if (deck.fields_config_json) {
        parsedFieldsConfig = JSON.parse(deck.fields_config_json);
      }
    } catch {
      parsedFieldsConfig = null;
    }

    return res.json({
      success: true,
      data: {
        id: deck.id,
        token: deck.token,
        title: deck.title,
        customerName: deck.customer_name,
        themeId: deck.theme_id,
        includePricing: Boolean(deck.include_pricing),
        fieldsConfig: parsedFieldsConfig,
        products: parsedProducts,
        createdByName: deck.created_by_name,
        viewCount: deck.view_count,
        lastViewedAt: deck.last_viewed_at,
        createdAt: deck.created_at,
      },
    });
  };

  recordDeckView = async (req: Request, res: Response) => {
    await catalogueRecordService.authorizeToken(req.params.token, req.get("X-Catalogue-Passcode"));
    const { token } = req.params;
    if (!token) {
      return res.status(400).json({ success: false, error: { message: "Token is required." } });
    }

    const [rows] = await pool.query<any[]>(
      `SELECT id, token, title, customer_name, created_by_user_id, created_by_name, view_count
       FROM catalogue_shared_decks
       WHERE token = ?`,
      [token]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, error: { message: "Deck not found." } });
    }

    const deck = rows[0];
    const newViewCount = (deck.view_count || 0) + 1;
    const now = new Date();

    // Update view count and last viewed timestamp
    await pool.query(
      `UPDATE catalogue_shared_decks SET view_count = view_count + 1, last_viewed_at = ? WHERE id = ?`,
      [now, deck.id]
    );

    // Record view log
    const viewerIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || null;
    const userAgent = req.headers["user-agent"] || null;

    try {
      await pool.query(
        `INSERT INTO catalogue_deck_views (id, deck_id, viewer_ip, user_agent, viewed_at)
         VALUES (?, ?, ?, ?, ?)`,
        [uuid(), deck.id, viewerIp ? viewerIp.slice(0, 64) : null, userAgent ? userAgent.slice(0, 500) : null, now]
      );
    } catch (e) {
      console.warn("Failed to insert into catalogue_deck_views:", e);
    }

    // Trigger in-app notification to the deck's creator
    try {
      const buyerInfo = deck.customer_name ? `Buyer "${deck.customer_name}"` : "A buyer";
      await this.notificationService.notify({
        type: "catalogue_deck_viewed" as any,
        module: "crm",
        referenceType: "catalogue_deck",
        referenceId: deck.id,
        title: `👀 Buyer Opened Presentation: ${deck.customer_name ? deck.customer_name + " - " : ""}${deck.title}`,
        description: `${buyerInfo} just opened your shared presentation link. (Total views: ${newViewCount})`,
        priority: "high",
        assignedUserId: deck.created_by_user_id,
        actionLabel: "View Presentation",
        actionUrl: `/view-deck/${deck.token}`,
      });
    } catch (err) {
      console.error("Failed to send deck view notification:", err);
    }

    return res.json({
      success: true,
      data: {
        viewCount: newViewCount,
        lastViewedAt: now,
      },
    });
  };

  getMySharedDecks = async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.sub || req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, error: { message: "Unauthorized" } });
    }

    const [rows] = await pool.query<any[]>(
      `SELECT id, token, title, customer_name, theme_id, include_pricing,
              view_count, last_viewed_at, created_at
       FROM catalogue_shared_decks
       WHERE created_by_user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId]
    );

    return res.json({
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        token: r.token,
        title: r.title,
        customerName: r.customer_name,
        themeId: r.theme_id,
        includePricing: Boolean(r.include_pricing),
        shareUrl: `/view-deck/${r.token}`,
        viewCount: r.view_count,
        lastViewedAt: r.last_viewed_at,
        createdAt: r.created_at,
      })),
    });
  };

  requestCatalogueApproval = async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.sub || req.user?.id || "";
    const record=await catalogueRecordService.get(String(req.body?.catalogueId||''));
    if(record.createdById!==userId&&!await isSystemAdminUser(userId))throw new ForbiddenError();
    req.body={catalogueId:record.id,catalogueName:record.catalogueName,buyerCompany:record.buyerCompany,productCount:record.productCount};
    const {
      catalogueId = "",
      catalogueName = "Untitled Catalogue",
      buyerCompany = "",
      productCount = 0,
    } = req.body || {};

    let requesterName = "Team Member";
    try {
      if (userId) {
        const [uRows] = await pool.query<any[]>("SELECT full_name, email FROM users WHERE id = ?", [userId]);
        if (uRows.length > 0) {
          requesterName = uRows[0].full_name || uRows[0].email || requesterName;
        }
      }
    } catch {
      // fallback
    }

    let notifiedAdmins = 0;
    try {
      const [admins] = await pool.query<any[]>(
        `SELECT DISTINCT u.id
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE r.name = 'System Admin' OR u.email = 'admin@liinexus.com'`
      );

      const targetAdminIds = (admins || []).map((a) => a.id).filter(Boolean);
      for (const adminId of targetAdminIds) {
        await this.notificationService.notify({
          type: "catalogue_approval_requested" as any,
          module: "crm",
          referenceType: "catalogue",
          referenceId: String(catalogueId || uuid()),
          title: `📋 Catalogue Approval Requested: ${catalogueName}`,
          description: `${requesterName} sent "${catalogueName}"${
            buyerCompany ? ` (Buyer: ${buyerCompany})` : ""
          } with ${productCount} product(s) for admin approval.`,
          priority: "high",
          assignedUserId: adminId,
          actionLabel: "Review Catalogue",
          actionUrl: catalogueId
            ? `/admin/sourcewiz/edit-catalogue/${encodeURIComponent(String(catalogueId))}`
            : `/admin/sourcewiz/catalogue-history`,
        });
        notifiedAdmins++;
      }
    } catch (err) {
      console.warn("Catalogue approval notification warning:", err);
    }

    return res.json({
      success: true,
      data: {
        notifiedAdmins,
        status: "Pending Approval",
      },
    });
  };

  private async ensureInvoiceFormatsTable(): Promise<void> {
    if (CatalogueShareController.invoiceFormatsTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS shipping_invoice_formats (
        id VARCHAR(100) PRIMARY KEY,
        format_name VARCHAR(255) NOT NULL,
        buyer_name VARCHAR(255) DEFAULT NULL,
        file_name VARCHAR(500) NOT NULL,
        file_url VARCHAR(1000) NOT NULL,
        notes TEXT DEFAULT NULL,
        uploaded_by VARCHAR(255) DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    CatalogueShareController.invoiceFormatsTableEnsured = true;
  }

  getInvoiceFormats = async (_req: Request, res: Response) => {
    await this.ensureInvoiceFormatsTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, format_name, buyer_name, file_name, file_url, notes, uploaded_by, created_at
       FROM shipping_invoice_formats ORDER BY created_at DESC`
    );
    return res.json({
      success: true,
      data: (rows || []).map((r) => ({
        id: r.id,
        formatName: r.format_name,
        buyerName: r.buyer_name,
        fileName: r.file_name,
        fileUrl: r.file_url,
        notes: r.notes,
        uploadedBy: r.uploaded_by,
        createdAt: r.created_at,
      })),
    });
  };

  saveInvoiceFormat = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureInvoiceFormatsTable();
    const { formatName = "", buyerName = "", fileName = "", fileUrl = "", notes = "" } = req.body || {};
    if (!String(formatName).trim() || !String(fileUrl).trim()) {
      return res
        .status(400)
        .json({ success: false, error: { message: "Format name and file are required." } });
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
    const id = uuid();
    await pool.query(
      `INSERT INTO shipping_invoice_formats (id, format_name, buyer_name, file_name, file_url, notes, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        String(formatName).trim(),
        String(buyerName).trim() || null,
        String(fileName).trim() || "format",
        String(fileUrl).trim(),
        String(notes).trim() || null,
        uploadedBy || null,
      ]
    );
    return res.status(201).json({ success: true, data: { id } });
  };

  deleteInvoiceFormat = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureInvoiceFormatsTable();
    const { id } = req.params;
    if (id) {
      await pool.query(`DELETE FROM shipping_invoice_formats WHERE id = ?`, [String(id)]);
    }
    return res.json({ success: true });
  };

}
