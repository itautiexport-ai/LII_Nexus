import { Request, Response, NextFunction } from "express";
import fs from "fs";
import { DomainError } from "../../core/domain/errors/DomainError";
import { logger } from "../../infrastructure/logging/logger";

export function errorHandlerMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const anyErr = err as any;
  if (anyErr?.name === "MulterError") {
    const msg =
      anyErr.code === "LIMIT_FILE_SIZE"
        ? "File exceeds the allowed upload size for this endpoint."
        : anyErr.message || "File upload failed.";
    return res.status(anyErr.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      success: false,
      data: null,
      meta: null,
      error: { code: anyErr.code || "UPLOAD_ERROR", message: msg, details: null },
    });
  }
  if (anyErr?.type === "entity.too.large" || anyErr?.status === 413) {
    return res.status(413).json({
      success: false,
      data: null,
      meta: null,
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request exceeds the allowed payload size. Upload files separately and save only their URLs.",
        details: null,
      },
    });
  }

  if (err instanceof DomainError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, { requestId: (req as any).requestId, stack: err.stack });
    }
    return res.status(err.statusCode).json({
      success: false,
      data: null,
      meta: null,
      error: {
        code: err.code,
        message: err.message,
        details: (err as any).details ?? null,
      },
    });
  }

  logger.error("Unhandled error", {
    requestId: (req as any).requestId,
    message: (err as Error)?.message,
    stack: (err as Error)?.stack,
  });
  fs.appendFileSync("error_debug.log", JSON.stringify({ message: (err as Error)?.message, stack: (err as Error)?.stack }) + "\n");

  return res.status(500).json({
    success: false,
    data: null,
    meta: null,
    error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred.", details: null },
  });
}
