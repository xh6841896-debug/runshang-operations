import { computed, reactive, watch } from "vue";
import { useAuthStore } from "../stores/auth";
import { artDefaults, parseArtPreferences, type ArtPreferences } from "./artPreferences";
import { uiLanguage } from '../locales';

// 退出后只沿用显示语言，账号的其他展示设置仍隔离，不把身份或业务数据放进公共键。
const accounts=new Map<string,ArtPreferences>(), anonymous=reactive({...artDefaults(),locale:uiLanguage.value});
/** 仅保存展示偏好，按员工隔离；存储被禁用时仍可在当前页面使用，不存业务记录及凭据。 */
export function useArtPreferences() {
  const auth=useAuthStore();
  return computed(()=>{
    const id=auth.user?.id;
    if(!id)return anonymous;
    if(!accounts.has(id)){
      let value=artDefaults();
      try{value=parseArtPreferences(JSON.parse(localStorage.getItem("runshang.art-preferences.v1:"+id)||"null"));}catch{/* 损坏偏好不影响认证和业务访问。 */}
      const state=reactive(value);
      watch(state,current=>{anonymous.locale=current.locale;try{localStorage.setItem("runshang.art-preferences.v1:"+id,JSON.stringify(parseArtPreferences(current)));}catch{/* 拒绝存储时保留会话内设置。 */}},{deep:true,flush:"sync"});
      anonymous.locale=state.locale;
      accounts.set(id,state);
    }
    return accounts.get(id)!;
  });
}
