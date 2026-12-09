import multer from "multer";
import path from "path";
import fs from "fs";
import { v4 as uuid } from "uuid";
import { Router } from "express";
import { FinishingRecipeController } from "../controllers/FinishingRecipeController";
import { FinishingLibraryController } from "../controllers/FinishingLibraryController";
import { authMiddleware } from "../../../../shared/middlewares/auth.middleware";

const router = Router();

// Swatches have their own upload endpoint and always use the backend media folder.
const uploadDir = path.resolve(__dirname, "../../../../../uploads");
const imageTypes: Record<string, string> = {
  "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif"
};
const swatchUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdir(uploadDir, { recursive: true }, err => cb(err, uploadDir));
    },
    filename: (_req, file, cb) => cb(null, `finishing-swatch-${uuid()}${imageTypes[file.mimetype]}`)
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => imageTypes[file.mimetype]
    ? cb(null, true) : cb(new Error("Use a JPG, PNG, WEBP or GIF image."))
}).single("file");
router.post("/finishing-recipes/upload-swatch", authMiddleware, (req, res) => {
  swatchUpload(req, res, error => {
    if (error) return res.status(error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
      .json({ success: false, error: error.message });
    if (!req.file) return res.status(400).json({ success: false, error: "Choose an image to upload." });
    return res.json({ success: true, data: { fileUrl: `/uploads/${req.file.filename}` } });
  });
});

// Finishing Recipe Routes
router.get("/finishing-recipes", authMiddleware, FinishingRecipeController.getAll);
router.get("/finishing-recipes/:id", authMiddleware, FinishingRecipeController.getById);
router.post("/finishing-recipes", authMiddleware, FinishingRecipeController.create);
router.put("/finishing-recipes/:id", authMiddleware, FinishingRecipeController.update);

// Finishing Library Routes
router.get("/finishing-library", authMiddleware, FinishingLibraryController.getAll);
router.get("/finishing-library/:id", authMiddleware, FinishingLibraryController.getById);
router.post("/finishing-library", authMiddleware, FinishingLibraryController.create);
router.delete("/finishing-library/:id", authMiddleware, FinishingLibraryController.delete);

export default router;
