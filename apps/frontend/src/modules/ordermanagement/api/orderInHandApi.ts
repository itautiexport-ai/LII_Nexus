import { axiosInstance as api } from "../../../services/api/axiosInstance";

export interface FactoryListItem {
  id: string;
  groupRef?: string | null;
  picture?: string | null;
  itemCode?: string | null;
  description?: string | null;
  buyerCode?: string | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  qty?: number | null;
  cbmPerPc?: number | null;
  totalCbm?: number | null;
  woodFinish?: string | null;
  metalFinish?: string | null;
  finish?: string | null;
  finishImage?: string | null;
  material?: string | null;
  updateNote?: string | null;
  remarks?: string | null;
  productionStatus?: 'Pending' | 'In Progress' | 'Completed' | null;
  qcStatus?: 'Pending' | 'Passed' | 'Failed' | null;
  packingStatus?: 'Pending' | 'Completed' | null;
  dispatchStatus?: 'Under Process' | 'Dispatched' | null;
  dispatchQty?: number | null;
  shutOutQty?: number | null;
  shutOutPlanPo?: string | null;
  contractorName?: string | null;
  contractorAllocations?: Array<{
    type?: "Contractor" | "Company Manpower";
    contractorName: string;
    qty: number;
    department?: string;
    process?: string;
    targetDate?: string;
    planned?: boolean;
    plannedAt?: string;
  }>;
  jobOrderPlanned?: boolean;
  jobOrderPlannedAt?: string | null;
}

export interface OrderInHandRecord {
  id: string;
  orderId: string;
  factoryList?: string | null;
  aliasName?: string | null;
  company?: string | null;
  unit?: string | null;
  factoryItems?: FactoryListItem[];
  orderDate: string;
  orderPunchingDate?: string | null;
  customerName: string;
  country?: string | null;
  merchantName: string;
  erpNumber?: string | null;
  productionDate?: string | null;
  planningMonth?: string | null;
  productionFactory?: string | null;
  exFactoryDate?: string | null;
  marketplace?: 'Etsy' | 'Shopify' | 'Wholesale' | 'Amazon' | 'Website' | null;
  poNumber: string | null;
  noOfProducts: number | null;
  totalQty: number | null;
  orderValue: number | null;
  currency: 'USD' | 'GBP' | 'EUR' | 'INR' | null;
  paymentStatus: 'Paid' | 'Partial' | 'Pending' | null;
  productionStatus: 'Pending' | 'In Progress' | 'Completed' | null;
  qcStatus: 'Pending' | 'Passed' | 'Failed' | null;
  packingStatus: 'Pending' | 'Completed' | null;
  dispatchStatus: 'Pending' | 'Booked' | 'Dispatched' | null;
  expectedDispatchDate: string | null;
  expectedDelivery: string | null;
  priority: "Low" | "Medium" | "High" | "Urgent" | null;
  delayDays: number | null;
  currentStage: string | null;
  overallProgress: number | null;
  overallStatus: "Under Process" | "Dispatched";
  totalCbm: number | null;
  createdAt: string;
  updatedAt: string;
}

class OrderInHandApi {
  async getAll(): Promise<OrderInHandRecord[]> {
    const { data } = await api.get("/orders-in-hand");
    return data;
  }

  async getNextFactoryList(): Promise<string> {
    const { data } = await api.get("/orders-in-hand/next-factory-list");
    return data.factoryList;
  }

  async getById(id: string): Promise<OrderInHandRecord> {
    const { data } = await api.get(`/orders-in-hand/${id}`);
    return data;
  }

  async create(payload: Partial<OrderInHandRecord>): Promise<OrderInHandRecord> {
    const { data } = await api.post("/orders-in-hand", payload);
    return data;
  }

  async update(id: string, payload: Partial<OrderInHandRecord>): Promise<OrderInHandRecord> {
    const { data } = await api.put(`/orders-in-hand/${id}`, payload);
    return data;
  }

  async assignPlanningMonth(
    orderIds: string[],
    planningMonth: string | null
  ): Promise<{ updated: number; planningMonth: string | null }> {
    const { data } = await api.post("/orders-in-hand/assign-planning-month", {
      orderIds,
      planningMonth,
    });
    return data;
  }

  async delete(id: string): Promise<void> {
    await api.delete(`/orders-in-hand/${id}`);
  }
}

export const orderInHandApi = new OrderInHandApi();
