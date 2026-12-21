import { z } from "zod";

export class VisitorTimeError extends Error {
  constructor(message: string, public readonly statusCode = 400) { super(message); }
}

export function parseVisitorTime(value: unknown, label: string, now = new Date()): Date | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !z.string().datetime({ offset: true }).safeParse(value).success) {
    throw new VisitorTimeError(`${label} must be a valid date/time with timezone.`);
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1000) throw new VisitorTimeError(`${label} is invalid.`);
  if (date.getTime() > now.getTime()) throw new VisitorTimeError(`${label} cannot be in the future.`);
  date.setUTCMilliseconds(0); // MySQL DATETIME columns store whole seconds.
  return date;
}

export function storedVisitorTime(value: string | Date): Date {
  if (value instanceof Date) return value;
  const normalized = value.replace(" ", "T");
  return new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized) ? normalized : normalized + "Z");
}

export function validateVisitorTimeOrder(entry: Date, exit?: Date | null) {
  if (exit && exit.getTime() < entry.getTime()) throw new VisitorTimeError("Exit time cannot be before entry time.");
}
