import { axiosInstance } from "../../../services/api/axiosInstance";

export interface FmsManager {
  id: string;
  name: string;
  sopVideoLink: string | null;
  description: string;
  formFields?: any[];
  createdAt: string;
}

export interface CreateFmsManagerDto {
  name: string;
  sopVideoLink?: string;
  description: string;
  formFields?: any[];
}

export interface FmsStep {
  id: string;
  fmsId: string;
  stepName: string;
  doerEmployeeIds: string[];
  timelineHours: number;
  timelineUnit: "hours" | "days";
  isSequential: boolean;
  sequenceOrder: number;
  dependsOnStepIds?: string[];
  createdAt: string;
}

export interface CreateFmsStepDto {
  stepName: string;
  doerEmployeeIds: string[];
  timelineHours: number;
  timelineUnit: "hours" | "days";
  isSequential?: boolean;
  sequenceOrder?: number;
  dependsOnStepIds?: string[];
}

export const fmsApi = {
  async assignTaskOwner(payload: { instanceIds: string[]; taskOwnerEmployeeId: string; expectedOwners: Record<string, string | null> }) {
    const res = await axiosInstance.put("/fms/instances/task-owner", payload);
    return res.data.data as { instanceId: string; referenceTitle: string; taskOwnerId: string; taskOwnerName: string; remainingTasks: number; changed: boolean }[];
  },

  async getAll(): Promise<FmsManager[]> {
    const res = await axiosInstance.get("/fms");
    return Array.isArray(res.data?.data) ? res.data.data : [];
  },

  async create(payload: CreateFmsManagerDto): Promise<FmsManager> {
    const res = await axiosInstance.post("/fms", payload);
    return res.data.data;
  },

  async update(fmsId: string, payload: CreateFmsManagerDto): Promise<FmsManager> {
    const res = await axiosInstance.put(`/fms/${fmsId}`, payload);
    return res.data.data;
  },

  async delete(fmsId: string): Promise<void> {
    await axiosInstance.delete(`/fms/${fmsId}`);
  },

  async addStep(fmsId: string, payload: CreateFmsStepDto): Promise<FmsStep> {
    const res = await axiosInstance.post(`/fms/${fmsId}/steps`, payload);
    return res.data.data;
  },

  async getSteps(fmsId: string): Promise<FmsStep[]> {
    const res = await axiosInstance.get(`/fms/${fmsId}/steps`);
    return res.data.data;
  },

  async getAllStepsGlobal(): Promise<(FmsStep & { managerName: string })[]> {
    const res = await axiosInstance.get(`/fms-global-steps`);
    return res.data.data;
  },

  async updateStep(stepId: string, payload: CreateFmsStepDto): Promise<FmsStep> {
    const res = await axiosInstance.put(`/fms/steps/${stepId}`, payload);
    return res.data.data;
  },

  async reorderStep(stepId: string, direction: "up" | "down"): Promise<void> {
    await axiosInstance.put(`/fms/steps/${stepId}/reorder`, { direction });
  },

  async deleteStep(stepId: string): Promise<void> {
    await axiosInstance.delete(`/fms/steps/${stepId}`);
  },

  async startInstance(fmsManagerId: string, referenceTitle: string, formData?: any) {
    const res = await axiosInstance.post(`/fms/${fmsManagerId}/start`, { referenceTitle, formData });
    return res.data.data;
  },

  async getInstances(fmsManagerId: string) {
    const res = await axiosInstance.get(`/fms/${fmsManagerId}/instances`);
    return res.data.data;
  },

  async deleteInstance(instanceId: string) {
    const res = await axiosInstance.delete(`/fms/instances/${instanceId}`);
    return res.data;
  },

  async getMyTasks(params?: string | { status?: string; page?: number; pageSize?: number; search?: string; process?: string }) {
    const queryParams = typeof params === "string" ? { status: params } : (params || {});
    const res = await axiosInstance.get(`/fms-tasks/me`, { params: queryParams });
    const items = Array.isArray(res.data?.data) ? res.data.data : [];
    const meta = res.data?.meta || {};
    return {
      items,
      totalItems: meta.totalItems ?? items.length,
      page: meta.page ?? 1,
      pageSize: meta.pageSize ?? 100,
      totalPages: meta.totalPages ?? 1,
      counts: meta.counts ?? {
        actionNeeded: 0,
        pending: 0,
        completed: 0,
        total: 0,
      },
      processNames: (meta.processNames as string[]) || [],
    };
  },

  async completeTask(instanceStepId: string, inputData: any = {}) {
    const res = await axiosInstance.post(`/fms-tasks/${instanceStepId}/complete`, { inputData });
    return res.data.data;
  },

  async addStepNote(instanceStepId: string, note: string) {
    const res = await axiosInstance.post(`/fms-tasks/${instanceStepId}/note`, { note });
    return res.data.data;
  },

  async updateStepNote(instanceStepId: string, noteId: string, note: string) {
    const res = await axiosInstance.put(`/fms-tasks/${instanceStepId}/note/${noteId}`, { note });
    return res.data.data;
  }
};
