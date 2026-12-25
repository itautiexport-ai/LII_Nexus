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

  private async ensureCatalogueProductsTable(): Promise<void> {
    if (CatalogueShareController.productsTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS catalogue_products (
        id VARCHAR(100) PRIMARY KEY,
        sku VARCHAR(150) NOT NULL,
        buyer_code VARCHAR(150) DEFAULT NULL,
        name VARCHAR(500) DEFAULT NULL,
        category VARCHAR(150) DEFAULT NULL,
        sub_category VARCHAR(150) DEFAULT NULL,
        collection_name VARCHAR(255) DEFAULT NULL,
        color VARCHAR(255) DEFAULT NULL,
        production_technique VARCHAR(255) DEFAULT NULL,
        material VARCHAR(255) DEFAULT NULL,
        wood_finish VARCHAR(255) DEFAULT NULL,
        metal_finish VARCHAR(255) DEFAULT NULL,
        finish_image MEDIUMTEXT DEFAULT NULL,
        size_cm VARCHAR(150) DEFAULT NULL,
        length_cm DECIMAL(10,2) DEFAULT NULL,
        width_cm DECIMAL(10,2) DEFAULT NULL,
        height_cm DECIMAL(10,2) DEFAULT NULL,
        cbm DECIMAL(12,4) DEFAULT 0,
        fob_price_usd DECIMAL(12,2) DEFAULT 0,
        moq INT DEFAULT 1,
        gp_40ft INT DEFAULT 0,
        loadability_40hc VARCHAR(100) DEFAULT NULL,
        container_20ft VARCHAR(100) DEFAULT NULL,
        assembled_kd VARCHAR(100) DEFAULT NULL,
        theme VARCHAR(255) DEFAULT NULL,
        season VARCHAR(255) DEFAULT NULL,
        product_cost VARCHAR(150) DEFAULT NULL,
        search_keywords TEXT DEFAULT NULL,
        vendor_name VARCHAR(255) DEFAULT NULL,
        price_from_vendor VARCHAR(150) DEFAULT NULL,
        sampling_time VARCHAR(150) DEFAULT NULL,
        production_time VARCHAR(150) DEFAULT NULL,
        remarks TEXT DEFAULT NULL,
        buyer_session_notes TEXT DEFAULT NULL,
        exclusive_for VARCHAR(255) DEFAULT NULL,
        stock_status VARCHAR(100) DEFAULT 'In Stock',
        description TEXT DEFAULT NULL,
        image MEDIUMTEXT DEFAULT NULL,
        product_json LONGTEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_cat_prod_sku (sku)
      )
    `);
    CatalogueShareController.productsTableEnsured = true;
  }

  getCatalogueProducts = async (_req: Request, res: Response) => {
    await this.ensureCatalogueProductsTable();
    const [rows] = await pool.query<any[]>(
      `SELECT product_json, updated_at FROM catalogue_products ORDER BY created_at DESC`
    );
    const items = (rows || [])
      .map((r) => {
        try {
          return JSON.parse(r.product_json);
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    return res.json({
      success: true,
      data: items,
    });
  };

  syncCatalogueProducts = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureCatalogueProductsTable();
    const { products = [] } = req.body || {};
    if (!Array.isArray(products) || products.length === 0) {
      return res.json({ success: true, data: { syncedCount: 0 } });
    }

    const updatedById = new Map<string, any>();
    const updatedBySku = new Map<string, any>();

    for (const raw of products) {
      if (!raw || (!raw.id && !raw.sku)) continue;
      const id = String(raw.id || raw.sku).trim();
      const sku = String(raw.sku || raw.id).trim();
      const fd = raw.fullDetails || {};

      const primaryImg =
        typeof raw.image === "string" && raw.image
          ? raw.image
          : Array.isArray(raw.images) && raw.images.length > 0
          ? typeof raw.images[0] === "string"
            ? raw.images[0]
            : raw.images[0]?.previewUrl || raw.images[0]?.url || ""
          : "";

      const createdAtDate = raw.createdAt ? new Date(raw.createdAt) : new Date();
      const validCreatedAt = isNaN(createdAtDate.getTime()) ? new Date() : createdAtDate;

      const normalizedItem = {
        ...raw,
        id,
        sku,
      };

      updatedById.set(id, normalizedItem);
      if (sku) updatedBySku.set(sku.toLowerCase(), normalizedItem);

      await pool.query(
        `INSERT INTO catalogue_products (
          id, sku, buyer_code, name, category, sub_category, collection_name,
          color, production_technique, material, wood_finish, metal_finish, finish_image,
          size_cm, length_cm, width_cm, height_cm, cbm, fob_price_usd, moq, gp_40ft,
          loadability_40hc, container_20ft, assembled_kd, theme, season, product_cost,
          search_keywords, vendor_name, price_from_vendor, sampling_time, production_time,
          remarks, buyer_session_notes, exclusive_for, stock_status, description, image,
          product_json, created_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?
        )
        ON DUPLICATE KEY UPDATE
          sku = VALUES(sku),
          buyer_code = VALUES(buyer_code),
          name = VALUES(name),
          category = VALUES(category),
          sub_category = VALUES(sub_category),
          collection_name = VALUES(collection_name),
          color = VALUES(color),
          production_technique = VALUES(production_technique),
          material = VALUES(material),
          wood_finish = VALUES(wood_finish),
          metal_finish = VALUES(metal_finish),
          finish_image = VALUES(finish_image),
          size_cm = VALUES(size_cm),
          length_cm = VALUES(length_cm),
          width_cm = VALUES(width_cm),
          height_cm = VALUES(height_cm),
          cbm = VALUES(cbm),
          fob_price_usd = VALUES(fob_price_usd),
          moq = VALUES(moq),
          gp_40ft = VALUES(gp_40ft),
          loadability_40hc = VALUES(loadability_40hc),
          container_20ft = VALUES(container_20ft),
          assembled_kd = VALUES(assembled_kd),
          theme = VALUES(theme),
          season = VALUES(season),
          product_cost = VALUES(product_cost),
          search_keywords = VALUES(search_keywords),
          vendor_name = VALUES(vendor_name),
          price_from_vendor = VALUES(price_from_vendor),
          sampling_time = VALUES(sampling_time),
          production_time = VALUES(production_time),
          remarks = VALUES(remarks),
          buyer_session_notes = VALUES(buyer_session_notes),
          exclusive_for = VALUES(exclusive_for),
          stock_status = VALUES(stock_status),
          description = VALUES(description),
          image = VALUES(image),
          product_json = VALUES(product_json)`,
        [
          id,
          sku,
          raw.buyerCode ?? fd.buyerCode ?? null,
          raw.name ?? fd.productName ?? sku,
          raw.category ?? fd.category ?? null,
          raw.subCategory ?? fd.subCategory ?? null,
          raw.collectionName ?? fd.collectionName ?? null,
          raw.color ?? fd.color ?? null,
          raw.productionTechnique ?? fd.productionTechnique ?? null,
          raw.material ?? fd.material ?? null,
          raw.woodFinish ?? fd.woodFinish ?? null,
          raw.metalFinish ?? fd.metalFinish ?? null,
          raw.finishImage ?? fd.finishImage ?? null,
          raw.sizeCm ?? raw.dimensions ?? fd.sizeCm ?? null,
          raw.lengthCm != null && !isNaN(Number(raw.lengthCm)) ? Number(raw.lengthCm) : null,
          raw.widthCm != null && !isNaN(Number(raw.widthCm)) ? Number(raw.widthCm) : null,
          raw.heightCm != null && !isNaN(Number(raw.heightCm)) ? Number(raw.heightCm) : null,
          raw.cbm != null && !isNaN(Number(raw.cbm)) ? Number(raw.cbm) : 0,
          raw.fobPriceUsd != null && !isNaN(Number(raw.fobPriceUsd)) ? Number(raw.fobPriceUsd) : 0,
          raw.moq != null && !isNaN(Number(raw.moq)) ? Number(raw.moq) : 1,
          raw.gp40ft != null && !isNaN(Number(raw.gp40ft)) ? Number(raw.gp40ft) : 0,
          raw.loadability40hc ?? fd.loadability40ftHc ?? fd.loadability40hc ?? null,
          raw.container20ft ?? fd.ft20 ?? fd.container20ft ?? null,
          raw.assembledKd ?? fd.assembledKd ?? null,
          raw.theme ?? fd.theme ?? null,
          raw.season ?? fd.season ?? null,
          raw.productCost ?? fd.internalCostPriceVal ?? fd.costPriceVal ?? null,
          raw.searchKeywords ?? fd.searchKeywords ?? null,
          raw.vendorName ?? fd.vendorName ?? null,
          raw.priceFromVendor ?? fd.priceFromVendorVal ?? null,
          raw.samplingTime ?? fd.samplingTime ?? null,
          raw.productionTime ?? fd.productionTime ?? fd.leadTimeDays ?? null,
          raw.remarks ?? fd.remarks ?? null,
          raw.buyerSessionNotes ?? fd.buyerSessionNotes ?? null,
          raw.exclusiveFor ?? fd.exclusiveFor ?? null,
          raw.stockStatus ?? "In Stock",
          raw.description ?? fd.description ?? null,
          primaryImg || null,
          JSON.stringify(normalizedItem),
          validCreatedAt,
        ]
      );

      // Keep master `products` table name in sync when SKU matches
      try {
        if (sku && (raw.name || fd.productName)) {
          await pool.query(`UPDATE products SET name = ? WHERE sku = ?`, [
            raw.name || fd.productName,
            sku,
          ]);
        }
      } catch {
        // Optional master table sync
      }
    }

    // Propagate updated product specs into existing shared presentation decks (`catalogue_shared_decks`)
    try {
      const [decks] = await pool.query<any[]>(
        `SELECT id, products_json FROM catalogue_shared_decks`
      );
      for (const deck of decks || []) {
        let deckProducts: any[] = [];
        try {
          deckProducts = JSON.parse(deck.products_json || "[]");
        } catch {
          continue;
        }
        if (!Array.isArray(deckProducts) || deckProducts.length === 0) continue;

        let changed = false;
        const nextDeckProducts = deckProducts.map((dp) => {
          const match =
            updatedById.get(String(dp?.id || "")) ||
            (dp?.sku ? updatedBySku.get(String(dp.sku).toLowerCase()) : undefined);
          if (!match) return dp;
          changed = true;
          return { ...dp, ...match };
        });

        if (changed) {
          await pool.query(
            `UPDATE catalogue_shared_decks SET products_json = ? WHERE id = ?`,
            [JSON.stringify(nextDeckProducts), deck.id]
          );
        }
      }
    } catch {
      // Non-blocking if catalogue_shared_decks table hasn't been created yet
    }

    return res.json({
      success: true,
      data: { syncedCount: updatedById.size },
    });
  };

  deleteCatalogueProducts = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureCatalogueProductsTable();
    const { ids = [] } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ success: true, data: { deletedCount: 0 } });
    }
    const cleanIds = ids.map((i) => String(i).trim()).filter(Boolean);
    if (cleanIds.length > 0) {
      const placeholders = cleanIds.map(() => "?").join(", ");
      await pool.query(
        `DELETE FROM catalogue_products WHERE id IN (${placeholders}) OR sku IN (${placeholders})`,
        [...cleanIds, ...cleanIds]
      );
    }
    return res.json({
      success: true,
      data: { deletedCount: cleanIds.length },
    });
  };

  private async ensureExcelTemplatesTable(): Promise<void> {
    if (CatalogueShareController.templatesTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS catalogue_excel_templates (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        attributes_json LONGTEXT NOT NULL,
        is_default TINYINT(1) DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    CatalogueShareController.templatesTableEnsured = true;
  }

  getExcelTemplates = async (_req: Request, res: Response) => {
    await this.ensureExcelTemplatesTable();
    const [rows] = await pool.query<any[]>(
      `SELECT id, name, attributes_json, is_default, created_at FROM catalogue_excel_templates ORDER BY created_at DESC`
    );
    const list = (rows || []).map((r) => {
      let attrs: string[] = [];
      try {
        attrs = JSON.parse(r.attributes_json || "[]");
      } catch {
        attrs = [];
      }
      return {
        id: r.id,
        name: r.name,
        attributes: Array.isArray(attrs) ? attrs : [],
        isDefault: Boolean(r.is_default),
        createdAt: r.created_at,
      };
    });
    return res.json({ success: true, data: list });
  };

  saveExcelTemplate = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureExcelTemplatesTable();
    const { id, name, attributes = [], isDefault = false } = req.body || {};
    if (!id || !name || !Array.isArray(attributes) || attributes.length === 0) {
      return res
        .status(400)
        .json({ success: false, error: { message: "Template id, name, and attributes are required." } });
    }
    if (isDefault) {
      await pool.query(`UPDATE catalogue_excel_templates SET is_default = 0`);
    }
    await pool.query(
      `INSERT INTO catalogue_excel_templates (id, name, attributes_json, is_default)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         attributes_json = VALUES(attributes_json),
         is_default = VALUES(is_default)`,
      [String(id), String(name).trim(), JSON.stringify(attributes), isDefault ? 1 : 0]
    );
    return res.json({ success: true });
  };

  deleteExcelTemplate = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureExcelTemplatesTable();
    const { id } = req.params;
    if (id) {
      await pool.query(`DELETE FROM catalogue_excel_templates WHERE id = ?`, [String(id)]);
    }
    return res.json({ success: true });
  };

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
        JSON.stringify(products),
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

  private async ensureCatalogueDocumentsTable(): Promise<void> {
    if (CatalogueShareController.documentsTableEnsured) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS catalogue_documents (
        id VARCHAR(100) PRIMARY KEY,
        doc_type VARCHAR(40) NOT NULL DEFAULT 'quotation',
        enquiry_id VARCHAR(60) NOT NULL,
        buyer_name VARCHAR(255) NOT NULL,
        buyer_email VARCHAR(255) DEFAULT NULL,
        currency VARCHAR(20) DEFAULT 'USD',
        incoterms VARCHAR(255) DEFAULT NULL,
        revision INT DEFAULT 1,
        doc_json LONGTEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    CatalogueShareController.documentsTableEnsured = true;
  }

  getCatalogueDocuments = async (_req: Request, res: Response) => {
    await this.ensureCatalogueDocumentsTable();
    const [rows] = await pool.query<any[]>(
      `SELECT doc_json FROM catalogue_documents ORDER BY created_at DESC`
    );
    const docs = (rows || [])
      .map((r) => {
        try {
          return JSON.parse(r.doc_json);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    return res.json({ success: true, data: docs });
  };

  saveCatalogueDocument = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureCatalogueDocumentsTable();
    const doc = req.body || {};
    if (!doc.id || !doc.buyerName) {
      return res
        .status(400)
        .json({ success: false, error: { message: "Document id and buyerName are required." } });
    }
    const createdAtDate = doc.createdAtIso ? new Date(doc.createdAtIso) : new Date();
    const validCreatedAt = isNaN(createdAtDate.getTime()) ? new Date() : createdAtDate;

    await pool.query(
      `INSERT INTO catalogue_documents (
        id, doc_type, enquiry_id, buyer_name, buyer_email, currency, incoterms, revision, doc_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        doc_type = VALUES(doc_type),
        enquiry_id = VALUES(enquiry_id),
        buyer_name = VALUES(buyer_name),
        buyer_email = VALUES(buyer_email),
        currency = VALUES(currency),
        incoterms = VALUES(incoterms),
        revision = VALUES(revision),
        doc_json = VALUES(doc_json)`,
      [
        String(doc.id),
        String(doc.docType || "quotation"),
        String(doc.enquiryId || "1"),
        String(doc.buyerName).trim(),
        doc.buyerEmail ? String(doc.buyerEmail).trim() : null,
        String(doc.currency || "USD"),
        doc.incoterms ? String(doc.incoterms) : null,
        Number(doc.revision) || 1,
        JSON.stringify(doc),
        validCreatedAt,
      ]
    );
    return res.json({ success: true, data: doc });
  };

  deleteCatalogueDocument = async (req: AuthenticatedRequest, res: Response) => {
    await this.ensureCatalogueDocumentsTable();
    const { id } = req.params;
    if (id) {
      await pool.query(`DELETE FROM catalogue_documents WHERE id = ?`, [String(id)]);
    }
    return res.json({ success: true });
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

  submitBuyerQuoteEnquiry = async (req: Request, res: Response) => {
    await this.ensureCatalogueDocumentsTable();
    const {
      token = "",
      catalogueName = "Shared Catalogue",
      buyerCompany = "",
      buyerEmail = "",
      requirements = "",
      items = [],
    } = req.body || {};

    if (!buyerEmail || !String(buyerEmail).trim()) {
      return res
        .status(400)
        .json({ success: false, error: { message: "Buyer email ID is required." } });
    }

    const cleanEmail = String(buyerEmail).trim();
    const resolvedBuyerName =
      String(buyerCompany || "").trim() ||
      cleanEmail.split("@")[0].toUpperCase() ||
      "BUYER ENQUIRY";

    // Determine next numeric Enquiry ID
    const [existingRows] = await pool.query<any[]>(
      `SELECT enquiry_id FROM catalogue_documents WHERE doc_type = 'quotation'`
    );
    let maxNum = 6;
    for (const r of existingRows || []) {
      const n = parseInt(String(r.enquiry_id || "").replace(/\D/g, ""), 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
    const nextEnquiryId = String(maxNum + 1);
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();

    const mappedItems = Array.isArray(items)
      ? items.map((it: any, idx: number) => ({
          id: `li-${Date.now()}-${idx}`,
          productId: String(it.id || it.productId || it.sku || idx + 1),
          sku: String(it.sku || it.id || `ITEM-${idx + 1}`),
          name: String(it.name || it.collectionName || "Product"),
          material: String(it.material || ""),
          sizeCm: String(it.sizeCm || it.dimensions || ""),
          image: typeof it.image === "string" ? it.image : "",
          qty: Math.max(1, Number(it.qty || it.moq) || 1),
          unitPrice: Number(it.fobPriceUsd ?? it.unitPrice) || 0,
          cbm: Number(it.cbm) || 0,
          note: String(it.note || ""),
        }))
      : [];

    const docId = `sw-doc-${Date.now()}`;
    const docRecord = {
      id: docId,
      docType: "quotation",
      enquiryId: nextEnquiryId,
      buyerName: resolvedBuyerName,
      buyerEmail: cleanEmail,
      createdOnDisplay: `${dd}/${mm}/${yyyy}`,
      createdAtIso: now.toISOString(),
      currency: "USD",
      incoterms: "FOB",
      remarks: [
        catalogueName ? `Catalogue: ${catalogueName}` : "",
        requirements ? `Buyer Note: ${requirements}` : "",
        ...mappedItems
          .filter((m: any) => m.note)
          .map((m: any) => `[${m.sku}]: ${m.note}`),
      ]
        .filter(Boolean)
        .join(" | "),
      revision: 1,
      items: mappedItems,
    };

    await pool.query(
      `INSERT INTO catalogue_documents (
        id, doc_type, enquiry_id, buyer_name, buyer_email, currency, incoterms, revision, doc_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        docId,
        "quotation",
        nextEnquiryId,
        resolvedBuyerName,
        cleanEmail,
        "USD",
        "FOB",
        1,
        JSON.stringify(docRecord),
        now,
      ]
    );

    // Notify deck creator or System Admin
    try {
      let targetUserId = "";
      if (token) {
        const [dRows] = await pool.query<any[]>(
          `SELECT created_by_user_id FROM catalogue_shared_decks WHERE token = ?`,
          [String(token)]
        );
        if (dRows && dRows.length > 0 && dRows[0].created_by_user_id) {
          targetUserId = dRows[0].created_by_user_id;
        }
      }
      if (targetUserId) {
        await this.notificationService.notify({
          type: "catalogue_quote_requested" as any,
          module: "crm",
          referenceType: "quotation",
          referenceId: docId,
          title: `📩 New Quote Request (#${nextEnquiryId}) from ${cleanEmail}`,
          description: `Buyer requested a quote for ${mappedItems.length || 1} product(s) from "${catalogueName}".`,
          priority: "high",
          assignedUserId: targetUserId,
          actionLabel: "View Quotation",
          actionUrl: `/admin/sourcewiz/quotations?tab=quotations`,
        });
      }
    } catch {
      // non-blocking
    }

    return res.status(201).json({
      success: true,
      data: {
        enquiryId: nextEnquiryId,
        id: docId,
      },
    });
  };
}
