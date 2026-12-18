import { Request, Response } from "express";
import { OrderInHandService } from "../../application/services/OrderInHandService";

export class OrderInHandController {
  private service = new OrderInHandService();

  getAll = async (req: Request, res: Response) => {
    try {
      const orders = await this.service.getAllOrders();
      res.json(orders);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };

  getNextFactoryList = async (_req: Request, res: Response) => {
    try {
      const factoryList = await this.service.getNextFactoryList();
      res.json({ factoryList });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const order = await this.service.getOrderById(req.params.id);
      if (!order) return res.status(404).json({ error: "Order not found" });
      res.json(order);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };

  create = async (req: Request, res: Response) => {
    try {
      const order = await this.service.createOrder(req.body);
      res.status(201).json(order);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const order = await this.service.updateOrder(req.params.id, req.body);
      if (!order) return res.status(404).json({ error: "Order not found" });
      res.json(order);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };

  assignPlanningMonth = async (req: Request, res: Response) => {
    try {
      const { orderIds, planningMonth } = req.body || {};
      if (!Array.isArray(orderIds) || orderIds.length === 0) {
        return res.status(400).json({ error: "orderIds array is required" });
      }
      const updated = await this.service.assignPlanningMonth(
        orderIds,
        typeof planningMonth === "string" ? planningMonth : null
      );
      res.json({ updated, planningMonth: planningMonth ?? null });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      await this.service.deleteOrder(req.params.id);
      res.status(204).send();
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };
}
