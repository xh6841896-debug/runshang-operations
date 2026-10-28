<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import ArtQrCode from "../art/ArtQrCode.vue";
/** 密码验证后的注册/挑战信息只在当前登录表单显示，密钥不发送给二维码外部服务。 */
export interface MfaChallenge { type: "SETUP" | "VERIFY"; setupToken: string | null; secret: string | null; provisioningUri: string | null; expiresInSeconds: number }
defineProps<{ challenge: MfaChallenge }>();
const code = defineModel<string>({ required: true });
</script>

<template>
  <div class="identity-form mfa-fields">
    <template v-if="challenge.type === 'SETUP'">
      <h3>{{ $t("绑定身份验证器") }}</h3><ArtQrCode v-if="challenge.provisioningUri" :value="challenge.provisioningUri" :label="$t('身份验证器绑定二维码')" :size="192" />
      <p>{{ $t("在 Microsoft Authenticator 等验证器中选择手动输入密钥，添加基于时间的动态口令账号。") }}</p>
      <label>{{ $t("验证器密钥") }}<textarea class="identity-secret" :value="challenge.secret" readonly rows="2" :aria-label="$t('验证器密钥')"></textarea></label>
      <small>{{ $t("有效期 5 分钟。绑定成功后会显示一次性恢复码，请勿向他人发送密钥。") }}</small>
    </template>
    <label for="mfaCode">{{ challenge.type === 'SETUP' ? $t("验证器中的 6 位动态口令") : $t("动态口令或一次性恢复码") }}<input name="code" id="mfaCode" v-model="code" autocomplete="one-time-code" maxlength="64" required autofocus /></label>
    <small v-if="challenge.type === 'VERIFY'">{{ $t("已用过的动态口令不能再次使用，请等待下一组口令或输入恢复码。") }}</small>
  </div>
</template>
