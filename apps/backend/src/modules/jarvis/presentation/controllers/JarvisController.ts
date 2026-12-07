import { Request, Response } from "express";
import { JarvisService } from "../../application/services/JarvisService";

export class JarvisController {
  constructor(private jarvisService: JarvisService = new JarvisService()) {}

  getConfig = async (_req: Request, res: Response) => {
    const status = await this.jarvisService.getConfigStatus();
    return res.json({ success: true, data: status });
  };

  saveConfig = async (req: Request, res: Response) => {
    const user = (req as any).user;
    const roles: string[] = (user?.roles || []).map((r: string) => r.toLowerCase());
    const isAdmin = roles.includes("system admin") || (user?.email || "").toLowerCase() === "admin@liinexus.com";
    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        error: { message: "Only System Admin can configure the Gemini API key." },
      });
    }

    const { apiKey } = req.body || {};
    if (!apiKey || typeof apiKey !== "string" || !apiKey.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Please provide a valid Gemini API key." },
      });
    }

    await this.jarvisService.saveApiKey(apiKey);
    const status = await this.jarvisService.getConfigStatus();
    return res.json({ success: true, data: status });
  };

  chat = async (req: Request, res: Response) => {
    const user = (req as any).user;
    const { messages } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: "messages array is required." },
      });
    }

    try {
      const result = await this.jarvisService.chat(messages, {
        userId: user?.sub || user?.id || "",
        fullName: user?.fullName || "",
        roles: user?.roles || [],
      });
      return res.json({ success: true, data: result });
    } catch (err: any) {
      console.error("[Kiki AI Error]", err?.message || err);
      return res.status(502).json({
        success: false,
        error: { message: err?.message || "Kiki AI could not process your request." },
      });
    }
  };
}
