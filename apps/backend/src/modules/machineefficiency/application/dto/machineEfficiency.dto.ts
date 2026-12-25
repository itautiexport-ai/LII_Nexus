import { z } from "zod";

const workingStandardFields = {
  processOperationNo: z.string().nullable().optional(),
  processDescription: z.string().nullable().optional(),
  linkedProcess: z.string().nullable().optional(),
  workingHoursPerShift: z.number().min(0).nullable().optional(),
  plannedDowntimePerShift: z.number().min(0).nullable().optional(),
  identicalMachines: z.number().int().min(0).nullable().optional(),
  shiftsPerDay: z.number().min(0).nullable().optional(),
  daysPerWeek: z.number().min(0).nullable().optional(),
  weeksPerYear: z.number().min(0).nullable().optional(),
  totalAvailableHoursDay: z.number().min(0).nullable().optional(),
  totalAvailableHoursWeek: z.number().min(0).nullable().optional(),
};

export const createMachineTargetSchema = z.object({
  machineId: z.string().uuid("Invalid machine ID"),
  size: z.string().min(1, "Size is required"),
  target: z.number().min(0, "Target must be positive"),
  uom: z.string().min(1, "UOM is required"),
  ...workingStandardFields,
});

export const updateMachineTargetSchema = z.object({
  target: z.number().min(0, "Target must be positive"),
  uom: z.string().min(1, "UOM is required"),
  ...workingStandardFields,
});

export const createMachineEfficiencyEntrySchema = z.object({
  departmentId: z.string().uuid("Invalid department ID"),
  machineId: z.string().uuid("Invalid machine ID"),
  size: z.string().min(1, "Size is required"),
  target: z.number().min(0, "Target must be positive"),
  achieved: z.number().min(0, "Achieved must be positive"),
  manpowerCount: z.number().int().min(1, "Manpower count must be at least 1"),
  machineCount: z.number().int().min(1, "Number of machines must be at least 1").nullable().optional(),
  operatorName: z.string().nullable().optional(),
  remarks: z.string().nullable().optional(),
});

export type CreateMachineTargetDto = z.infer<typeof createMachineTargetSchema>;
export type UpdateMachineTargetDto = z.infer<typeof updateMachineTargetSchema>;
export type CreateMachineEfficiencyEntryDto = z.infer<typeof createMachineEfficiencyEntrySchema>;
