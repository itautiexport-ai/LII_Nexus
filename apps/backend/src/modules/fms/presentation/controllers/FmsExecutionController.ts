import { z } from "zod";
import { FmsTaskOwnerService, FmsTaskOwnerError } from "../../application/services/FmsTaskOwnerService";
import { FmsDependencyError } from "../../application/services/FmsDependencyValidation";
import { Request, Response } from "express";
import { FmsExecutionService } from "../../application/services/FmsExecutionService";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { isAdminUser } from "../../../../shared/middlewares/rbac.middleware";

export class FmsExecutionController {
  constructor(private service: FmsExecutionService) {}

  assignTaskOwner = async (req: Request, res: Response) => {
    try {
      const actor = (req as any).user?.sub;
      if (!actor) return res.status(401).json({ success: false, message: "Unauthorized" });
      if (!await isAdminUser(actor)) return res.status(403).json({ success: false, message: "Only admins can reassign task ownership." });
      const input = z.object({
        instanceIds: z.array(z.string().uuid()).min(1).max(100),
        taskOwnerEmployeeId: z.string().uuid(),
        expectedOwners: z.record(z.string().uuid(), z.string().uuid().nullable())
      }).parse(req.body);
      const results = await new FmsTaskOwnerService(pool).assign(input, actor);
      return res.json({ success: true, data: results });
    } catch (error: any) {
      if (error instanceof FmsTaskOwnerError) return res.status(error.statusCode).json({ success: false, message: error.message });
      if (error instanceof z.ZodError) return res.status(400).json({ success: false, message: "Select valid instances and a linked employee.", errors: error.errors });
      console.error("assignTaskOwner error:", error);
      return res.status(500).json({ success: false, message: "Task ownership could not be updated." });
    }
  };

  startInstance = async (req: Request, res: Response) => {
    try {
      const { fmsManagerId } = req.params;
      const { referenceTitle, formData } = req.body;
      
      const userId = (req as any).user?.sub;
      let creatorId = null;
      if (userId) {
        const [empRows] = await pool.query(
          "SELECT id FROM employees WHERE user_id = ?",
          [userId]
        );
        creatorId = (empRows as any)[0]?.id || null;
      }

      if (!referenceTitle) return res.status(400).json({ success: false, message: "Reference title required" });

      const result = await this.service.startFmsInstance(fmsManagerId, { referenceTitle, formData, creatorId });
      res.status(201).json({ success: true, data: result });
    } catch (err: any) {
      if (err instanceof FmsTaskOwnerError) return res.status(err.statusCode).json({ success: false, message: err.message });
      if (err instanceof FmsDependencyError) return res.status(err.statusCode).json({ success: false, message: err.message });
      console.error(err);
      res.status(500).json({ success: false, message: "Internal server error" });
    }
  };

  getInstances = async (req: Request, res: Response) => {
    try {
      const { fmsManagerId } = req.params;
      const userId = (req as any).user?.sub;
      let employeeId: string | null = null;
      let isAdmin = false;

      if (userId) {
        const [empRows] = await pool.query(
          "SELECT id FROM employees WHERE user_id = ?",
          [userId]
        );
        employeeId = (empRows as any)[0]?.id || null;
        isAdmin = await isAdminUser(userId);
      }

      const instances = await this.service.getInstancesByManagerId(fmsManagerId, employeeId, isAdmin);
      res.json({ success: true, data: instances });
    } catch (err: any) {
      if (err instanceof FmsTaskOwnerError) return res.status(err.statusCode).json({ success: false, message: err.message });
      if (err instanceof FmsDependencyError) return res.status(err.statusCode).json({ success: false, message: err.message });
      console.error(err);
      res.status(500).json({ success: false, message: "Internal server error" });
    }
  };

  getMyTasks = async (req: Request, res: Response) => {
    try {
      // req.user does not have employeeId natively. Fetch from Employee repo based on user id.
      const userId = (req as any).user?.sub;
      if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });
      
