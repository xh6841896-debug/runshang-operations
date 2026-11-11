import { apiRequest } from "./http";
import type { VenueDocument } from "../venue/layout";
import type { ModelBlueprint } from "../venue/blueprint-model";
/** 活动布置独立于共享底图；revision 是当前编辑对象的修订号，防止多人保存覆盖。 */
export interface VenueLayoutView { venueId: string | null; venueName: string; revision: number; document: VenueDocument; activitySnapshot: boolean; templates: { id: string; name: string; document: VenueDocument; createdAt: string }[] }
const input = (value: unknown) => ({ body: JSON.stringify(value) });
export const venueLayoutApi = {
  get: (id: string) => apiRequest<VenueLayoutView>(`/resources/${id}/layout`),
  save: (id: string, revision: number, document: VenueDocument) => apiRequest<VenueLayoutView>(`/resources/${id}/layout`, { method: "PUT", ...input({ revision, document }) }),
  template: (id: string, name: string, document: VenueDocument) => apiRequest<string>(`/resources/${id}/layout/templates`, { method: "POST", ...input({ name, document }) }),
  activity: (p: string, a: string, venueId?: string) => apiRequest<VenueLayoutView>(`/projects/${p}/activities/${a}/venue-layout${venueId ? `?venueId=${encodeURIComponent(venueId)}` : ""}`),
  saveActivity: (p: string, a: string, venueId: string, revision: number, document: VenueDocument) => apiRequest<VenueLayoutView>(`/projects/${p}/activities/${a}/venue-layout`, { method: "PUT", ...input({ venueId, revision, document }) }),
  deepSeekAvailable: () => apiRequest<boolean>("/venue-layout/deepseek"),
  // 仅提交当前预览图，使用固定文件名，不传活动名单或原文件名。
  analyzeWithDeepSeek(venueId:string, project:string, activity:string, drawing:Blob, signal:AbortSignal) {
    const query=new URLSearchParams({venueId});
    if(project && activity) { query.set("project",project); query.set("activity",activity); }
    const body=new FormData();
    body.append("drawing",drawing,"drawing.png");
    return apiRequest<ModelBlueprint>(`/venue-layout/deepseek?${query}`,{method:"POST",body,signal});
  },
};
