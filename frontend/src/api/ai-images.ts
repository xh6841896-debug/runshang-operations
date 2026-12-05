import { apiRequest } from './http';

export type AiKind = 'GENERATE' | 'EDIT' | 'SPLIT' | 'UPSCALE';
// 模型标识随任务保存，图库与表单使用一致的显示名称。
export type AiModel = 'H3' | 'QWEN_IMAGE_2_1';
export const aiModelLabels: Record<AiModel, string> = { H3: 'MiniMax H3 Image', QWEN_IMAGE_2_1: 'Qwen-Image-2.1 Turbo' };
export interface AiAvailability { enabled: boolean; online: boolean; models?: AiModel[] }
export type AiFormat = 'LANDSCAPE' | 'PORTRAIT' | 'SQUARE' | 'ORIGINAL' | 'FOUR_THREE' | 'THREE_FOUR' | 'THREE_TWO' | 'TWO_THREE' | 'ULTRAWIDE' | 'CUSTOM';
export interface AiRegion { x: number; y: number; width: number; height: number }
export interface AiResult { id: string; kind: AiKind; prompt: string; psd: boolean; createdAt: string; model?: AiModel | null }
export interface AiGalleryItem extends AiResult { format: AiFormat; favorite: boolean; thumbnail?: string | null }
export interface AiGalleryQuery { page: number; query: string; kind: AiKind | ''; day: string; favorites: boolean }
export interface AiJob {
  id: string;
  kind: AiKind;
  prompt: string;
  format: AiFormat;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  psd: boolean;
  createdAt: string;
  failure: string | null;
  model?: AiModel | null;
  // 按已完成的模型采样步数计算，文件保存期间仍由 status 表达任务状态。
  samplingPercent?: number | null;
  canvasWidth?: number | null;
  canvasHeight?: number | null;
  optimizePrompt?: boolean;
}
export interface AiPromptPlan {
  status: 'QUEUED' | 'RUNNING' | 'PLANNED' | 'FAILED';
  text?: string | null;
  copy?: string | null;
  failure?: string | null;
}

// 浏览器仅访问员工接口，工作机凭据和对象键始终保留在服务端。
export const aiImages = {
  status: () => apiRequest<AiAvailability>('/ai-images/status'),
  jobs: () => apiRequest<AiJob[]>('/ai-images/jobs?queue=true'),
  gallery: ({ page, query, kind, day, favorites }: AiGalleryQuery) => {
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set('query', query);
    if (kind) params.set('kind', kind);
    if (day) params.set('day', day);
    if (favorites) params.set('favorites', 'true');
    return apiRequest<{ items: AiGalleryItem[]; hasMore: boolean }>('/ai-images/gallery?' + params);
  },
  favorite: (id: string, selected: boolean) =>
    apiRequest<void>('/ai-images/jobs/' + id + '/favorite?selected=' + selected, { method: 'PUT' }),
  remove: (id: string) => apiRequest<void>('/ai-images/jobs/' + id, { method: 'DELETE' }),
  archive: (id: string, project: string, name: string) =>
    apiRequest<string>('/ai-images/jobs/' + id + '/archive', { method: 'POST', body: JSON.stringify({ project, name }) }),
  create: (body: FormData) => apiRequest<string>('/ai-images/jobs', { method: 'POST', body }),
  createPlan: (body: FormData) => apiRequest<string>('/ai-images/plans', { method: 'POST', body }),
  plan: (id: string) => apiRequest<AiPromptPlan>('/ai-images/plans/' + id),
  image: (id: string, download = false) => apiRequest<string>('/ai-images/jobs/' + id + '/image?download=' + download),
  psd: (id: string) => apiRequest<string>('/ai-images/jobs/' + id + '/psd'),
};
