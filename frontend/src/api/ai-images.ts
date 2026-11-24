import { apiRequest } from './http';

export type AiKind = 'GENERATE' | 'EDIT' | 'SPLIT';
export type AiFormat = 'LANDSCAPE' | 'PORTRAIT' | 'SQUARE';
export interface AiJob {
  id: string;
  kind: AiKind;
  prompt: string;
  format: AiFormat;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  psd: boolean;
  createdAt: string;
  failure: string | null;
}

// 浏览器仅访问员工接口，工作机凭据和对象键始终保留在服务端。
export const aiImages = {
  status: () => apiRequest<{ enabled: boolean; online: boolean }>('/ai-images/status'),
  jobs: () => apiRequest<AiJob[]>('/ai-images/jobs'),
  create: (body: FormData) => apiRequest<string>('/ai-images/jobs', { method: 'POST', body }),
  image: (id: string, download = false) => apiRequest<string>('/ai-images/jobs/' + id + '/image?download=' + download),
  psd: (id: string) => apiRequest<string>('/ai-images/jobs/' + id + '/psd'),
};
