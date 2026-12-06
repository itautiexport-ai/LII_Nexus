import { axiosInstance } from "../../../services/api/axiosInstance";

export interface JarvisChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface JarvisActionResult {
  tool: string;
  title: string;
  details: string;
  success: boolean;
}

export interface JarvisChatResponse {
  reply: string;
  spokenText: string;
  actionsExecuted: JarvisActionResult[];
  navigateTo?: { path: string; label: string } | null;
  requiresApiKey?: boolean;
}

export interface JarvisConfigStatus {
  configured: boolean;
  model: string;
  source: "env" | "db" | "none";
}

export const jarvisApi = {
  getConfig: async (): Promise<JarvisConfigStatus> => {
    const res = await axiosInstance.get("/jarvis/config");
    return res.data.data;
  },

  saveConfig: async (apiKey: string): Promise<JarvisConfigStatus> => {
    const res = await axiosInstance.post("/jarvis/config", { apiKey });
    return res.data.data;
  },

  chat: async (messages: JarvisChatMessage[]): Promise<JarvisChatResponse> => {
    const res = await axiosInstance.post("/jarvis/chat", { messages });
    return res.data.data;
  },
};

