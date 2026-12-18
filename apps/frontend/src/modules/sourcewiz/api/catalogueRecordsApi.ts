import axios from "axios";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { env } from "../../../config/env";
import type { CatalogueRecord } from "../pages/SourcewizCatalogueHistoryPage";
import type { CatalogProductItem } from "../utils/pptxExport";
export const catalogueRecordsApi = {
  async list():Promise<CatalogueRecord[]> { return (await axiosInstance.get('/catalogue/records')).data.data; },
  async get(id:string):Promise<CatalogueRecord> { return (await axiosInstance.get(`/catalogue/records/${encodeURIComponent(id)}`)).data.data; },
  async save(record:CatalogueRecord):Promise<CatalogueRecord> { return (await axiosInstance.put(`/catalogue/records/${encodeURIComponent(record.id)}`,record)).data.data; },
  async remove(record:CatalogueRecord) { await axiosInstance.delete(`/catalogue/records/${encodeURIComponent(record.id)}`,{data:{version:record.version}}); },
  async preview(id:string,passcode?:string):Promise<{record:CatalogueRecord;products:CatalogProductItem[]}> {
    return (await axios.post(`${env.apiBaseUrl}/catalogue/public-records/${encodeURIComponent(id)}`,{passcode})).data.data;
  },
};
