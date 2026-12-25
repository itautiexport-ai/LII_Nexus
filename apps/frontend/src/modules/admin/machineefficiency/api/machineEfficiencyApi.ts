import { axiosInstance } from "../../../../services/api/axiosInstance";

export interface MachineTarget {
  id: string;
  machineId: string;
  machineName?: string;
  size: string;
  target: number;
  uom: string;
  processOperationNo?: string | null;
  processDescription?: string | null;
  linkedProcess?: string | null;
  workingHoursPerShift?: number | null;
  plannedDowntimePerShift?: number | null;
  identicalMachines?: number | null;
  shiftsPerDay?: number | null;
  daysPerWeek?: number | null;
  weeksPerYear?: number | null;
  totalAvailableHoursDay?: number | null;
  totalAvailableHoursWeek?: number | null;
  createdAt: string;
}

export interface CreateMachineTargetPayload {
  machineId: string;
  size: string;
  target: number;
  uom: string;
  processOperationNo?: string | null;
  processDescription?: string | null;
  linkedProcess?: string | null;
  workingHoursPerShift?: number | null;
  plannedDowntimePerShift?: number | null;
  identicalMachines?: number | null;
  shiftsPerDay?: number | null;
  daysPerWeek?: number | null;
  weeksPerYear?: number | null;
  totalAvailableHoursDay?: number | null;
  totalAvailableHoursWeek?: number | null;
}

export interface MachineEfficiencyEntry {
  id: string;
  departmentId: string;
  departmentName?: string;
  machineId: string;
  machineName?: string;
  size: string;
  target: number;
  achieved: number;
  manpowerCount: number;
  machineCount?: number | null;
  operatorName?: string | null;
  remarks?: string | null;
  efficiency: number;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
}

export interface CreateMachineEfficiencyEntryPayload {
  departmentId: string;
  machineId: string;
  size: string;
  target: number;
  achieved: number;
  manpowerCount: number;
  machineCount?: number | null;
  operatorName?: string | null;
  remarks?: string | null;
}

export const machineEfficiencyApi = {
  // Targets
  listTargets: (machineId?: string) =>
    axiosInstance.get<MachineTarget[]>("/machine-targets", { params: { machineId } }).then((r) => r.data),
  
  createTarget: (data: CreateMachineTargetPayload) =>
    axiosInstance.post<MachineTarget>("/machine-targets", data).then((r) => r.data),
  
  updateTarget: (id: string, data: Partial<CreateMachineTargetPayload>) =>
    axiosInstance.patch<MachineTarget>(`/machine-targets/${id}`, data).then((r) => r.data),
  
  deleteTarget: (id: string) =>
    axiosInstance.delete(`/machine-targets/${id}`).then((r) => r.data),

  // Efficiency Entries
  listEntries: () =>
    axiosInstance.get<MachineEfficiencyEntry[]>("/machine-efficiency").then((r) => r.data),

  createEntry: (data: CreateMachineEfficiencyEntryPayload) =>
    axiosInstance.post<MachineEfficiencyEntry>("/machine-efficiency", data).then((r) => r.data),
};
