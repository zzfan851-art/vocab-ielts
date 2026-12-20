// 邮箱字段前置校验：只拦截明显无效的格式，避免把畸形邮箱发到认证接口或给出误导文案。
const LOCAL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/;
const DOMAIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

export function emailFormatProblem(value) {
  const email = String(value ?? '').trim();
  if (!email) return '请输入邮箱地址';
  if (email.length > 254) return '邮箱格式不正确';
  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@')) return '邮箱格式不正确';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..') || !LOCAL_RE.test(local)) return '邮箱格式不正确';
  if (!DOMAIN_RE.test(domain)) return '邮箱格式不正确';
  return '';
}

export function isValidEmail(value) {
  return !emailFormatProblem(value);
}
