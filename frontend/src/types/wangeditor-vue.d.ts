/** 上游固定版本导出了运行入口却遗漏 types 条件，直接引用随包发布的真实声明，不降级为 any。 */
declare module '@wangeditor/editor-for-vue' {
 export const Editor: typeof import('../../node_modules/@wangeditor/editor-for-vue/dist/src/components/Editor.vue').default;
 export const Toolbar: typeof import('../../node_modules/@wangeditor/editor-for-vue/dist/src/components/Toolbar.vue').default;
}
