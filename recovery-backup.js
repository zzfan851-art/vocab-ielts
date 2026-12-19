// 合并前本机备份：用于撤销误选账号或误合并；只保存在当前账号的浏览器存储。
export const BACKUP_SUFFIX = ':pre-merge-backup';

export function backupStorageKey(storageKey) {
  return String(storageKey || '') + BACKUP_SUFFIX;
}

export function readMergeBackup(store, storageKey) {
  try {
    const raw = store.getItem(backupStorageKey(storageKey));
    if (!raw) return null;
    const rec = JSON.parse(raw);
    if (!rec || rec.version !== 1 || typeof rec.before !== 'string' || typeof rec.targetId !== 'string') return null;
    return rec;
  } catch {
    return null;
  }
}

export function writeMergeBackup(store, storageKey, {kind = 'guest', before = '', targetId = 'guest', targetLabel = '本机游客', at = Date.now()} = {}) {
  const rec = {
    version: 1,
    kind: ['guest', 'guest-full', 'legacy'].includes(kind) ? kind : 'guest',
    targetId: String(targetId),
    targetLabel: String(targetLabel),
    at: Number(at) || Date.now(),
    before: typeof before === 'string' ? before : ''
  };
  store.setItem(backupStorageKey(storageKey), JSON.stringify(rec));
  return rec;
}

export function clearMergeBackup(store, storageKey) {
  try { store.removeItem(backupStorageKey(storageKey)); } catch {}
}

export function describeMergeBackup(rec) {
  if (!rec) return '';
  const names = {guest: '游客学习记录导入', 'guest-full': '完整游客记录导入', legacy: '旧版记录恢复'};
  const when = rec.at ? new Date(rec.at).toLocaleString('zh-CN') : '';
  return `${names[rec.kind] || '合并'} · ${rec.targetLabel || rec.targetId}${when ? ` · ${when}` : ''}`;
}
