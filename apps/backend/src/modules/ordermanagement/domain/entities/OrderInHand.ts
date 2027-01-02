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
}

export interface OrderInHand {
  id: string;
  orderId: string;
  factoryList: string | null;
  aliasName: string | null;
  company: string | null;
  unit: string | null;
  factoryItems: FactoryListItem[];
  orderDate: string; // YYYY-MM-DD (Order Receive Date)
  orderPunchingDate: string | null; // YYYY-MM-DD (Auto punching date)
  customerName: string;
  country: string | null;
  merchantName: string;
  erpNumber: string | null;
  productionDate: string | null;
  planningMonth: string | null;
  productionFactory: string | null;
  exFactoryDate: string | null;
  marketplace: 'Etsy' | 'Shopify' | 'Wholesale' | 'Amazon' | 'Website' | null;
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
  expectedDispatchDate: string | null; // YYYY-MM-DD
  expectedDelivery: string | null; // YYYY-MM-DD
  priority: 'Low' | 'Medium' | 'High' | 'Urgent' | null;
  delayDays: number | null;
  currentStage: string | null;
  overallProgress: number | null;
  overallStatus: 'Under Process' | 'Dispatched';
  totalCbm: number | null;
  createdAt: Date;
  updatedAt: Date;
}
