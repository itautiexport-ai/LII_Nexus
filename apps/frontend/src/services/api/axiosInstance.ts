import { isModuleCrudConfigured, resolveModuleCrudAccess } from "../../shared/utils/moduleCrud";
import { moduleCrudDenial } from "../../shared/utils/moduleCrudRoutes";
import { beginRequest, finishRequest } from "../../shared/performance/requestActivity";
import axios from "axios";
import { env } from "../../config/env";
import { useAuthStore } from "../../modules/auth/hooks/useAuthStore";

export const axiosInstance = axios.create({
  baseURL: env.apiBaseUrl,
  withCredentials: true, // sends the httpOnly refresh-token cookie
});

axiosInstance.interceptors.request.use((config) => {
  let denial = moduleCrudDenial(useAuthStore.getState().user, config.url || "", config.method, config.data);
  const contextLabel = typeof window !== "undefined" ? document.querySelector<HTMLElement>("[data-crud-module]")?.dataset.crudModule : undefined;
  const user = useAuthStore.getState().user;
  if (contextLabel && isModuleCrudConfigured(user?.roles || [],contextLabel) && /(?:^|\/)upload(?:\?|$)/.test(config.url || "")) {
    const access = resolveModuleCrudAccess(user,contextLabel);
    if (!access.canWrite && !access.canEdit) denial = `${contextLabel}: Write or Edit permission is required.`;
  }
  if (denial) throw new axios.AxiosError(denial, "ERR_MODULE_ACCESS", config, undefined, {
    data: { message: denial, error: { message: denial } }, status: 403, statusText: "Forbidden", headers: {}, config
  });
  (config as typeof config & { nexusRequestId?: number }).nexusRequestId = beginRequest(config.url,config.method);
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

axiosInstance.interceptors.response.use(
  (response) => {
    finishRequest((response.config as { nexusRequestId?: number }).nexusRequestId, response.status);
    return response;
  },
  async (error) => {
    finishRequest(error.config?.nexusRequestId, error.response?.status || 0, axios.isCancel(error));
    const originalRequest = error.config;
    const isAuthRoute = originalRequest.url?.includes("/auth/login") || originalRequest.url?.includes("/auth/refresh");
    
    if (error.response?.status === 401 && !originalRequest._retry && !isAuthRoute) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = axiosInstance
          .post("/auth/refresh")
          .then((res) => {
            const newToken = res.data.data.accessToken as string;
            useAuthStore.getState().setAccessToken(newToken);
            return newToken;
          })
          .catch(() => {
            useAuthStore.getState().clear();
            return null;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }
      const newToken = await refreshPromise;
      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return axiosInstance(originalRequest);
      }
    }
    return Promise.reject(error);
  }
);
