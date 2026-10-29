import type { translateUi } from './index';
// 全站模板共用有类型的文案函数；语言切换只触发渲染，不通过重挂载清空业务草稿。
declare module 'vue' { interface ComponentCustomProperties { $t:typeof translateUi } interface GlobalComponents { ArtSelect:typeof import('../components/art/ArtSelect.vue')['default']; ArtDatePicker:typeof import('../components/art/ArtDatePicker.vue')['default']; ArtNativeTable:typeof import('../components/art/ArtNativeTable.vue')['default'] } }
export {};
