import { Router } from "express";
import { CatalogueShareController } from "../controllers/CatalogueShareController";
import { ShippingInvoiceController } from "../controllers/ShippingInvoiceController";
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

// Shipping & Dispatch Master: Invoice Formats
router.get("/invoice-formats", authMiddleware, asyncHandler(controller.getInvoiceFormats));
router.post("/invoice-formats", authMiddleware, asyncHandler(controller.saveInvoiceFormat));
router.delete("/invoice-formats/:id", authMiddleware, asyncHandler(controller.deleteInvoiceFormat));

// Shipping & Dispatch: Invoices built from uploaded Excel formats
const invoiceController = new ShippingInvoiceController();
router.get("/invoice-formats/:id/template", authMiddleware, asyncHandler(invoiceController.getFormatTemplate));
router.get("/shipping-invoices", authMiddleware, asyncHandler(invoiceController.list));
router.get("/shipping-invoices/:id", authMiddleware, asyncHandler(invoiceController.getOne));
router.get("/shipping-invoices/:id/export", authMiddleware, asyncHandler(invoiceController.exportExcel));
router.post("/shipping-invoices", authMiddleware, asyncHandler(invoiceController.save));
router.put("/shipping-invoices/:id", authMiddleware, asyncHandler(invoiceController.save));
router.delete("/shipping-invoices/:id", authMiddleware, asyncHandler(invoiceController.remove));

// Shipping & Dispatch Master: Authorized Signatory
router.get("/authorized-signatories", authMiddleware, asyncHandler(invoiceController.listSignatories));
router.get("/authorized-signatories/active", authMiddleware, asyncHandler(invoiceController.getActiveSignatory));
router.post("/authorized-signatories", authMiddleware, asyncHandler(invoiceController.saveSignatory));
router.put("/authorized-signatories/:id/activate", authMiddleware, asyncHandler(invoiceController.activateSignatory));
router.delete("/authorized-signatories/:id", authMiddleware, asyncHandler(invoiceController.deleteSignatory));

// Shipping & Dispatch: Stuffing Sheets
router.get("/stuffing-sheets", authMiddleware, asyncHandler(invoiceController.listStuffingSheets));
router.get("/stuffing-sheets/:id", authMiddleware, asyncHandler(invoiceController.getStuffingSheet));
router.get("/stuffing-sheets/:id/export", authMiddleware, asyncHandler(invoiceController.exportStuffingSheetExcel));
router.post("/stuffing-sheets", authMiddleware, asyncHandler(invoiceController.saveStuffingSheet));
router.put("/stuffing-sheets/:id", authMiddleware, asyncHandler(invoiceController.saveStuffingSheet));
router.delete("/stuffing-sheets/:id", authMiddleware, asyncHandler(invoiceController.deleteStuffingSheet));

// Shipping & Dispatch: Shipping Instructions (SI / Bill of Lading Draft)
router.get("/shipping-instructions", authMiddleware, asyncHandler(invoiceController.listShippingInstructions));
router.get("/shipping-instructions/:id", authMiddleware, asyncHandler(invoiceController.getShippingInstruction));
router.post("/shipping-instructions", authMiddleware, asyncHandler(invoiceController.saveShippingInstruction));
router.put("/shipping-instructions/:id", authMiddleware, asyncHandler(invoiceController.saveShippingInstruction));
router.delete("/shipping-instructions/:id", authMiddleware, asyncHandler(invoiceController.deleteShippingInstruction));

// Shipping & Dispatch: VGM (Verified Gross Mass)
router.get("/vgms", authMiddleware, asyncHandler(invoiceController.listVgms));
router.get("/vgms/:id", authMiddleware, asyncHandler(invoiceController.getVgm));
router.post("/vgms", authMiddleware, asyncHandler(invoiceController.saveVgm));
router.put("/vgms/:id", authMiddleware, asyncHandler(invoiceController.saveVgm));
router.delete("/vgms/:id", authMiddleware, asyncHandler(invoiceController.deleteVgm));

// HR: Manpower Details Logs
router.get("/manpower-logs", authMiddleware, asyncHandler(invoiceController.listManpowerLogs));
router.post("/manpower-logs", authMiddleware, asyncHandler(invoiceController.saveManpowerLog));
router.put("/manpower-logs/:id", authMiddleware, asyncHandler(invoiceController.saveManpowerLog));
router.delete("/manpower-logs/:id", authMiddleware, asyncHandler(invoiceController.deleteManpowerLog));

// Manufacturing Insight: Live Manufacturing Stage Progress
router.get("/live-manufacturing", authMiddleware, asyncHandler(invoiceController.listLiveManufacturing));
router.put("/live-manufacturing/stage", authMiddleware, asyncHandler(invoiceController.updateLiveManufacturingStage));

// Laxmi Gallery: List Products Authorize & Approve workflow
router.get("/product-approvals", authMiddleware, asyncHandler(invoiceController.listProductApprovals));
router.put("/product-approvals/:productId", authMiddleware, asyncHandler(invoiceController.updateProductApproval));

// Laxmi Gallery: Photo Offer Excel Export (with embedded product images & logo)
router.post("/export-photo-offer-excel", authMiddleware, asyncHandler(invoiceController.exportPhotoOfferExcel));

// Laxmi Gallery: Product Technical Library (Technical Drawing, Cutting List, QC Points, Call Out Points)
router.get("/technical-library", authMiddleware, asyncHandler(invoiceController.listTechnicalLibrary));
router.put("/technical-library/:productId", authMiddleware, asyncHandler(invoiceController.updateTechnicalLibraryDoc));

// Production: Sampling Management (Requests, List of Samples, Sampling Tracker)
router.get("/sampling-requests", authMiddleware, asyncHandler(invoiceController.listSamplingRequests));
router.get("/sampling-requests/:id", authMiddleware, asyncHandler(invoiceController.getSamplingRequest));
router.post("/sampling-requests", authMiddleware, asyncHandler(invoiceController.saveSamplingRequest));
router.put("/sampling-requests/:id", authMiddleware, asyncHandler(invoiceController.saveSamplingRequest));
router.patch("/sampling-requests/:id/status", authMiddleware, asyncHandler(invoiceController.updateSamplingStatus));
router.delete("/sampling-requests/:id", authMiddleware, asyncHandler(invoiceController.deleteSamplingRequest));

// Public routes for buyers to view shared presentations
router.get("/shared-decks/:token", asyncHandler(controller.getSharedDeckByToken));
router.post("/shared-decks/:token/view", asyncHandler(controller.recordDeckView));
router.post("/shared-decks/enquiry", asyncHandler(controller.submitBuyerQuoteEnquiry));

// Authenticated routes for internal users to create and manage shared decks
router.post("/share-deck", authMiddleware, asyncHandler(controller.createSharedDeck));
router.get("/my-shared-decks", authMiddleware, asyncHandler(controller.getMySharedDecks));
router.post("/request-approval", authMiddleware, asyncHandler(controller.requestCatalogueApproval));

export default router;
