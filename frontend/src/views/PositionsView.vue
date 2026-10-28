<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { identityApi, type IdentityOverview, type Position } from '../api/identity';
import ArtBusinessTable from '../components/art/ArtBusinessTable.vue';
import ArtContextMenu from '../components/art/ArtContextMenu.vue';
import ArtSearchForm from '../components/art/ArtSearchForm.vue';
import TableDisplayMenu from '../components/workspace/TableDisplayMenu.vue';
import IdentityEditor from '../components/identity/IdentityEditor.vue';
import PaginationControl from '../components/PaginationControl.vue';
import PageState from '../components/PageState.vue';
import { useTablePreferences } from '../composables/useTablePreferences';
import { useDefaultPageSize } from '../composables/useUserPreferences';

/** 岗位管理维护真实组织数据，成员数量来自员工岗位关联；权限仍由角色管理负责。 */
const data=ref<IdentityOverview>({departments:[],employees:[],roles:[],permissions:[],positions:[]});
const busy=ref(false),error=ref(''),search=ref(''),status=ref(''),page=ref(0),size=useDefaultPageSize();
const editing=ref(false),record=ref<Position>(),contextRow=ref<Position>(),menu=ref<InstanceType<typeof ArtContextMenu>>();
const preferences=useTablePreferences('positions',[{id:'name',label:'岗位名称',required:true},{id:'code',label:'岗位编码'},{id:'description',label:'职责说明'},{id:'employeeCount',label:'关联员工'},{id:'sortOrder',label:'排序'},{id:'status',label:'状态'}]);
const filtered=computed(()=>(data.value.positions||[]).filter(row=>(!status.value||row.status===status.value)&&(row.name+' '+row.code).toLowerCase().includes(search.value.trim().toLowerCase())));
const rows=computed(()=>filtered.value.slice(page.value*size.value,(page.value+1)*size.value));
async function load(){busy.value=true;error.value='';try{data.value=await identityApi.overview();page.value=Math.min(page.value,Math.max(0,Math.ceil(filtered.value.length/size.value)-1));}catch(cause){error.value=cause instanceof Error?cause.message:'岗位读取失败，请重试。';}finally{busy.value=false;}}
function edit(row?:Position){record.value=row;editing.value=true;}
function context(row:Position,event:MouseEvent){contextRow.value=row;menu.value?.show(event);}
async function saved(){editing.value=false;await load();}
onMounted(load);
</script>
<template>
 <div class="page-wrap">
  <header class="page-heading"><h1>{{$t('岗位管理')}}</h1><button class="primary-action" :disabled="busy" @click="edit()">＋ {{$t('新增岗位')}}</button></header>
  <ArtSearchForm @search="page=0" @reset="search='';status='';page=0"><label>{{$t('关键词')}}<span class="art-input-group"><input v-model="search" :placeholder="$t('岗位名称或编码')" @input="page=0" /></span></label><label>{{$t('状态')}}<ArtSelect v-model="status" @change="page=0"><option value="">{{$t('全部状态')}}</option><option value="ACTIVE">{{$t('启用')}}</option><option value="DISABLED">{{$t('停用')}}</option></ArtSelect></label><button type="button" class="secondary-action" :disabled="busy" @click="load">{{$t('刷新')}}</button></ArtSearchForm>
  <PageState v-if="busy" kind="loading" :title="$t('正在读取岗位')" />
  <PageState v-else-if="error" kind="error" :title="$t('加载失败')" :description="$t(error)"><button class="secondary-action" @click="load">{{$t('重试')}}</button></PageState>
  <section v-else class="content-panel"><header class="business-table-tools"><span>{{$t('岗位用于标记工作职责，访问权限由角色决定。')}}</span><TableDisplayMenu :preferences="preferences" /></header>
   <ArtBusinessTable :rows="rows" :columns="preferences.visible.value.map(column=>({...column,minWidth:column.id==='description'?260:140}))" :label="$t('岗位列表')" :density="preferences.value.density" :stripe="preferences.value.stripe" :border="preferences.value.border" @context="context"><template #default="{row,column}"><span v-if="column.id==='status'" class="identity-status" :class="{disabled:row.status==='DISABLED'}">{{$t(row.status==='ACTIVE'?'启用':'停用')}}</span><span v-else>{{row[column.id as keyof Position]??'—'}}</span></template><template #actions="{row}"><button class="identity-link" @click="edit(row)">{{$t('编辑')}}</button></template></ArtBusinessTable>
   <PaginationControl :page="page" :page-size="size" :total="filtered.length" @change="(next,count)=>{page=next;size=count}" />
  </section>
  <IdentityEditor v-if="editing" kind="positions" :record="record" :data="data" @close="editing=false" @saved="saved" />
  <ArtContextMenu ref="menu" :items="[{key:'edit',label:'编辑岗位',icon:'edit'}]" @select="contextRow&&edit(contextRow)" />
 </div>
</template>
