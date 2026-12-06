import { Router } from "express";
import { JarvisController } from "../controllers/JarvisController";
import { authMiddleware } from "../../../../shared/middlewares/auth.middleware";
import { asyncHandler } from "../../../../shared/utils/asyncHandler";

const router = Router();
const controller = new JarvisController();

router.use(authMiddleware);

router.get("/config", asyncHandler(controller.getConfig));
router.post("/config", asyncHandler(controller.saveConfig));
router.post("/chat", asyncHandler(controller.chat));

export default router;

