import { useArtPreferences } from './useArtPreferences';
import { translateUi } from '../locales';
// Art 外壳与正式业务页面共用完整字典，切换语言不修改用户录入内容。
export function useArtLabels(){const preferences=useArtPreferences();return (label:string)=>translateUi(label,[],preferences.value.locale);}
