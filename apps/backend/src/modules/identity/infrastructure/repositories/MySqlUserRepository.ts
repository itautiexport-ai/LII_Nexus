import { v4 as uuid } from "uuid";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { User } from "../../domain/entities/User";
import { CreateUserData, IUserRepository, UpdateUserData, UserListParams } from "../../domain/repositories/IUserRepository";
import { ConflictError } from "../../../../core/domain/errors/DomainError";

function mapRow(row: any): User {
  return {
    id: row.id,
    employeeCode: row.employee_code,
    email: row.email,
    passwordHash: row.password_hash,
    tempPassword: row.temp_password,
    fullName: row.full_name,
    whatsappNumber: row.whatsapp_number,
    avatarUrl: row.avatar_url,
    status: row.status,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export class MySqlUserRepository implements IUserRepository {
  constructor(private readonly listDb: any = pool) {}
  async findById(id: string): Promise<User | null> {
    const [rows] = await pool.query<any[]>("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL", [id]);
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async findByIdentifier(identifier: string): Promise<User | null> {
    const [rows] = await pool.query<any[]>(
      "SELECT * FROM users WHERE (email = ? OR employee_code = ?) AND deleted_at IS NULL",
      [identifier, identifier]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async list(params: UserListParams) {
    // One current linked employee per stable user ID, including legacy duplicate links.
    const joins = `FROM users u
      LEFT JOIN employees e ON e.id = (
        SELECT linked.id FROM employees linked WHERE linked.user_id = u.id
        ORDER BY linked.deleted_at IS NULL DESC, linked.created_at DESC, linked.id DESC LIMIT 1
      )
      LEFT JOIN departments d ON d.id = e.department_id
      LEFT JOIN designations desig ON desig.id = e.designation_id`;
    const normalized = (column: string) => `LOWER(REGEXP_REPLACE(TRIM(COALESCE(CAST(${column} AS CHAR), '')), '[[:space:]]+', ' '))`;
    const conditions = ['u.deleted_at IS NULL'];
    const values: unknown[] = [];
    const search = (params.search || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (search) {
      const fields = ['COALESCE(NULLIF(e.full_name, \'\'), u.full_name)', 'u.email', 'u.employee_code', 'e.employee_code', 'd.name', 'desig.title', 'u.whatsapp_number'];
      conditions.push('(' + fields.map(column => `${normalized(column)} LIKE ? ESCAPE '!'`).join(' OR ') + ')');
      const pattern = '%' + search.replace(/[!%_]/g, character => '!' + character) + '%';
      values.push(...fields.map(() => pattern));
    }
    if (params.departmentId) { conditions.push('e.department_id = ?'); values.push(params.departmentId); }
    const where = 'WHERE ' + conditions.join(' AND ');
    const sorts: Record<string,string> = { fullName: "COALESCE(NULLIF(e.full_name, ''), u.full_name)", email:'u.email', department:'d.name', designation:'desig.title', status:'u.status', tempPassword:'u.temp_password', employeeCode:'u.employee_code', whatsappNumber:'u.whatsapp_number' };
    const column = params.sortBy && Object.prototype.hasOwnProperty.call(sorts, params.sortBy) ? sorts[params.sortBy] : null;
    const order = column ? `${normalized(column)} ${params.sortDirection === 'desc' ? 'DESC' : 'ASC'}, u.id ASC` : 'u.created_at DESC, u.id DESC';
    const [rows] = await this.listDb.query(
      `SELECT u.*, COALESCE(NULLIF(e.full_name, ''), u.full_name) AS full_name ${joins} ${where} ORDER BY ${order} LIMIT ? OFFSET ?`,
      [...values, params.pageSize, (params.page - 1) * params.pageSize]
    );
    const [counts] = await this.listDb.query(`SELECT COUNT(*) AS total ${joins} ${where}`, values);
    return { items: rows.map(mapRow), total: Number(counts[0].total) };
  }

  async create(data: CreateUserData): Promise<User> {
    const id = data.id || uuid();
    try {
      await pool.query(
        `INSERT INTO users (id, employee_code, email, password_hash, temp_password, full_name, whatsapp_number, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        [id, data.employeeCode, data.email, data.passwordHash, data.tempPassword || null, data.fullName, data.whatsappNumber || null]
      );
      return (await this.findById(id))!;
    } catch (err: any) {
      if (err.code === "ER_DUP_ENTRY") {
        throw new ConflictError("An employee with this Employee Code / Login ID already exists.");
      }
      throw err;
    }
  }

  async update(id: string, changes: UpdateUserData): Promise<User> {
    const fields: string[] = [];
    const values: unknown[] = [];

    if (changes.email !== undefined) { fields.push("email = ?"); values.push(changes.email); }
    if (changes.employeeCode !== undefined) { fields.push("employee_code = ?"); values.push(changes.employeeCode); }
    if (changes.fullName !== undefined) { fields.push("full_name = ?"); values.push(changes.fullName); }
    if (changes.whatsappNumber !== undefined) { fields.push("whatsapp_number = ?"); values.push(changes.whatsappNumber); }
    if ((changes as any).avatarUrl !== undefined) { fields.push("avatar_url = ?"); values.push((changes as any).avatarUrl); }
    if (changes.status !== undefined) { fields.push("status = ?"); values.push(changes.status); }
    if (changes.passwordHash !== undefined) { fields.push("password_hash = ?"); values.push(changes.passwordHash); }

    if (fields.length > 0) {
      values.push(id);
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.query(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, values);
        if (changes.fullName !== undefined) {
          await conn.query("UPDATE employees SET full_name = ? WHERE user_id = ? AND deleted_at IS NULL", [changes.fullName, id]);
        }
        await conn.commit();
      } catch (error) { await conn.rollback(); throw error; }
      finally { conn.release(); }
    }
    return (await this.findById(id))!;
  }

  async softDelete(id: string): Promise<void> {
    try {
      await pool.query("DELETE FROM users WHERE id = ?", [id]);
    } catch (err: any) {
      if (err.code === "ER_ROW_IS_REFERENCED_2") {
        await pool.query(
          "UPDATE users SET deleted_at = NOW(), status = 'inactive', email = CONCAT(email, '-del-', SUBSTRING(id, 1, 6)), employee_code = IF(employee_code IS NULL, NULL, CONCAT(employee_code, '-del-', SUBSTRING(id, 1, 6))) WHERE id = ?",
          [id]
        );
      } else {
        throw err;
      }
    }
  }

  async touchLastLogin(id: string): Promise<void> {
    await pool.query("UPDATE users SET last_login_at = NOW() WHERE id = ?", [id]);
  }
}
