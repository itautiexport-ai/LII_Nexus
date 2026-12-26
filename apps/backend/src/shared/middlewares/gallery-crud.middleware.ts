import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.middleware";
import { ForbiddenError, UnauthorizedError } from "../../core/domain/errors/DomainError";
import { CrudAction, resolveModuleCrudAccess } from "../utils/moduleCrud";
export function requireGalleryAction(...actions: CrudAction[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    const access = resolveModuleCrudAccess(req.user, "Laxmi Gallery");
    const keys = {Read:"canRead", Write:"canWrite", Edit:"canEdit", Delete:"canDelete"} as const;
    if (!actions.some(action => access[keys[action]])) throw new ForbiddenError("Your Gallery product action permissions do not allow this operation.");
    next();
  };
}
