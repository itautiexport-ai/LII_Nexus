import { loadAllTablePages } from "../../../../../shared/utils/loadAllTablePages";
import { axiosInstance } from "../../../../../services/api/axiosInstance";

export interface EmployeeRecord {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  departmentId: string | null;
  designationId: string | null;
  managerId: string | null;
  userId: string | null;
  departmentName: string | null;
  designationTitle: string | null;
  managerName: string | null;
  dateOfJoining: string | null;
  birthday: string | null;
  anniversary: string | null;
  status: "active" | "inactive";
  salary: number;
}

export const employeesApi = {
  async getMe(): Promise<EmployeeRecord | null> {
    const res = await axiosInstance.get("/employees/me");
    return res.data.data;
  },
  async list(search = ""): Promise<EmployeeRecord[]> {
    const res = await axiosInstance.get("/employees", { params: { search, page: 1, pageSize: 1000 } });
    return res.data.data;
  },
  async listForDropdown(search = ""): Promise<EmployeeRecord[]> {
    return loadAllTablePages<EmployeeRecord>(async (page, pageSize) => {
      const res = await axiosInstance.get("/employees", { params: { search, page, pageSize } });
      return { items: res.data.data, totalItems: res.data.meta?.totalItems ?? res.data.data.length };
    });
  },
  async create(payload: {
    employeeCode: string; fullName: string; email?: string; phone?: string;
    departmentId?: string | null; designationId?: string | null; managerId?: string | null; dateOfJoining?: string;
    birthday?: string; anniversary?: string; salary?: number;
  }) {
    const res = await axiosInstance.post("/employees", payload);
    return res.data.data as EmployeeRecord;
  },
  async update(id: string, payload: Partial<{
    employeeCode: string; fullName: string; email: string | null; phone: string | null;
    departmentId: string | null; designationId: string | null; managerId: string | null; userId: string | null;
    dateOfJoining: string | null; birthday: string | null; anniversary: string | null; status: string; salary: number;
  }>) {
    const res = await axiosInstance.patch(`/employees/${id}`, payload);
    return res.data.data as EmployeeRecord;
  },
  async remove(id: string) {
    await axiosInstance.delete(`/employees/${id}`);
  },
};
