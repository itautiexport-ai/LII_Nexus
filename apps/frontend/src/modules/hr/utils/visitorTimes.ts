import { parseUtcDateTime, indianDateTimeLocalToUtcIso } from "../../../shared/utils/dateUtils";

export function visitorTimeInputValue(value: string | Date): string {
  const date = parseUtcDateTime(value);
  return date ? new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 19) : "";
}

export function visitorTimeInputToIso(value: string): string {
  const iso = indianDateTimeLocalToUtcIso(value);
  const normalized = value.length === 16 ? value + ":00" : value;
  if (visitorTimeInputValue(iso) !== normalized) throw new Error("Please select a valid IST date and time.");
  return iso;
}
