import { Router } from "express";
import { CatalogueShareController } from "../controllers/CatalogueShareController";
import { authMiddleware } from "../../../../shared/middlewares/auth.middleware";
import { asyncHandler } from "../../../../shared/utils/asyncHandler";

const router = Router();
const controller = new CatalogueShareController();

// Product Catalogue 2.0 MySQL Product Persistence & Cross-Deck Sync
router.get("/products", asyncHandler(controller.getCatalogueProducts));
router.post("/products/sync", authMiddleware, asyncHandler(controller.syncCatalogueProducts));
router.post("/products/delete", authMiddleware, asyncHandler(controller.deleteCatalogueProducts));

// Saved Excel Export Templates History
router.get("/excel-templates", asyncHandler(controller.getExcelTemplates));
router.post("/excel-templates", authMiddleware, asyncHandler(controller.saveExcelTemplate));
router.delete("/excel-templates/:id", authMiddleware, asyncHandler(controller.deleteExcelTemplate));

// Invoices & Quotations Documents
router.get("/documents", asyncHandler(controller.getCatalogueDocuments));
router.post("/documents", authMiddleware, asyncHandler(controller.saveCatalogueDocument));
router.delete("/documents/:id", authMiddleware, asyncHandler(controller.deleteCatalogueDocument));

// Public routes for buyers to view shared presentations
router.get("/shared-decks/:token", asyncHandler(controller.getSharedDeckByToken));
router.post("/shared-decks/:token/view", asyncHandler(controller.recordDeckView));
router.post("/shared-decks/enquiry", asyncHandler(controller.submitBuyerQuoteEnquiry));

// Authenticated routes for internal users to create and manage shared decks
router.post("/share-deck", authMiddleware, asyncHandler(controller.createSharedDeck));
router.get("/my-shared-decks", authMiddleware, asyncHandler(controller.getMySharedDecks));
router.post("/request-approval", authMiddleware, asyncHandler(controller.requestCatalogueApproval));

export default router;
