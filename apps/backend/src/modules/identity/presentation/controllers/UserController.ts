import { Response } from "express";
import { UserService } from "../../application/services/UserService";
import { MySqlUserRepository } from "../../infrastructure/repositories/MySqlUserRepository";
import { MySqlRoleRepository } from "../../../rbac/infrastructure/repositories/MySqlRoleRepository";
import { ok, created } from "../../../../shared/utils/apiResponse";
import { AuthenticatedRequest } from "../../../../shared/middlewares/auth.middleware";

const userService = new UserService(new MySqlUserRepository(), new MySqlRoleRepository());

export const UserController = {
  async list(req: AuthenticatedRequest, res: Response) {
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
    const pageSize = Math.min(1000, Math.max(1, parseInt(String(req.query.pageSize || "20"), 10) || 20));
    const scalar = (value: unknown) => typeof value === "string" ? value : undefined;
    const search = scalar(req.query.search);
    const result = await userService.list(page, pageSize, search, {
      departmentId: scalar(req.query.departmentId), sortBy: scalar(req.query.sortBy), sortDirection: scalar(req.query.sortDirection)
    });
    return ok(res, result.items, { page: result.page, pageSize: result.pageSize, totalItems: result.total });
  },

  async getById(req: AuthenticatedRequest, res: Response) {
    const user = await userService.getById(req.params.id);
    return ok(res, user);
  },

  async create(req: AuthenticatedRequest, res: Response) {
    const user = await userService.create(req.body, req.user!.sub);
    return created(res, user);
  },

  async update(req: AuthenticatedRequest, res: Response) {
    console.log("UPDATE REQ BODY:", req.body);
    const user = await userService.update(req.params.id, req.body, req.user!.sub);
    return ok(res, user);
  },

  async deactivate(req: AuthenticatedRequest, res: Response) {
    await userService.deactivate(req.params.id, req.user!.sub);
    return ok(res, { message: "User deactivated." });
  },
};
