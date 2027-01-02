import { pool } from "../../../../infrastructure/database/mysql/connection";
import { FactoryListItem, OrderInHand } from "../../domain/entities/OrderInHand";
import { CreateOrderInHandDTO, UpdateOrderInHandDTO } from "../../application/dto/orderInHand.dto";
import { v4 as uuid } from "uuid";

export class MySqlOrderInHandRepository {
  private static columnsEnsured = false;

  private async ensureFactoryListColumns(): Promise<void> {
    if (MySqlOrderInHandRepository.columnsEnsured) return;
    const alterStatements = [
      "ALTER TABLE orders_in_hand ADD COLUMN factory_list VARCHAR(255) NULL",
      "ALTER TABLE orders_in_hand ADD COLUMN alias_name VARCHAR(255) NULL",
      "ALTER TABLE orders_in_hand ADD COLUMN company VARCHAR(255) NULL",
      "ALTER TABLE orders_in_hand ADD COLUMN unit VARCHAR(100) NULL",
      "ALTER TABLE orders_in_hand ADD COLUMN factory_items LONGTEXT NULL",
      "ALTER TABLE orders_in_hand ADD COLUMN order_punching_date DATE NULL",
      "ALTER TABLE orders_in_hand ADD COLUMN production_date DATE NULL",
      "ALTER TABLE orders_in_hand ADD COLUMN planning_month VARCHAR(50) NULL",
      "ALTER TABLE orders_in_hand ADD COLUMN production_factory VARCHAR(255) NULL"
    ];
    for (const sql of alterStatements) {
      try {
        await pool.query(sql);
      } catch (err: any) {
        if (err?.errno !== 1060) {
          console.error("Failed to ensure orders_in_hand column:", err?.message || err);
        }
      }
    }
    MySqlOrderInHandRepository.columnsEnsured = true;
  }

  async findAll(): Promise<OrderInHand[]> {
    await this.ensureFactoryListColumns();
    const [rows] = await pool.query<any[]>("SELECT * FROM orders_in_hand ORDER BY created_at DESC");
    return rows.map((r) => this.mapToEntity(r));
  }

  async findById(id: string): Promise<OrderInHand | null> {
    await this.ensureFactoryListColumns();
    const [rows] = await pool.query<any[]>("SELECT * FROM orders_in_hand WHERE id = ?", [id]);
    if (!rows[0]) return null;
    return this.mapToEntity(rows[0]);
  }

  async generateOrderId(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `ORD-${year}-`;
    const [rows] = await pool.query<any[]>(
      "SELECT order_id FROM orders_in_hand WHERE order_id LIKE ? ORDER BY order_id DESC LIMIT 1",
      [`${prefix}%`]
    );
    if (!rows[0]) {
      return `${prefix}00001`;
    }
    const lastId = rows[0].order_id;
    const lastNumber = parseInt(lastId.split("-")[2], 10);
    const nextNumber = lastNumber + 1;
    return `${prefix}${nextNumber.toString().padStart(5, '0')}`;
  }

  async generateFactoryListNumber(): Promise<string> {
    await this.ensureFactoryListColumns();
    const year = new Date().getFullYear();
    const prefix = `FL-${year}-`;
    const [rows] = await pool.query<any[]>(
      "SELECT factory_list FROM orders_in_hand WHERE factory_list LIKE ? ORDER BY factory_list DESC LIMIT 1",
      [`${prefix}%`]
    );
    if (!rows[0]?.factory_list) {
      return `${prefix}0001`;
    }
    const parts = String(rows[0].factory_list).split("-");
    const lastNumber = parseInt(parts[2], 10);
    const nextNumber = isNaN(lastNumber) ? 1 : lastNumber + 1;
    return `${prefix}${nextNumber.toString().padStart(4, "0")}`;
  }

