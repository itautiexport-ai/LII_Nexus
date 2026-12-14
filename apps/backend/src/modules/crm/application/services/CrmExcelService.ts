import * as XLSX from "xlsx";
import { LeadWithContext } from "../../domain/entities/Lead";
import { CreateLeadData } from "../../domain/repositories/ICrmRepository";
import { ValidationError } from "../../../../core/domain/errors/DomainError";

const EXPORT_COLUMNS = [
  "leadCode", "inquiryDate", "contactName", "companyName", "country", "city", "phone", "email",
  "leadSource", "leadCategory", "productCategory", "inquiryDetails", "merchantName", "salesStage",
  "forecastAmount", "winProbability", "weightedForecast", "expectedCloseDate", "nextFollowUpDate",
  "followUpRemarks", "nextAction", "delayDays", "status", "priority", "createdByName", "updatedByName",
] as const;

const VALID_LEAD_SOURCES = ["trade_fair", "whatsapp", "email", "website", "referral", "other"];
const VALID_LEAD_CATEGORIES = ["export", "domestic", "hotel_restaurant_project", "buyer_agent", "repeat_customer"];
const VALID_PRIORITIES = ["low", "medium", "high", "urgent"];

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function formatExcelDate(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
    }
  }
  const s = String(val).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return s;
}

function normalizeEnum(val: unknown, allowed: string[], fallback: string): string {
  if (!val) return fallback;
  const cleaned = String(val).trim().toLowerCase().replace(/[\s/-]+/g, "_");
  if (allowed.includes(cleaned)) return cleaned;
  // Friendly aliases
  if (cleaned.includes("trade") || cleaned.includes("fair") || cleaned.includes("exhibition")) return "trade_fair";
  if (cleaned.includes("whats")) return "whatsapp";
  if (cleaned.includes("web")) return "website";
  if (cleaned.includes("ref")) return "referral";
  if (cleaned.includes("mail")) return "email";
  if (cleaned.includes("hotel") || cleaned.includes("restaurant") || cleaned.includes("project")) return "hotel_restaurant_project";
  if (cleaned.includes("agent")) return "buyer_agent";
  if (cleaned.includes("repeat")) return "repeat_customer";
  return "";
}

export class CrmExcelService {
  /** Exports the exact core CRM fields as a single-sheet workbook. */
  exportLeads(leads: LeadWithContext[]): Buffer {
    const rows = leads.map((lead) => {
      const row: Record<string, unknown> = {};
      for (const col of EXPORT_COLUMNS) {
        row[col] = (lead as any)[col] ?? "";
      }
      return row;
    });
    const worksheet = XLSX.utils.json_to_sheet(rows, { header: [...EXPORT_COLUMNS] });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Leads");
    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  }