      const [empRows] = await pool.query(
        "SELECT id FROM employees WHERE user_id = ?",
        [userId]
      );
      
      const employeeId = (empRows as any)[0]?.id;
      if (!employeeId) return res.status(403).json({ success: false, message: "User not linked to employee" });

      const statusFilter = req.query.status as string | undefined;
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const pageSize = req.query.pageSize ? parseInt(req.query.pageSize as string, 10) : 100;
      const search = req.query.search as string | undefined;
      const process = req.query.process as string | undefined;

      const result = await this.service.getMyPendingTasks(employeeId, {
        statusFilter,
        page,
        pageSize,
        search,
        process,
      });

      res.json({
        success: true,
        data: result.items,
        meta: {
          totalItems: result.totalItems,
          page: result.page,
          pageSize: result.pageSize,
          totalPages: result.totalPages,
          counts: result.counts,
          processNames: result.processNames,
        },
      });
    } catch (err: any) {
      if (err instanceof FmsTaskOwnerError) return res.status(err.statusCode).json({ success: false, message: err.message });
      if (err instanceof FmsDependencyError) return res.status(err.statusCode).json({ success: false, message: err.message });
      console.error(err);
      res.status(500).json({ success: false, message: "Internal server error" });
    }
  };

  completeTask = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.sub;
      if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });
      
      const [empRows] = await pool.query(
        "SELECT id FROM employees WHERE user_id = ?",
        [userId]
      );
      
      const employeeId = (empRows as any)[0]?.id;
      if (!employeeId) return res.status(403).json({ success: false, message: "User not linked to employee" });

      const { instanceStepId } = req.params;
      const { inputData } = req.body;

      const result = await this.service.completeStep(employeeId, instanceStepId, { inputData });
      res.json({ success: true, data: result });
    } catch (err: any) {
      if (err instanceof FmsTaskOwnerError) return res.status(err.statusCode).json({ success: false, message: err.message });
      if (err instanceof FmsDependencyError) return res.status(err.statusCode).json({ success: false, message: err.message });
      console.error("completeTask error:", err);
      res.status(400).json({ success: false, message: err.message || "Failed to complete step" });
    }
  };

  addStepNote = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.sub;
      if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });

      const [empRows] = await pool.query(
        "SELECT id FROM employees WHERE user_id = ?",
        [userId]
      );
      const employeeId = (empRows as any)[0]?.id || userId;

      const { instanceStepId } = req.params;
      const { note } = req.body || {};

      const result = await this.service.addStepNote(employeeId, instanceStepId, note);
      res.json({ success: true, data: result });
    } catch (err: any) {
      console.error("addStepNote error:", err);
      res.status(400).json({ success: false, message: err.message || "Failed to save note" });
    }
  };

  updateStepNote = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.sub;
      if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });

      const [empRows] = await pool.query(
        "SELECT id FROM employees WHERE user_id = ?",
        [userId]
      );
      const employeeId = (empRows as any)[0]?.id || userId;

      const { instanceStepId, noteId } = req.params;
      const { note } = req.body || {};

      const result = await this.service.updateStepNote(employeeId, instanceStepId, noteId, note);
      res.json({ success: true, data: result });
    } catch (err: any) {
      console.error("updateStepNote error:", err);
      res.status(400).json({ success: false, message: err.message || "Failed to update note" });
    }
  };

  deleteInstance = async (req: Request, res: Response) => {
    try {
      const { instanceId } = req.params;
      const result = await this.service.deleteInstance(instanceId);
      res.json({ success: true, data: result });
    } catch (err: any) {
      if (err instanceof FmsTaskOwnerError) return res.status(err.statusCode).json({ success: false, message: err.message });
      if (err instanceof FmsDependencyError) return res.status(err.statusCode).json({ success: false, message: err.message });
      console.error(err);
      res.status(500).json({ success: false, message: "Internal server error" });
    }
  };
}
