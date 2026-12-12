import { Response, NextFunction } from "express";
import { AuthenticatedRequest, authMiddleware } from "./auth.middleware";

/**
 * Enforces that the authenticated user either:
 * 1) Is System Admin (always allowed everywhere), OR
 * 2) Has a "Menu: <Section>" role or any granular "Menu: <Section> -> ..." role
 *    matching one of `allowedSections`.
 */
export function requireMenuAccess(allowedSections: string[]) {
  return [
    authMiddleware,
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      const user = req.user;
      if (!user) {
        return res.status(401).json({
          success: false,
          error: { code: "UNAUTHORIZED", message: "Authentication required." },
        });
      }

      const roles = user.roles || [];
      const isSystemAdmin =
        roles.some((r) => r.toLowerCase() === "system admin") ||
        (user.email || "").toLowerCase() === "admin@liinexus.com";

      if (isSystemAdmin) {
        return next();
      }

      const hasAccess = allowedSections.some((sectionLabel) => {
        const prefix = `Menu: ${sectionLabel}`;
        return roles.some((r) => r === prefix || r.startsWith(`${prefix} -> `));
      });

      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          error: {
            code: "FORBIDDEN",
            message: `Access denied: you do not have permission for this module.`,
          },
        });
      }

      return next();
    },
  ];
}

