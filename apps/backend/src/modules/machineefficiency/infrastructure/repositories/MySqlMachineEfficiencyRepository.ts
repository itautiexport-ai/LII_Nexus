import { pool } from "../../../../infrastructure/database/mysql/connection";
import { MachineTarget, MachineEfficiencyEntry, IMachineEfficiencyRepository } from "../../domain/repositories/IMachineEfficiencyRepository";

export class MySqlMachineEfficiencyRepository implements IMachineEfficiencyRepository {
  private static columnsEnsured = false;
  private static entryColumnsEnsured = false;

  private async ensureEntryColumns(): Promise<void> {
    if (MySqlMachineEfficiencyRepository.entryColumnsEnsured) return;
    const alters = [
      "ALTER TABLE machine_efficiency_entries ADD COLUMN machine_count INT NULL",
      "ALTER TABLE machine_efficiency_entries ADD COLUMN operator_name VARCHAR(255) NULL",
      "ALTER TABLE machine_efficiency_entries ADD COLUMN remarks TEXT NULL",
    ];
    for (const sql of alters) {
      try {
        await pool.execute(sql);
      } catch {
        // column already exists
      }
    }
    MySqlMachineEfficiencyRepository.entryColumnsEnsured = true;
  }

  private async ensureExtendedColumns(): Promise<void> {
    if (MySqlMachineEfficiencyRepository.columnsEnsured) return;
    const alters = [
      "ALTER TABLE machine_targets ADD COLUMN process_operation_no VARCHAR(255) NULL",
      "ALTER TABLE machine_targets ADD COLUMN process_description VARCHAR(500) NULL",
      "ALTER TABLE machine_targets ADD COLUMN linked_process VARCHAR(100) NULL",
      "ALTER TABLE machine_targets ADD COLUMN working_hours_per_shift DECIMAL(10,2) NULL",
      "ALTER TABLE machine_targets ADD COLUMN planned_downtime_per_shift DECIMAL(10,2) NULL",
      "ALTER TABLE machine_targets ADD COLUMN identical_machines INT NULL",
      "ALTER TABLE machine_targets ADD COLUMN shifts_per_day DECIMAL(10,2) NULL",
      "ALTER TABLE machine_targets ADD COLUMN days_per_week DECIMAL(10,2) NULL",
      "ALTER TABLE machine_targets ADD COLUMN weeks_per_year DECIMAL(10,2) NULL",
      "ALTER TABLE machine_targets ADD COLUMN total_available_hours_day DECIMAL(10,2) NULL",
      "ALTER TABLE machine_targets ADD COLUMN total_available_hours_week DECIMAL(10,2) NULL",
    ];
    for (const sql of alters) {
      try {
        await pool.execute(sql);
      } catch {
        // column already exists
      }
    }
    MySqlMachineEfficiencyRepository.columnsEnsured = true;
  }

