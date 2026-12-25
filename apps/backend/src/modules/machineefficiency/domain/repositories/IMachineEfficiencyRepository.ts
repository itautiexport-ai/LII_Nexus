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
  updatedAt: string;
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
  updatedAt: string;
}

export interface IMachineEfficiencyRepository {
  // Machine Targets
  createTarget(target: MachineTarget): Promise<void>;
  updateTarget(id: string, data: Partial<MachineTarget>): Promise<void>;
  deleteTarget(id: string): Promise<void>;
  listTargets(machineId?: string): Promise<MachineTarget[]>;
  getTargetById(id: string): Promise<MachineTarget | null>;
  getTargetByMachineAndSize(machineId: string, size: string): Promise<MachineTarget | null>;

  // Efficiency Entries
  createEntry(entry: MachineEfficiencyEntry): Promise<void>;
  listEntries(): Promise<MachineEfficiencyEntry[]>;
  getEntryById(id: string): Promise<MachineEfficiencyEntry | null>;
}
