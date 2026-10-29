import { apiRequest } from './http';
// 所有人由后端会话决定，客户端不保存事件到 localStorage，不发送员工标识。
export type CalendarColor='primary'|'success'|'warning'|'danger';
export interface PersonalCalendarEvent {id:string;title:string;startDate:string;endDate:string;color:CalendarColor;revision:number}
export type CalendarEventInput=Omit<PersonalCalendarEvent,'id'>;
const root='/workspace/calendar-events';
export const calendarApi={
 list:(from:string,to:string)=>apiRequest<{items:PersonalCalendarEvent[];hasMore:boolean}>(`${root}?${new URLSearchParams({from,to})}`),
 save:(id:string|undefined,input:CalendarEventInput)=>apiRequest<PersonalCalendarEvent>(root+(id?'/'+id:''),{method:id?'PUT':'POST',body:JSON.stringify(input)}),
 remove:(id:string,revision:number)=>apiRequest<void>(`${root}/${id}?revision=${revision}`,{method:'DELETE'}),
};