  private mapTargetRow(row: any): MachineTarget {
    const numOrNull = (v: any) => (v !== null && v !== undefined && v !== "" ? parseFloat(v) : null);
    return {
      id: row.id,
      machineId: row.machine_id,
      machineName: row.machine_name,
      size: row.size,
      target: parseFloat(row.target),
      uom: row.uom,
      processOperationNo: row.process_operation_no ?? null,
      processDescription: row.process_description ?? null,
      linkedProcess: row.linked_process ?? null,
      workingHoursPerShift: numOrNull(row.working_hours_per_shift),
      plannedDowntimePerShift: numOrNull(row.planned_downtime_per_shift),
      identicalMachines: row.identical_machines !== null && row.identical_machines !== undefined ? parseInt(row.identical_machines, 10) : null,
      shiftsPerDay: numOrNull(row.shifts_per_day),
      daysPerWeek: numOrNull(row.days_per_week),
      weeksPerYear: numOrNull(row.weeks_per_year),
      totalAvailableHoursDay: numOrNull(row.total_available_hours_day),
      totalAvailableHoursWeek: numOrNull(row.total_available_hours_week),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // -- Targets --

  async createTarget(target: MachineTarget): Promise<void> {
    await this.ensureExtendedColumns();
    await pool.execute(
      `INSERT INTO machine_targets (
        id, machine_id, size, target, uom,
        process_operation_no, process_description, linked_process,
        working_hours_per_shift, planned_downtime_per_shift, identical_machines,
        shifts_per_day, days_per_week, weeks_per_year,
        total_available_hours_day, total_available_hours_week
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        target.id,
        target.machineId,
        target.size,
        target.target,
        target.uom,
        target.processOperationNo ?? null,
        target.processDescription ?? null,
        target.linkedProcess ?? null,
        target.workingHoursPerShift ?? null,
        target.plannedDowntimePerShift ?? null,
        target.identicalMachines ?? null,
        target.shiftsPerDay ?? null,
        target.daysPerWeek ?? null,
        target.weeksPerYear ?? null,
        target.totalAvailableHoursDay ?? null,
        target.totalAvailableHoursWeek ?? null,
      ]
    );
  }

  async updateTarget(id: string, data: Partial<MachineTarget>): Promise<void> {
    await this.ensureExtendedColumns();
    await pool.execute(
      `UPDATE machine_targets SET
        target = ?, uom = ?,
        process_operation_no = ?, process_description = ?, linked_process = ?,
        working_hours_per_shift = ?, planned_downtime_per_shift = ?, identical_machines = ?,
        shifts_per_day = ?, days_per_week = ?, weeks_per_year = ?,
        total_available_hours_day = ?, total_available_hours_week = ?
       WHERE id = ?`,
      [
        data.target ?? 0,
        data.uom ?? "",
        data.processOperationNo ?? null,
        data.processDescription ?? null,
        data.linkedProcess ?? null,
        data.workingHoursPerShift ?? null,
        data.plannedDowntimePerShift ?? null,
        data.identicalMachines ?? null,
        data.shiftsPerDay ?? null,
        data.daysPerWeek ?? null,
        data.weeksPerYear ?? null,
        data.totalAvailableHoursDay ?? null,
        data.totalAvailableHoursWeek ?? null,
        id,
      ]
    );
  }

  async deleteTarget(id: string): Promise<void> {
    await pool.execute(`UPDATE machine_targets SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?`, [id]);
  }

  async listTargets(machineId?: string): Promise<MachineTarget[]> {
    await this.ensureExtendedColumns();
    let query = `
      SELECT mt.*, m.name as machine_name
      FROM machine_targets mt
      LEFT JOIN machines m ON m.id = mt.machine_id
      WHERE mt.deleted_at IS NULL
    `;
    const params: any[] = [];
    if (machineId) {
      query += ` AND mt.machine_id = ?`;
      params.push(machineId);
    }
    query += ` ORDER BY mt.created_at DESC`;

    const [rows] = await pool.execute(query, params) as any[];
    return rows.map((row: any) => this.mapTargetRow(row));
  }

  async getTargetById(id: string): Promise<MachineTarget | null> {
    await this.ensureExtendedColumns();
    const [rows] = await pool.execute(
      `SELECT mt.*, m.name as machine_name FROM machine_targets mt LEFT JOIN machines m ON m.id = mt.machine_id WHERE mt.id = ? AND mt.deleted_at IS NULL`,
      [id]
    ) as any[];
    if (!rows.length) return null;
    return this.mapTargetRow(rows[0]);
  }

  async getTargetByMachineAndSize(machineId: string, size: string): Promise<MachineTarget | null> {
    await this.ensureExtendedColumns();
    const [rows] = await pool.execute(
      `SELECT * FROM machine_targets WHERE machine_id = ? AND size = ? AND deleted_at IS NULL`,
      [machineId, size]
    ) as any[];
    if (!rows.length) return null;
    return this.mapTargetRow(rows[0]);
  }

  // -- Entries --

  async createEntry(entry: MachineEfficiencyEntry): Promise<void> {
    await this.ensureEntryColumns();
    await pool.execute(
      `INSERT INTO machine_efficiency_entries 
        (id, department_id, machine_id, size, target, achieved, manpower_count, machine_count, operator_name, remarks, efficiency, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.id,
        entry.departmentId,
        entry.machineId,
        entry.size,
        entry.target,
        entry.achieved,
        entry.manpowerCount,
        entry.machineCount ?? null,
        entry.operatorName ?? null,
        entry.remarks ?? null,
        entry.efficiency,
        entry.createdBy,
      ]
    );
  }

  async listEntries(): Promise<MachineEfficiencyEntry[]> {
    await this.ensureEntryColumns();
    const query = `
      SELECT 
        mee.*,
        d.name as department_name,
        m.name as machine_name,
        u.full_name as created_by_name
      FROM machine_efficiency_entries mee
      LEFT JOIN departments d ON d.id = mee.department_id
      LEFT JOIN machines m ON m.id = mee.machine_id
      LEFT JOIN users u ON u.id = mee.created_by
      WHERE mee.deleted_at IS NULL
      ORDER BY mee.created_at DESC
    `;
    const [rows] = await pool.execute(query) as any[];
    return rows.map((row: any) => ({
      id: row.id,
      departmentId: row.department_id,
      departmentName: row.department_name,
      machineId: row.machine_id,
      machineName: row.machine_name,
      size: row.size,
      target: parseFloat(row.target),
      achieved: parseFloat(row.achieved),
      manpowerCount: parseInt(row.manpower_count, 10),
      machineCount: row.machine_count !== null && row.machine_count !== undefined ? parseInt(row.machine_count, 10) : null,
      operatorName: row.operator_name ?? null,
      remarks: row.remarks ?? null,
      efficiency: parseFloat(row.efficiency),
      createdBy: row.created_by,
      createdByName: row.created_by_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async getEntryById(id: string): Promise<MachineEfficiencyEntry | null> {
    const query = `
      SELECT 
        mee.*,
        d.name as department_name,
        m.name as machine_name,
        u.full_name as created_by_name
      FROM machine_efficiency_entries mee
      LEFT JOIN departments d ON d.id = mee.department_id
      LEFT JOIN machines m ON m.id = mee.machine_id
      LEFT JOIN users u ON u.id = mee.created_by
      WHERE mee.id = ? AND mee.deleted_at IS NULL
    `;
    const [rows] = await pool.execute(query, [id]) as any[];
    if (!rows.length) return null;
    const row = rows[0];
    return {
      id: row.id,
      departmentId: row.department_id,
      departmentName: row.department_name,
      machineId: row.machine_id,
      machineName: row.machine_name,
      size: row.size,
      target: parseFloat(row.target),
      achieved: parseFloat(row.achieved),
      manpowerCount: parseInt(row.manpower_count, 10),
      machineCount: row.machine_count !== null && row.machine_count !== undefined ? parseInt(row.machine_count, 10) : null,
      operatorName: row.operator_name ?? null,
      remarks: row.remarks ?? null,
      efficiency: parseFloat(row.efficiency),
      createdBy: row.created_by,
      createdByName: row.created_by_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
