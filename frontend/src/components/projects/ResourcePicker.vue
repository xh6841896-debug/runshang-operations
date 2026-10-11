<script setup lang="ts">
import PaginationControl from "../PaginationControl.vue";
import { ref } from "vue";
import { ApiError } from "../../api/http";
import { resourceApi, resourceLabels, type ResourceKind, type ResourceOption } from "../../api/resources";
/** 项目内通过项目授权目录主动搜索资源，只取得名称地区；非项目管理沿用主档权限，标识均由后端复核。 */
const props = defineProps<{ kind: ResourceKind; label: string; projectId?: string; name?: string }>();
const selected = defineModel<string | null>({ required: true });
const query = ref(""), rows = ref<ResourceOption[]>([]), busy = ref(false), error = ref(""), page = ref(0), pageSize = ref(10), total = ref(0);
async function search(reset = true) { if (reset) page.value = 0; busy.value = true; error.value = ""; try { const result = await (props.projectId ? resourceApi.projectOptions(props.projectId, props.kind, query.value, page.value, pageSize.value) : resourceApi.list(props.kind, query.value, page.value, pageSize.value)); rows.value = result.items.filter(item => item.status === "ACTIVE"); total.value = result.total; } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "资源搜索失败。"; } finally { busy.value = false; } }
function paginate(next: number, size: number) { page.value = next; pageSize.value = size; void search(false); }
</script>
<template><fieldset class="project-preset-row"><legend>{{ label }}</legend><div class="identity-actions"><label>搜索{{ resourceLabels[kind] }}<input v-model="query" maxlength="160" /></label><button type="button" class="secondary-action" :disabled="busy" @click="search()">搜索</button><button type="button" class="identity-link" @click="selected = null">清除选择</button></div><p v-if="error" role="alert" class="identity-error">{{ error }}</p><label>搜索结果<select :name="name" v-model="selected"><option :value="null">未选择</option><option v-if="selected && !rows.some(row => row.id === selected)" :value="selected">当前已关联资源</option><option v-for="row in rows" :key="row.id" :value="row.id">{{ row.name }} · {{ row.region }}</option></select></label><PaginationControl :page="page" :page-size="pageSize" :total="total" :busy="busy" @change="paginate" /></fieldset></template>
