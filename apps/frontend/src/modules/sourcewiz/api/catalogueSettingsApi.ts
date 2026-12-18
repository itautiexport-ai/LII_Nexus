import { axiosInstance } from '../../../services/api/axiosInstance';
export const catalogueSettingsApi={
 async get<T>(key:string,fallback:T):Promise<T>{const value=(await axiosInstance.get('/catalogue/settings/'+encodeURIComponent(key))).data.data;return value?.value??fallback;},
 async save(key:string,value:any){await axiosInstance.put('/catalogue/settings/'+encodeURIComponent(key),{value});}
};