  /** Parses an uploaded Excel (.xlsx / .xls / .csv) into lead payloads for crm_leads.
   *  Supports both human-friendly headers (Buyer Name, Company Name, Contact Number, etc.)
   *  and camelCase headers (contactName, companyName, phone, etc.). */
  parseImportFile(buffer: Buffer): Omit<CreateLeadData, "id" | "leadCode" | "createdBy">[] {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) throw new ValidationError("The uploaded file has no sheets.");
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], { defval: null });
    if (rawRows.length === 0) throw new ValidationError("The uploaded file has no data rows.");

    const todayStr = new Date().toISOString().slice(0, 10);
    const results: Omit<CreateLeadData, "id" | "leadCode" | "createdBy">[] = [];
    const errors: string[] = [];

    rawRows.forEach((rawRow, index) => {
      const rowNum = index + 2;
      const normalized: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        normalized[normalizeKey(k)] = v;
      }

      const pick = (...keys: string[]): string => {
        for (const k of keys) {
          const val = normalized[normalizeKey(k)];
          if (val !== null && val !== undefined && String(val).trim() !== "") {
            return String(val).trim();
          }
        }
        return "";
      };

      const pickRaw = (...keys: string[]): unknown => {
        for (const k of keys) {
          const val = normalized[normalizeKey(k)];
          if (val !== null && val !== undefined && String(val).trim() !== "") {
            return val;
          }
        }
        return null;
      };

      // Skip completely empty rows
      const hasAnyValue = Object.values(normalized).some((v) => v !== null && v !== undefined && String(v).trim() !== "");
      if (!hasAnyValue) return;

      const contactName = pick("buyerName", "contactName", "customerName", "name", "buyer");
      if (!contactName) {
        errors.push(`Row ${rowNum}: missing required field "Buyer Name" (or "contactName").`);
        return;
      }

      const rawSource = pick("leadSource", "source");
      const leadSource = normalizeEnum(rawSource, VALID_LEAD_SOURCES, "other");
      if (rawSource && !leadSource) {
        errors.push(`Row ${rowNum}: invalid Lead Source "${rawSource}". Use: ${VALID_LEAD_SOURCES.join(", ")}.`);
        return;
      }

      const rawCategory = pick("leadCategory", "category");
      const leadCategory = normalizeEnum(rawCategory, VALID_LEAD_CATEGORIES, "export");
      if (rawCategory && !leadCategory) {
        errors.push(`Row ${rowNum}: invalid Lead Category "${rawCategory}". Use: ${VALID_LEAD_CATEGORIES.join(", ")}.`);
        return;
      }

      const rawPriority = pick("priority").toLowerCase();
      const priority = VALID_PRIORITIES.includes(rawPriority) ? rawPriority : "medium";

      const inquiryDate = formatExcelDate(pickRaw("inquiryDate", "date")) || todayStr;
      const companyName = pick("companyName", "company") || null;
      const phone = pick("contactNumber", "phone", "mobile", "phoneNumber") || null;
      const alternateNumber = pick("alternateNumber", "altPhone", "alternatePhone", "secondaryPhone");
      const email = pick("email", "primaryEmail", "emailId") || null;
      const alternateEmail = pick("alternateEmail", "altEmail", "secondaryEmail");
      const country = pick("country") || null;
      const city = pick("city") || null;
      const address = pick("address", "multipleAddresses") || null;
      const website = pick("website", "websiteLink", "url");
      const productCategory = pick("productCategory", "product") || null;
      const baseDetails = pick("inquiryDetails", "notes", "remarks");

      const extraBits: string[] = [];
      if (alternateNumber) extraBits.push(`Alternate Number: ${alternateNumber}`);
      if (alternateEmail) extraBits.push(`Alternate Email: ${alternateEmail}`);
      if (website) extraBits.push(`Website: ${website}`);

      const combinedDetails = [baseDetails, ...extraBits].filter(Boolean).join("\n") || null;

      const forecastRaw = pickRaw("forecastAmount", "forecast");
      const winProbRaw = pickRaw("winProbability");

      results.push({
        inquiryDate,
        contactName,
        contactPersons: null,
        companyName,
        country,
        city,
        multipleAddresses: address,
        phone,
        email,
        leadSource: leadSource as any,
        leadCategory: leadCategory as any,
        productCategory,
        inquiryDetails: combinedDetails,
        forecastAmount: forecastRaw !== null && !isNaN(Number(forecastRaw)) ? Number(forecastRaw) : null,
        winProbability: winProbRaw !== null && !isNaN(Number(winProbRaw)) ? Number(winProbRaw) : null,
        expectedCloseDate: formatExcelDate(pickRaw("expectedCloseDate")),
        nextFollowUpDate: formatExcelDate(pickRaw("nextFollowUpDate")),
        priority: priority as any,
      });
    });

    if (errors.length > 0) {
      throw new ValidationError(`Import failed with ${errors.length} error(s).`, errors.slice(0, 20));
    }
    if (results.length === 0) {
      throw new ValidationError("No valid lead rows found in the uploaded Excel file.");
    }
    return results;
  }
}
