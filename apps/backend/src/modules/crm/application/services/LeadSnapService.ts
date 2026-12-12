import { pool } from "../../../../infrastructure/database/mysql/connection";

export interface LeadSnapFieldIssue {
  field: string;
  reason: string;
}

export interface LeadSnapResult {
  isBusinessCard: boolean;
  imageQuality: "good" | "fair" | "poor";
  qualityIssues: string[];
  extracted: {
    buyerName: string;
    companyName: string;
    contactNumber: string;
    alternateNumber: string;
    email: string;
    alternateEmail: string;
    country: string;
    city: string;
    website: string;
    address: string;
    designation: string;
  };
  unreadableFields: LeadSnapFieldIssue[];
  warnings: string[];
}

export class LeadSnapService {
  private activeModel = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();

  private async getApiKey(): Promise<string> {
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
      return process.env.GEMINI_API_KEY.trim();
    }
    try {
      const [rows] = await pool.query<any[]>(
        `SELECT setting_value FROM jarvis_settings WHERE setting_key = 'gemini_api_key' LIMIT 1`
      );
      return (rows?.[0]?.setting_value || "").trim();
    } catch {
      return "";
    }
  }

  async scanBusinessCard(fileBuffer: Buffer, mimeType: string): Promise<LeadSnapResult> {
    if (!fileBuffer || fileBuffer.length < 1500) {
      throw new Error("The uploaded image appears empty or too small. Please upload a clear business card photo.");
    }

    const allowedMime = /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(mimeType);
    if (!allowedMime) {
      throw new Error("Unsupported file format. Please upload a JPG, PNG, WEBP, or HEIC image of the business card.");
    }

    const apiKey = await this.getApiKey();
    if (!apiKey) {
      throw new Error("Gemini API key is not configured on the server. Please configure GEMINI_API_KEY to use Lead Snap.");
    }

    const base64Image = fileBuffer.toString("base64");
    const prompt = `You are a precision business card OCR & extraction engine for an export/manufacturing CRM.
Carefully inspect the uploaded image and extract all visible business card contact details.

Return ONLY a valid JSON object (no markdown fences, no commentary) matching this exact schema:
{
  "isBusinessCard": true,
  "imageQuality": "good" | "fair" | "poor",
  "qualityIssues": ["string describing any blur, glare, low light, cropped edge, tilt, or not a business card"],
  "extracted": {
    "buyerName": "Full name of the person on the card, or empty string if unreadable/absent",
    "companyName": "Company / organization name, or empty string",
    "contactNumber": "Primary phone / mobile number with country code if shown, or empty string",
    "alternateNumber": "Second phone / office / WhatsApp / fax number if present, or empty string",
    "email": "Primary email address, or empty string",
    "alternateEmail": "Second email address if present, or empty string",
    "country": "Country name (inferred from address or phone country code if clearly identifiable, else empty string)",
    "city": "City name if visible, or empty string",
    "website": "Website URL if visible, or empty string",
    "address": "Full street/office address if visible, or empty string",
    "designation": "Job title / role if visible, or empty string"
  },
  "unreadableFields": [
    { "field": "Field Name", "reason": "Why it could not be read (e.g. blurry text, covered by glare, cut off, or not printed on card)" }
  ]
}

STRICT RULES:
1. NEVER hallucinate or invent contact details that are not clearly visible on the card (except inferring country from a clear city/postal code/calling code like +91 -> India, +1 -> USA, +44 -> UK, +971 -> UAE).
2. If the image is NOT a business card (or is completely unreadable/blank), set "isBusinessCard": false, "imageQuality": "poor", and explain clearly in "qualityIssues".
3. If any of the key fields (Buyer Name, Company Name, Contact Number, Email) cannot be read due to blur, glare, cropping, handwriting, or because it is not printed on the card, list it in "unreadableFields" with a clear, specific reason.
4. Keep phone numbers clean and email addresses lowercase without spaces.`;

    const candidateModels = Array.from(
      new Set([this.activeModel, "gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"])
    );

    let rawJsonText = "";
    let lastErr = "Could not process the business card image.";

    for (const model of candidateModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                { inlineData: { mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType, data: base64Image } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 900,
            responseMimeType: "application/json",
          },
        }),
      });

      if (response.ok) {
        this.activeModel = model;
        const data: any = await response.json();
        const parts: any[] = data?.candidates?.[0]?.content?.parts || [];
        rawJsonText = parts.map((p) => p.text || "").join("\n").trim();
        break;
      }

      const errBody = await response.text();
      let friendlyErr = `Vision API error (${response.status})`;
      try {
        friendlyErr = JSON.parse(errBody)?.error?.message || friendlyErr;
      } catch {}
      lastErr = friendlyErr;

      const isModelUnavailable =
        response.status === 404 || /no longer available|not found|is not supported/i.test(friendlyErr);
      if (!isModelUnavailable) {
        throw new Error(friendlyErr);
      }
    }

    if (!rawJsonText) {
      throw new Error(lastErr);
    }

    // Strip any accidental markdown code fences
    const cleanedJson = rawJsonText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    let parsed: any;
    try {
      parsed = JSON.parse(cleanedJson);
    } catch {
      throw new Error("Could not read structured text from this image. Please upload a sharper, well-lit photo of the business card.");
    }

    const ext = parsed?.extracted || {};
    const cleanStr = (v: any) => (typeof v === "string" ? v.trim() : "");
    const cleanEmail = (v: any) => {
      const s = cleanStr(v).toLowerCase().replace(/\s+/g, "");
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : "";
    };

    const rawEmail = cleanStr(ext.email);
    const validEmail = cleanEmail(rawEmail);
    const rawAltEmail = cleanStr(ext.alternateEmail);
    const validAltEmail = cleanEmail(rawAltEmail);

    const extracted = {
      buyerName: cleanStr(ext.buyerName),
      companyName: cleanStr(ext.companyName),
      contactNumber: cleanStr(ext.contactNumber),
      alternateNumber: cleanStr(ext.alternateNumber),
      email: validEmail,
      alternateEmail: validAltEmail,
      country: cleanStr(ext.country),
      city: cleanStr(ext.city),
      website: cleanStr(ext.website),
      address: cleanStr(ext.address),
      designation: cleanStr(ext.designation),
    };

    const qualityIssues: string[] = Array.isArray(parsed?.qualityIssues)
      ? parsed.qualityIssues.map((q: any) => String(q).trim()).filter(Boolean)
      : [];

    const unreadableFields: LeadSnapFieldIssue[] = Array.isArray(parsed?.unreadableFields)
      ? parsed.unreadableFields
          .filter((f: any) => f && f.field)
          .map((f: any) => ({ field: String(f.field).trim(), reason: String(f.reason || "Could not be read clearly").trim() }))
      : [];

    const addMissingIfAbsent = (field: string, value: string, fallbackReason: string) => {
      if (!value && !unreadableFields.some((u) => u.field.toLowerCase() === field.toLowerCase())) {
        unreadableFields.push({ field, reason: fallbackReason });
      }
    };

    // Flag invalidly parsed email clearly
    if (rawEmail && !validEmail) {
      unreadableFields.push({
        field: "Email",
        reason: `Text "${rawEmail}" did not look like a valid email address (may be blurry or partially cut off).`,
      });
    }

    const isBusinessCard = parsed?.isBusinessCard !== false;
    const imageQuality: "good" | "fair" | "poor" =
      parsed?.imageQuality === "poor" || !isBusinessCard
        ? "poor"
        : parsed?.imageQuality === "fair"
          ? "fair"
          : "good";

    if (isBusinessCard) {
      addMissingIfAbsent("Buyer Name", extracted.buyerName, "Not detected on the card — please enter manually.");
      addMissingIfAbsent("Company Name", extracted.companyName, "Not detected on the card — please enter manually.");
      addMissingIfAbsent("Contact Number", extracted.contactNumber, "Not detected on the card — please enter manually.");
      addMissingIfAbsent("Email", extracted.email, "Not detected on the card — please enter manually.");
    }

    const warnings: string[] = [];
    if (!isBusinessCard) {
      warnings.push("This image does not appear to be a valid business card. Please upload a clear photo of a business card.");
    }
    if (imageQuality === "poor" && qualityIssues.length === 0) {
      warnings.push("Image quality is poor (blurry, dark, or cropped). Some details could not be extracted accurately.");
    }
    for (const issue of qualityIssues) {
      if (!warnings.includes(issue)) warnings.push(issue);
    }

    return {
      isBusinessCard,
      imageQuality,
      qualityIssues,
      extracted,
      unreadableFields,
      warnings,
    };
  }
}

