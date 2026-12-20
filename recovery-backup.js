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

export function writeMergeBackup(store, storageKey, {kind = 'guest', before = '', targetId = 'guest', targetLabel = '本机游客', at = Date.now(), after, claim} = {}) {
  const rec = {
    version: 1,
    kind: ['guest', 'guest-full', 'legacy'].includes(kind) ? kind : 'guest',
    targetId: String(targetId),
    targetLabel: String(targetLabel),
    at: Number(at) || Date.now(),
    before: typeof before === 'string' ? before : ''
  };
  if (typeof after === 'string') rec.after = after;
  if (claim) rec.claim = claim;
  store.setItem(backupStorageKey(storageKey), JSON.stringify(rec));
  return rec;
}

// Keep the previous undo point if the new import exceeds storage quota.
export function commitWithBackup(store, key, options, commit) {
  const backupKey = backupStorageKey(key);
  const prior = store.getItem(backupKey);
  writeMergeBackup(store, key, options);
  try {
    commit();
  } catch (error) {
    if (prior === null) store.removeItem(backupKey);
    else store.setItem(backupKey, prior);
    throw error;
  }
}

// Only undo the exact local revision produced by this import. Never overwrite later study.
export function undoLocalMerge(store, key, expected, target, claimKey) {
  const rec = readMergeBackup(store, key);
  if (!rec || rec.targetId !== target || JSON.stringify(rec) !== JSON.stringify(expected)) {
    throw Error('账号或备份已变更，请刷新后再试');
  }
  if (!rec.after || store.getItem(key) !== rec.after) {
    throw Error('记录已变更或缺少合并快照，已保留现有进度，请先导出备份');
  }
  if (target !== 'guest') {
    store.setItem(key + ':cloud', 'paused');
    if (store.getItem(key + ':cloud') !== 'paused') throw Error('无法暂停同步，未恢复');
  }
  if (rec.before) store.setItem(key, rec.before);
  else store.removeItem(key);
  // Only the original, still-local import may release its own claim.
  const release = rec.kind === 'legacy' && rec.claim && store.getItem(claimKey) === rec.claim;
  if (release) store.removeItem(claimKey);
  clearMergeBackup(store, key);
  return !!release;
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
