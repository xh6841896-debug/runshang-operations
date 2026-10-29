import { apiRequest } from "./http";
import type { VenueDocument } from "../venue/layout";
/** 活动布置独立于共享底图；revision 是当前编辑对象的修订号，防止多人保存覆盖。 */
export interface VenueLayoutView { venueId: string | null; venueName: string; revision: number; document: VenueDocument; activitySnapshot: boolean; templates: { id: string; name: string; document: VenueDocument; createdAt: string }[] }
const input = (value: unknown) => ({ body: JSON.stringify(value) });
export const venueLayoutApi = {
  get: (id: string) => apiRequest<VenueLayoutView>(`/resources/${id}/layout`),
  save: (id: string, revision: number, document: VenueDocument) => apiRequest<VenueLayoutView>(`/resources/${id}/layout`, { method: "PUT", ...input({ revision, document }) }),
  template: (id: string, name: string, document: VenueDocument) => apiRequest<string>(`/resources/${id}/layout/templates`, { method: "POST", ...input({ name, document }) }),
  activity: (p: string, a: string, venueId?: string) => apiRequest<VenueLayoutView>(`/projects/${p}/activities/${a}/venue-layout${venueId ? `?venueId=${encodeURIComponent(venueId)}` : ""}`),
  saveActivity: (p: string, a: string, venueId: string, revision: number, document: VenueDocument) => apiRequest<VenueLayoutView>(`/projects/${p}/activities/${a}/venue-layout`, { method: "PUT", ...input({ venueId, revision, document }) }),
};
