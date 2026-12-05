<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import ArtInputSelect from "../art/ArtInputSelect.vue";
import { computed } from "vue";
import { partnerTypes, type ResourceProfile, type ResourceKind } from "../../api/resources";
import RegionPicker from "../RegionPicker.vue";
/** 主档与流程内新增共享字段、必填约束及历史字段保留规则；不自动将联系人变成账号。 */
const props=defineProps<{kind:ResourceKind}>();
const form=defineModel<{name:string;region:string;profile:ResourceProfile;status:string;duplicateReviewed:boolean}>({required:true});
// 企业只编辑一个行业分类；旧类型作为回退值显示，未修改时不回写或清空隐藏的历史资料。
const enterpriseCategory = computed({ get: () => form.value.profile.industry || form.value.profile.resourceType, set: (value: string) => { form.value.profile.industry = value; } });
</script>
<template>
  <!-- 常用字段直接填写；类型专属必填项不折叠，联系人仍只是资源资料而非系统账号。 -->
  <div class="identity-fields">
    <label>{{ $t(kind === "LECTURER" ? "姓名" : "名称") }}<input name="name" v-model="form.name" required maxlength="160" /></label>
    <fieldset v-if="kind === 'LECTURER'">
      <legend>{{ $t("讲师类型 *") }}</legend>
      <div class="resource-type-options"><label v-for="type in ['个人','机构']" :key="type"><input name="profile.resourceType" v-model="form.profile.resourceType" type="radio" :value="type" required />{{ $t(type) }}</label></div>
    </fieldset>
    <label v-else-if="kind === 'ENTERPRISE'">{{ $t("行业 / 资源类型") }}<ArtInputSelect preference-key="industry" name="profile.industry" v-model="enterpriseCategory" :options="['制造业','商贸流通','物流运输','信息技术','专业服务']" maxlength="100" /></label>
    <label v-else>{{ $t("资源类型") }}<ArtInputSelect preference-key="resourceType" name="profile.resourceType" v-model="form.profile.resourceType" :options="kind==='VENUE'?['培训教室','会议室','报告厅','活动场地']:partnerTypes" :required="kind === 'VENUE'" maxlength="30" /></label>
    <!-- 名称与分类成组，联系方式并排，地区独占一行时不挤占联系人与电话的对应关系。 -->
    <label :class="{'full-width':kind !== 'VENUE'}">{{ $t("地区") }}<RegionPicker name="region" v-model="form.region" /></label>
    <label v-if="kind === 'VENUE'">{{ $t("场地地址") }}<input name="profile.address" v-model="form.profile.address" required maxlength="500" /></label>
    <!-- 机构名称沿用资源资料字段，切换类型时保留已有历史值。 -->
    <label v-if="kind==='LECTURER'&&form.profile.resourceType==='机构'">{{ $t("机构名称") }}<input name="profile.organization" v-model="form.profile.organization" maxlength="160" /></label>
    <label v-if="kind==='LECTURER'&&form.profile.resourceType==='个人'">讲师本人电话<input name="profile.lecturerPhone" v-model="form.profile.lecturerPhone" maxlength="40" /></label>
    <label v-if="kind==='LECTURER'">{{ $t("职务") }}<input name="profile.position" v-model="form.profile.position" maxlength="100" /></label>
    <label>{{ kind==='LECTURER'?$t("助理 / 机构联系人"):$t("联系人") }}<input name="profile.contact" v-model="form.profile.contact" maxlength="100" /></label>
    <label>{{ kind==='LECTURER'?$t("联系人电话"):$t("联系电话") }}<input name="profile.phone" v-model="form.profile.phone" maxlength="40" /></label>
  </div>
  <!-- 只保留资源选用需要的资料，旧备注与历史布局留在数据中，不再要求重复录入。 -->
  <div class="identity-fields">
    <label v-if="['LECTURER','PARTNER'].includes(kind)" class="full-width">{{ $t("擅长领域 / 服务能力") }}<textarea name="profile.expertise" v-model="form.profile.expertise" maxlength="1000" /></label>
    <template v-if="kind === 'VENUE'"><label>{{ $t("容纳人数") }}<input name="profile.capacity" v-model.number="form.profile.capacity" type="number" min="0" max="100000" /></label><label class="full-width">{{ $t("设施及适用活动") }}<textarea name="profile.facilities" v-model="form.profile.facilities" maxlength="1000" /></label></template>
    <label>{{ $t("使用状态") }}<ArtSelect name="status" v-model="form.status"><option value="ACTIVE">{{ $t("启用") }}</option><option value="DISABLED">{{ $t("停用") }}</option></ArtSelect></label>
  </div>
  <label v-if="kind === 'ENTERPRISE'" class="project-check"><input name="duplicateReviewed" v-model="form.duplicateReviewed" type="checkbox" />{{ $t("已核对相似名称和地区，确认保留此企业") }}</label>
</template>
<style scoped>
/* 保留分类、联络及场地选用字段，删除冗余折叠录入；布局由专用场地编辑器维护。 */
.resource-type-options{display:flex;gap:16px}.resource-type-options label{display:flex;align-items:center;gap:6px}.resource-type-options input{width:16px;min-height:16px}
</style>
