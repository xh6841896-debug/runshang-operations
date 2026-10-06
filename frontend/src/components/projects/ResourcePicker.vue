<script setup lang="ts">
import { ref } from "vue";
import { ApiError } from "../../api/http";
import { resourceApi, resourceLabels, type ResourceKind, type Resource } from "../../api/resources";
/** 仅主动搜索启用资源，避免加载整库联系人；选中的标识仍由服务端复核。 */
const props = defineProps<{ kind: ResourceKind; label: string }>();
const selected = defineModel<string | null>({ required: true });
const query = ref(""), rows = ref<Resource[]>([]), busy = ref(false), error = ref(""), page = ref(0), total = ref(0);
async function search(reset = true) { if (reset) page.value = 0; busy.value = true; error.value = ""; try { const result = await resourceApi.list(props.kind, query.value, page.value); rows.value = result.items.filter(item => item.status === "ACTIVE"); total.value = result.total; } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "资源搜索失败。"; } finally { busy.value = false; } }
</script>
<template><fieldset class="project-preset-row"><legend>{{ label }}</legend><div class="identity-actions"><label>搜索{{ resourceLabels[kind] }}<input v-model="query" maxlength="160" /></label><button type="button" class="secondary-action" :disabled="busy" @click="search()">搜索</button><button type="button" class="identity-link" @click="selected = null">清除选择</button></div><p v-if="error" role="alert" class="identity-error">{{ error }}</p><label>搜索结果<select v-model="selected"><option :value="null">未选择</option><option v-if="selected && !rows.some(row => row.id === selected)" :value="selected">当前已关联资源</option><option v-for="row in rows" :key="row.id" :value="row.id">{{ row.name }} · {{ row.region }}</option></select></label><div class="identity-actions"><button type="button" class="identity-link" :disabled="busy || page === 0" @click="page--; search(false)">上一页</button><span>第 {{ page + 1 }} 页</span><button type="button" class="identity-link" :disabled="busy || (page + 1) * 25 >= total" @click="page++; search(false)">下一页</button></div></fieldset></template>
