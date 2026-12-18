import axios from "axios";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { env } from "../../../config/env";
import { CatalogProductItem, PresentationFieldsConfig } from "../utils/pptxExport";

export interface CreateDeckPayload {
  title: string;
  customerName?: string;
  themeId: string;
  includePricing: boolean;
  fieldsConfig?: Partial<PresentationFieldsConfig>;
  products: CatalogProductItem[];
}

export interface SharedDeckData {
  id: string;
  token: string;
  title: string;
  customerName: string;
  themeId: string;
  includePricing: boolean;
  fieldsConfig?: PresentationFieldsConfig;
  products: CatalogProductItem[];
  createdByName?: string;
  viewCount: number;
  lastViewedAt?: string | null;
  createdAt: string;
  shareUrl?: string;
}

export const catalogueShareApi = {
  async createSharedDeck(payload: CreateDeckPayload): Promise<SharedDeckData> {
    const res = await axiosInstance.post("/catalogue/share-deck", {...payload,products:payload.products.map(product=>({id:product.id}))});
    return res.data.data;
  },

  async getSharedDeckByToken(token: string, passcode?: string): Promise<SharedDeckData> {
    // Direct axios call to avoid auth interceptor issues for buyers
    const res = await axios.get(`${env.apiBaseUrl}/catalogue/shared-decks/${token}`, { headers: passcode ? { "X-Catalogue-Passcode": passcode } : {} });
    return res.data.data;
  },

  async recordDeckView(token: string, passcode?: string): Promise<{ viewCount: number; lastViewedAt: string }> {
    const res = await axios.post(`${env.apiBaseUrl}/catalogue/shared-decks/${token}/view`, {}, { headers: passcode ? { "X-Catalogue-Passcode": passcode } : {} });
    return res.data.data;
  },

  async getMySharedDecks(): Promise<SharedDeckData[]> {
    const res = await axiosInstance.get("/catalogue/my-shared-decks");
    return res.data.data;
  },

  async requestCatalogueApproval(payload: {
    catalogueId: string;
    catalogueName: string;
    buyerCompany?: string;
    productCount?: number;
  }): Promise<{ notifiedAdmins: number; status: string }> {
    const res = await axiosInstance.post("/catalogue/request-approval", payload);
    return res.data.data;
  },

  async submitBuyerQuoteEnquiry(payload: {
    token?: string;
    catalogueId?: string;
    passcode?: string;
    catalogueName?: string;
    buyerCompany?: string;
    buyerEmail: string;
    requirements?: string;
    items: Array<any>;
  }): Promise<{ enquiryId: string; id: string }> {
    // Public axios call so external unauthenticated buyers can submit enquiries cleanly
    const res = await axios.post(`${env.apiBaseUrl}/catalogue/shared-decks/enquiry`, payload, {headers:payload.passcode?{"X-Catalogue-Passcode":payload.passcode}:{}});
    return res.data.data;
  },
};
