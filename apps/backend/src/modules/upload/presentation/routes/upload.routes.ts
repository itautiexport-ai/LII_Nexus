import { Router, Request, Response } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { v4 as uuid } from "uuid";
import { authMiddleware } from "../../../../shared/middlewares/auth.middleware";
import { ok } from "../../../../shared/utils/apiResponse";
import { FileParsingService } from "../../application/services/FileParsingService";

const router = Router();
const UPLOADS_DIR = path.join(__dirname, "../../../../../uploads");

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    } catch {
      // ignore if already exists
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = uuid();
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit (supports 30MB+ CRM uploads)
});

router.post("/upload", authMiddleware, upload.single("file"), async (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: "No file uploaded." });
  }

  // Generate the URL for the uploaded file
  const fileUrl = `${req.protocol}://${req.get("host")}/uploads/${req.file.filename}`;

  let parsedData: any[] = [];
  if (req.file.size <= 15 * 1024 * 1024 && path.extname(req.file.originalname).toLowerCase() === ".pdf") {
    try {
      const parser = new FileParsingService();
      parsedData = await parser.parseSalarySheet(req.file.path);
    } catch (err) {
      console.error("Failed to parse file:", err);
    }
  }

  return ok(res, {
    fileUrl,
    fileName: req.file.originalname,
    size: req.file.size,
    mimetype: req.file.mimetype,
    parsedData,
  });
});

export default router;
