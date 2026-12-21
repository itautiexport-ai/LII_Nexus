import { parseVisitorTime, storedVisitorTime, validateVisitorTimeOrder, VisitorTimeError } from "../../application/services/VisitorTimes";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { v4 as uuid } from "uuid";

export interface SecurityNightFormRecord {
  id: string;
  guard_name: string;
  shift_date: string;
  gate_location: string | null;
  patrol_status: string;
  observations: string | null;
  remarks: string | null;
  image_url: string | null;
  photo_captured_at: Date | null;
  created_at: Date;
}

export interface SecurityVisitorEntryRecord {
  id: string;
  visitor_name: string;
  phone: string | null;
  company_name: string | null;
  person_to_meet: string | null;
  purpose: string | null;
  image_url: string | null;
  photo_captured_at: Date | null;
  in_time: Date;
  out_time: Date | null;
  status: 'Checked-In' | 'Checked-Out';
  created_at: Date;
}

export class SecurityCustomRepository {
  constructor(private readonly dbPool: any = pool) {}
  // Security Night Form
  async findAllNightForms(): Promise<SecurityNightFormRecord[]> {
    const [rows] = await this.dbPool.query("SELECT * FROM security_night_forms ORDER BY created_at DESC");
    return rows as SecurityNightFormRecord[];
  }

  async createNightForm(data: {
    guardName: string;
    shiftDate: string;
    gateLocation?: string;
    patrolStatus?: string;
    observations?: string;
    remarks?: string;
    imageUrl?: string;
    photoCapturedAt?: string;
  }): Promise<SecurityNightFormRecord> {
    const id = uuid();
    const photoTime = data.photoCapturedAt ? new Date(data.photoCapturedAt) : null;
    await this.dbPool.query(
      `INSERT INTO security_night_forms (id, guard_name, shift_date, gate_location, patrol_status, observations, remarks, image_url, photo_captured_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.guardName,
        data.shiftDate,
        data.gateLocation || null,
        data.patrolStatus || 'Normal',
        data.observations || null,
        data.remarks || null,
        data.imageUrl || null,
        photoTime,
      ]
    );
    const [rows] = await this.dbPool.query("SELECT * FROM security_night_forms WHERE id = ?", [id]);
    return (rows as SecurityNightFormRecord[])[0];
  }

  async deleteNightForm(id: string): Promise<void> {
    await this.dbPool.query("DELETE FROM security_night_forms WHERE id = ?", [id]);
  }

  // Visitor Entry
  async findAllVisitorEntries(): Promise<SecurityVisitorEntryRecord[]> {
    const [rows] = await this.dbPool.query("SELECT * FROM security_visitor_entries ORDER BY in_time DESC");
    return rows as SecurityVisitorEntryRecord[];
  }

  async createVisitorEntry(data: {
    visitorName: string;
    phone?: string;
    companyName?: string;
    personToMeet?: string;
    purpose?: string;
    imageUrl?: string;
    photoCapturedAt?: string;
    inTime?: string;
    outTime?: string;
  }): Promise<SecurityVisitorEntryRecord> {
    const now = new Date(Math.floor(Date.now() / 1000) * 1000);
    const entry = parseVisitorTime(data.inTime, "Entry time", now);
    const exit = parseVisitorTime(data.outTime, "Exit time", now);
    validateVisitorTimeOrder(entry || now, exit);
    const id = uuid();
    await this.dbPool.query(
      `INSERT INTO security_visitor_entries (id, visitor_name, phone, company_name, person_to_meet, purpose, image_url, photo_captured_at, in_time, out_time, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, UTC_TIMESTAMP()), ?, ?)`,
      [id, data.visitorName, data.phone || null, data.companyName || null, data.personToMeet || null,
       data.purpose || null, data.imageUrl || null, data.photoCapturedAt || null, entry || null, exit || null,
       exit ? 'Checked-Out' : 'Checked-In']
    );
    const [rows] = await this.dbPool.query("SELECT * FROM security_visitor_entries WHERE id = ?", [id]);
    return rows[0];
  }

  async checkOutVisitorEntry(id: string, outTime?: string, actorUserId?: string): Promise<SecurityVisitorEntryRecord> {
    return this.saveVisitorTimes(id, { outTime }, actorUserId, true);
  }

  async updateVisitorTimes(id: string, times: { inTime?: string; outTime?: string }, actorUserId?: string): Promise<SecurityVisitorEntryRecord> {
    if (times.inTime === undefined && times.outTime === undefined) throw new VisitorTimeError("Provide an entry or exit time.");
    return this.saveVisitorTimes(id, times, actorUserId, false);
  }

  private async saveVisitorTimes(id: string, times: { inTime?: string; outTime?: string }, actorUserId: string | undefined, checkout: boolean): Promise<SecurityVisitorEntryRecord> {
    const now = new Date(Math.floor(Date.now() / 1000) * 1000);
    const requestedEntry = parseVisitorTime(times.inTime, "Entry time", now);
    const requestedExit = parseVisitorTime(times.outTime, "Exit time", now);
    const connection = await this.dbPool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.query("SELECT * FROM security_visitor_entries WHERE id = ? FOR UPDATE", [id]);
      if (!rows.length) throw new VisitorTimeError("Visitor entry not found.", 404);
      const before = rows[0];
      if (checkout && before.out_time) {
        if (times.outTime !== undefined) throw new VisitorTimeError("Already checked out. Use Edit visit times to correct the recorded exit.", 409);
        await connection.commit();
        return before;
      }
      const entry = requestedEntry || storedVisitorTime(before.in_time);
      const exit = requestedExit || (before.out_time ? storedVisitorTime(before.out_time) : checkout ? now : null);
      validateVisitorTimeOrder(entry, exit);
      const status = exit ? 'Checked-Out' : 'Checked-In';
      await connection.query("UPDATE security_visitor_entries SET in_time = ?, out_time = ?, status = ? WHERE id = ?", [entry, exit, status, id]);
      await connection.query(
        "INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, before_state, after_state) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [uuid(), actorUserId || null, 'VISITOR_TIMES_UPDATED', 'SecurityVisitorEntry', id,
         JSON.stringify({ inTime: before.in_time, outTime: before.out_time, status: before.status }),
         JSON.stringify({ inTime: entry.toISOString(), outTime: exit?.toISOString() || null, status })]
      );
      const [updated] = await connection.query("SELECT * FROM security_visitor_entries WHERE id = ?", [id]);
      await connection.commit();
      return updated[0];
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
  }

  async deleteVisitorEntry(id: string): Promise<void> {
    await this.dbPool.query("DELETE FROM security_visitor_entries WHERE id = ?", [id]);
  }
}
