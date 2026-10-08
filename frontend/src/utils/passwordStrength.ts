/** 强度只用于本地提示，不上传或记录密码，也不增加最低长度之外的字符组合限制。 */
export function passwordStrength(password: string): "weak" | "medium" | "strong" {
  const categories = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^\p{L}\p{N}\s]/u].filter(rule => rule.test(password)).length;
  if (password.length < 8) return "weak";
  return categories === 4 ? "strong" : categories === 3 ? "medium" : "weak";
}
