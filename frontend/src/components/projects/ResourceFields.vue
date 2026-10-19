<script setup lang="ts">
import { computed } from "vue";
import type { ResourceProfile, ResourceKind } from "../../api/resources";
import RegionPicker from "../RegionPicker.vue";
import VenueSketch from "./VenueSketch.vue";
/** 主档与流程内新增共享字段、必填约束及历史字段保留规则；不自动将联系人变成账号。 */
const props=defineProps<{kind:ResourceKind}>();
const form=defineModel<{name:string;region:string;profile:ResourceProfile;status:string;duplicateReviewed:boolean}>({required:true});
const layouts = ["课桌式", "剧院式", "围桌式"];
const layout = computed({get:()=>form.value.profile.facilities.match(/^布局：([^；]+)；/)?.[1] || "",set:(value:string)=>{form.value.profile.facilities=`布局：${value}；${form.value.profile.facilities.replace(/^布局：[^；]+；/, "")}`;}});
// 布局使用原有说明字段的明确前缀，编辑设施说明时不要求用户重复输入布局。
const facilities = computed({get:()=>form.value.profile.facilities.replace(/^布局：[^；]+；/, ""),set:(value:string)=>{form.value.profile.facilities=layout.value?`布局：${layout.value}；${value}`:value;}});
// 企业只编辑一个行业分类；旧类型作为回退值显示，未修改时不回写或清空隐藏的历史资料。
const enterpriseCategory = computed({ get: () => form.value.profile.industry || form.value.profile.resourceType, set: (value: string) => { form.value.profile.industry = value; } });
</script>
<template>
  <!-- 常用字段直接填写；类型专属必填项不折叠，联系人仍只是资源资料而非系统账号。 -->
  <div class="identity-fields">
    <label>名称<input name="name" v-model="form.name" required maxlength="160" /></label>
    <fieldset v-if="kind === 'LECTURER'">
      <legend>讲师类型 *</legend>
      <div class="resource-type-options"><label v-for="type in ['个人','机构']" :key="type"><input name="profile.resourceType" v-model="form.profile.resourceType" type="radio" :value="type" required />{{ type }}</label></div>
    </fieldset>
    <label v-else-if="kind === 'ENTERPRISE'">行业 / 资源类型<input name="profile.industry" v-model="enterpriseCategory" maxlength="100" /></label>
    <label v-else>资源类型<input name="profile.resourceType" v-model="form.profile.resourceType" :required="kind === 'VENUE'" maxlength="30" :placeholder="kind === 'VENUE' ? '例如：培训教室、会议室' : ''" /></label>
    <!-- 名称与分类成组，联系方式并排，地区独占一行时不挤占联系人与电话的对应关系。 -->
    <label :class="{'full-width':kind !== 'VENUE'}">地区<RegionPicker name="region" v-model="form.region" /></label>
    <label v-if="kind === 'VENUE'">场地地址<input name="profile.address" v-model="form.profile.address" required maxlength="500" /></label>
    <label>联系人<input name="profile.contact" v-model="form.profile.contact" maxlength="100" /></label>
    <label>联系电话<input name="profile.phone" v-model="form.profile.phone" maxlength="40" /></label>
  </div>
  <!-- 补充资料只展开一次；折叠仅改变显示，不重置模型或清空旧类型的隐藏字段。 -->
  <details class="resource-extra">
    <summary>更多资料（选填）</summary>
    <label v-if="kind !== 'VENUE'">地址<input name="profile.address" v-model="form.profile.address" maxlength="500" /></label>
    <label v-if="kind === 'ENTERPRISE'">经营及外贸状态<textarea name="profile.businessStatus" v-model="form.profile.businessStatus" maxlength="1000" /></label>
    <label v-if="['LECTURER','PARTNER'].includes(kind)">擅长领域 / 服务能力<textarea name="profile.expertise" v-model="form.profile.expertise" maxlength="1000" /></label>
    <template v-if="kind === 'VENUE'">
      <label>容量<input name="profile.capacity" v-model.number="form.profile.capacity" type="number" min="0" max="100000" /></label>
      <fieldset class="full-width">
        <legend>场地布局</legend>
        <div class="layout-options"><button v-for="option in layouts" :key="option" type="button" :class="{selected:layout===option}" :aria-pressed="layout===option" @click="layout=option"><VenueSketch :layout="option" /><strong>{{ option }}</strong></button></div>
      </fieldset>
      <label>设施及适用活动<textarea name="profile.facilities" v-model="facilities" :maxlength="1000 - (layout ? layout.length + 4 : 0)" /></label>
      <label>交通、停车、餐饮保障<textarea name="profile.logistics" v-model="form.profile.logistics" maxlength="1000" /></label>
    </template>
    <label>内部备注<textarea name="profile.notes" v-model="form.profile.notes" maxlength="2000" /></label>
    <label>状态<select name="status" v-model="form.status"><option value="ACTIVE">启用</option><option value="DISABLED">停用</option></select></label>
  </details>
  <label v-if="kind === 'ENTERPRISE'" class="project-check"><input name="duplicateReviewed" v-model="form.duplicateReviewed" type="checkbox" />已核对相似名称和地区，确认保留此企业</label>
</template>
<style scoped>
/* 高频资料和联系方式始终可见，其余字段共用一个补充区，场地必填地址保持可见。 */
.resource-extra{padding:10px 0;border-top:1px solid var(--rs-border)}.resource-extra label{margin-top:12px}.resource-type-options{display:flex;gap:16px}.resource-type-options label{display:flex;align-items:center;gap:6px}.resource-type-options input{width:16px;min-height:16px}.layout-options{display:flex;gap:8px;flex-wrap:wrap}.layout-options button{flex:1;min-width:100px;padding:8px;border:1px solid var(--rs-border);border-radius:8px;background:white}.layout-options button.selected{border-color:var(--rs-primary);background:var(--rs-primary-soft)}
</style>
