<script setup lang="ts">
import { computed } from "vue";
import { ElCascader } from "element-plus";
import { formatRegionPath, regionOptions, regionPathForValue } from "../utils/regions";

// 统一使用字符串业务字段；内部编码仅服务级联选择，保留省/市级选择和历史自由文本。
const props = withDefaults(defineProps<{ modelValue: string; disabled?: boolean; placeholder?: string }>(), {
  disabled: false,
  placeholder: "请选择地区",
});
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const matchedPath = computed(() => regionPathForValue(props.modelValue));
const legacyKey = "legacy-region";
const options = computed(() => props.modelValue && !matchedPath.value
  ? [{ value: legacyKey, label: props.modelValue }, ...regionOptions]
  : regionOptions);
const selection = computed({
  get: () => matchedPath.value ?? (props.modelValue ? [legacyKey] : []),
  set: (path: unknown) => {
    if (!Array.isArray(path) || path.length === 0) emit("update:modelValue", "");
    else if (path[0] !== legacyKey) emit("update:modelValue", formatRegionPath(path));
  },
});
const cascaderProps = { checkStrictly: true, emitPath: true };
</script>

<template>
  <ElCascader
    v-model="selection"
    class="region-picker"
    :options="options"
    :props="cascaderProps"
    :disabled="disabled"
    :placeholder="placeholder"
    separator=" / "
    filterable
    clearable
  />
</template>

<style scoped>
.region-picker { width: 100%; }
</style>
