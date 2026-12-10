// 账户资料：昵称 + 头像（预设渐变 / 上传照片压缩后保存）
export const DEFAULT_PROFILE = Object.freeze({ name: '', avatarType: 'initial', avatarIndex: 0, photo: '', updatedAt: '' });
export const AVATAR_PRESETS = Object.freeze([
  { bg: 'linear-gradient(135deg,#3b82f6,#6366f1)' },
  { bg: 'linear-gradient(135deg,#f59e0b,#ef4444)' },
  { bg: 'linear-gradient(135deg,#10b981,#0ea5e9)' },
  { bg: 'linear-gradient(135deg,#8b5cf6,#ec4899)' },
  { bg: 'linear-gradient(135deg,#06b6d4,#22c55e)' },
  { bg: 'linear-gradient(135deg,#f97316,#facc15)' },
  { bg: 'linear-gradient(135deg,#64748b,#334155)' },
  { bg: 'linear-gradient(135deg,#e11d48,#fb7185)' }
]);
export function normalizeProfile(raw) {
  const base = { ...DEFAULT_PROFILE };
  if (!raw || typeof raw !== 'object') return base;
  const profile = {
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 20) : '',
    avatarType: raw.avatarType === 'photo' && typeof raw.photo === 'string' && raw.photo.startsWith('data:image/') ? 'photo' : 'initial',
    avatarIndex: Number.isInteger(raw.avatarIndex) ? Math.min(Math.max(raw.avatarIndex, 0), AVATAR_PRESETS.length - 1) : 0,
    photo: typeof raw.photo === 'string' && raw.photo.startsWith('data:image/') ? raw.photo : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : ''
  };
  return profile;
}
export function displayName(profile, email) {
  const name = (profile?.name || '').trim();
  if (name) return name.slice(0, 20);
  const local = String(email || '').split('@')[0].trim();
  return local ? local.slice(0, 20) : '学员';
}
export function initialsOf(name) {
  const text = String(name || '').trim();
  if (!text) return 'V';
  const first = text[0];
  if (/[\u4e00-\u9fa5]/.test(first)) return first;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return text.slice(0, 2).toUpperCase();
}
export function presetStyle(index) {
  const preset = AVATAR_PRESETS[Math.min(Math.max(Number(index) || 0, 0), AVATAR_PRESETS.length - 1)];
  return preset.bg;
}
export function paintAvatar(node, profile, fallbackName = '') {
  if (!node) return;
  const p = normalizeProfile(profile);
  node.replaceChildren();
  node.classList.add('profile-avatar');
  if (p.avatarType === 'photo' && p.photo) {
    const img = document.createElement('img');
    img.src = p.photo;
    img.alt = '';
    node.style.background = '#eef1f6';
    node.append(img);
    return;
  }
  node.style.background = presetStyle(p.avatarIndex);
  node.textContent = initialsOf(p.name || fallbackName);
}
export function fileToAvatar(file, size = 192) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) { reject(new Error('请选择图片文件')); return; }
    if (file.size > 10 * 1024 * 1024) { reject(new Error('图片太大，请选择小于 10MB 的图片')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        const data = canvas.toDataURL('image/jpeg', 0.86);
        URL.revokeObjectURL(url);
        resolve(data);
      } catch (error) { URL.revokeObjectURL(url); reject(error); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片读取失败')); };
    img.src = url;
  });
}