  async create(data: CreateOrderInHandDTO): Promise<OrderInHand> {
    await this.ensureFactoryListColumns();
    const id = uuid();
    const orderId = await this.generateOrderId();
    const factoryListNo =
      (data.factoryList && data.factoryList.trim()) ||
      (await this.generateFactoryListNumber());

    // Auto-calculate expected dispatch date: Order Date + 7 (Production) + 3 (QC) + 2 (Packing) = 12 days
    if (data.orderDate) {
      const orderDateObj = new Date(data.orderDate);
      if (!isNaN(orderDateObj.getTime())) {
        orderDateObj.setDate(orderDateObj.getDate() + 12);
        data.expectedDispatchDate = orderDateObj.toISOString().split('T')[0];
      }
    }

    const items = Array.isArray(data.factoryItems) ? data.factoryItems : [];
    const safeCustomerName = (data.customerName && data.customerName.trim())
      || factoryListNo
      || (data.company && data.company.trim())
      || "N/A";
    const safeMerchantName = (data.merchantName && data.merchantName.trim()) || "";
    const punchingDate =
      (data.orderPunchingDate && data.orderPunchingDate.trim()) ||
      new Date().toISOString().split("T")[0];

    await pool.query(
      `INSERT INTO orders_in_hand (
        id, order_id, factory_list, alias_name, company, unit, factory_items,
        order_date, order_punching_date, customer_name, country, merchant_name, erp_number, production_date, planning_month, ex_factory_date, marketplace,
        po_number, no_of_products, total_qty, order_value, currency, payment_status,
        production_status, qc_status, packing_status, dispatch_status, expected_dispatch_date,
        expected_delivery, priority, delay_days, current_stage, overall_progress, overall_status, total_cbm
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        orderId,
        factoryListNo,
        data.aliasName ?? null,
        data.company ?? null,
        data.unit ?? null,
        items.length > 0 ? JSON.stringify(items) : null,
        data.orderDate,
        punchingDate,
        safeCustomerName,
        data.country ?? null,
        safeMerchantName,
        data.erpNumber ?? null,
        data.productionDate ?? null,
        data.planningMonth ?? null,
        data.exFactoryDate ?? null,
        data.marketplace ?? null,
        data.poNumber ?? null,
        data.noOfProducts ?? (items.length > 0 ? items.length : null),
        data.totalQty ?? null,
        data.orderValue ?? null,
        data.currency ?? null,
        data.paymentStatus ?? null,
        data.productionStatus ?? null,
        data.qcStatus ?? null,
        data.packingStatus ?? null,
        data.dispatchStatus ?? null,
        data.expectedDispatchDate ?? null,
        data.expectedDelivery ?? null,
        data.priority ?? null,
        data.delayDays ?? null,
        data.currentStage ?? null,
        data.overallProgress ?? null,
        data.overallStatus ?? 'Under Process',
        data.totalCbm ?? null
      ]
    );

    return this.findById(id) as Promise<OrderInHand>;
  }

  async update(id: string, data: UpdateOrderInHandDTO): Promise<OrderInHand | null> {
    await this.ensureFactoryListColumns();
    // Auto-calculate expected dispatch date if orderDate is updated
    if (data.orderDate) {
      const orderDateObj = new Date(data.orderDate);
      if (!isNaN(orderDateObj.getTime())) {
        orderDateObj.setDate(orderDateObj.getDate() + 12);
        data.expectedDispatchDate = orderDateObj.toISOString().split('T')[0];
      }
    }

    const updates: string[] = [];
    const values: any[] = [];

    const fieldMap: Record<string, string> = {
      factoryList: 'factory_list',
      aliasName: 'alias_name',
      company: 'company',
      unit: 'unit',
      factoryItems: 'factory_items',
      orderDate: 'order_date',
      orderPunchingDate: 'order_punching_date',
      customerName: 'customer_name',
      country: 'country',
      merchantName: 'merchant_name',
      erpNumber: 'erp_number',
      productionDate: 'production_date',
      planningMonth: 'planning_month',
      productionFactory: 'production_factory',
      exFactoryDate: 'ex_factory_date',
      marketplace: 'marketplace',
      poNumber: 'po_number',
      noOfProducts: 'no_of_products',
      totalQty: 'total_qty',
      orderValue: 'order_value',
      currency: 'currency',
      paymentStatus: 'payment_status',
      productionStatus: 'production_status',
      qcStatus: 'qc_status',
      packingStatus: 'packing_status',
      dispatchStatus: 'dispatch_status',
      expectedDispatchDate: 'expected_dispatch_date',
      expectedDelivery: 'expected_delivery',
      priority: 'priority',
      delayDays: 'delay_days',
      currentStage: 'current_stage',
      overallProgress: 'overall_progress',
      overallStatus: 'overall_status',
      totalCbm: 'total_cbm'
    };

    for (const [key, value] of Object.entries(data)) {
      if (fieldMap[key]) {
        updates.push(`${fieldMap[key]} = ?`);
        if (key === 'factoryItems') {
          values.push(Array.isArray(value) ? JSON.stringify(value) : null);
        } else {
          values.push(value);
        }
      }
    }

    if (updates.length > 0) {
      values.push(id);
      await pool.query(
        `UPDATE orders_in_hand SET ${updates.join(", ")} WHERE id = ?`,
        values
      );
    }

    return this.findById(id);
  }

  async assignPlanningMonth(orderIds: string[], planningMonth: string | null): Promise<number> {
    await this.ensureFactoryListColumns();
    if (!Array.isArray(orderIds) || orderIds.length === 0) return 0;
    const placeholders = orderIds.map(() => "?").join(", ");
    const [result] = await pool.query<any>(
      `UPDATE orders_in_hand SET planning_month = ? WHERE id IN (${placeholders})`,
      [planningMonth && planningMonth.trim() ? planningMonth.trim() : null, ...orderIds]
    );
    return result?.affectedRows ?? orderIds.length;
  }

  async delete(id: string): Promise<void> {
    await pool.query("DELETE FROM orders_in_hand WHERE id = ?", [id]);
  }

  private parseFactoryItems(raw: any): FactoryListItem[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private mapToEntity(row: any): OrderInHand {
    return {
      id: row.id,
      orderId: row.order_id,
      factoryList: row.factory_list ?? null,
      aliasName: row.alias_name ?? null,
      company: row.company ?? null,
      unit: row.unit ?? null,
      factoryItems: this.parseFactoryItems(row.factory_items),
      orderDate: row.order_date instanceof Date ? row.order_date.toISOString().split('T')[0] : row.order_date,
      orderPunchingDate: row.order_punching_date instanceof Date ? row.order_punching_date.toISOString().split('T')[0] : (row.order_punching_date ?? null),
      customerName: row.customer_name,
      country: row.country,
      merchantName: row.merchant_name,
      erpNumber: row.erp_number,
      productionDate: row.production_date instanceof Date ? row.production_date.toISOString().split('T')[0] : (row.production_date ?? null),
      planningMonth: row.planning_month ?? null,
      productionFactory: row.production_factory ?? null,
      exFactoryDate: row.ex_factory_date instanceof Date ? row.ex_factory_date.toISOString().split('T')[0] : row.ex_factory_date,
      marketplace: row.marketplace,
      poNumber: row.po_number,
      noOfProducts: row.no_of_products,
      totalQty: row.total_qty,
      orderValue: row.order_value,
      currency: row.currency,
      paymentStatus: row.payment_status,
      productionStatus: row.production_status,
      qcStatus: row.qc_status,
      packingStatus: row.packing_status,
      dispatchStatus: row.dispatch_status,
      expectedDispatchDate: row.expected_dispatch_date instanceof Date ? row.expected_dispatch_date.toISOString().split('T')[0] : row.expected_dispatch_date,
      expectedDelivery: row.expected_delivery instanceof Date ? row.expected_delivery.toISOString().split('T')[0] : row.expected_delivery,
      priority: row.priority,
      delayDays: row.delay_days,
      currentStage: row.current_stage,
      overallProgress: row.overall_progress,
      overallStatus: row.overall_status,
      totalCbm: row.total_cbm !== null ? Number(row.total_cbm) : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}
