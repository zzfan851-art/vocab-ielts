// 四级词汇资料库：读取 public/cet4/ 下的开源词表并渲染只读浏览页
import { isAutoSchedulable } from './study-plan.js';
const PAGE_SIZE = 24;
let manifestPromise = null;
let libraryPromise = null;
let bound = false;
let state = { query: '', filter: 'all', page: 0 };

function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function loadCet4Manifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(new URL('./cet4/manifest.json', document.baseURI).href, { cache: 'no-cache' }).then(res => {
      if (!res.ok) throw new Error('找不到四级资料库清单（HTTP ' + res.status + '）');
      return res.json();
    }).catch(error => { manifestPromise = null; throw error; });
  }
  return manifestPromise;
}

export function loadCet4Library() {
  if (!libraryPromise) {
    libraryPromise = Promise.all([
      loadCet4Manifest(),
      fetch(new URL('./cet4/words.json', document.baseURI).href, { cache: 'no-cache' }).then(res => {
        if (!res.ok) throw new Error('找不到四级词汇数据（HTTP ' + res.status + '）');
        return res.json();
      })
    ]).then(([manifest, rows]) => {
      if (!Array.isArray(rows) || rows.length < 100) throw new Error('四级词汇数据不完整');
      return {
      manifest,
      words: rows.map(row => ({
        word: row[0], phonetic: row[1], translation: row[2], pos: row[3],
        stars: Number(row[4]) || 0, bnc: Number(row[5]) || 0, frq: Number(row[6]) || 0, source: row[7] || ''
      }))
      };
    }).catch(error => { libraryPromise = null; throw error; });
  }
  return libraryPromise;
}

export async function updateCet4HomeMeta() {
  try {
    const manifest = await loadCet4Manifest();
    const count = manifest?.counts?.total || 0;
    const label = document.getElementById('cet4-lib-count');
    if (label) label.textContent = `资料库：${count.toLocaleString('zh-CN')} 个四级词`;
    const quick = document.getElementById('cet4-quick-vocab');
    if (quick) quick.textContent = `${count.toLocaleString('zh-CN')} 词 · 可搜索浏览`;
    const navCount = document.getElementById('cet4-vocab-count');
    if (navCount) navCount.textContent = count.toLocaleString('zh-CN');
  } catch { /* 资料库缺失时静默降级 */ }
}

let lastRows, lastQuery, lastFilter, filterTimer, lastChip;
function filtered(words) {
  if (lastRows && lastQuery === state.query && lastFilter === state.filter) return lastRows;
  lastQuery = state.query;
  lastFilter = state.filter;
  return lastRows = calculateRows(words);
}
function calculateRows(words) {
  const q = state.query.trim().toLowerCase();
  const rows = words.filter(item => {
    if (state.filter === 'high' && !(item.frq > 0 && item.frq <= 800)) return false;
    if (state.filter === 'phonetic' && !item.phonetic) return false;
    if (state.filter === 'five' && item.stars < 5) return false;
    if (state.filter === 'basic' && isAutoSchedulable(item)) return false;
    if (!q) return true;
    return item.word.toLowerCase().includes(q) || item.translation.toLowerCase().includes(q);
  });
  if (q) return rows;
  return rows.sort((a, b) => (state.filter === 'high'
    ? (a.frq || Number.MAX_SAFE_INTEGER) - (b.frq || Number.MAX_SAFE_INTEGER)
    : a.word.localeCompare(b.word, 'en')));
}

function statCard(label, value, note) {
  const card = node('div', 'cet4-lib-stat');
  card.append(node('strong', undefined, value), node('span', undefined, label), node('small', undefined, note));
  return card;
}

function starText(stars) { return stars > 0 ? '★'.repeat(stars) : '—'; }

function renderWord(item) {
  const details = node('details', 'cet4-word');
  const summary = node('summary');
  const main = node('div', 'cet4-word-main');
  main.append(node('strong', 'cet4-word-name', item.word));
  if (item.phonetic) main.append(node('small', 'cet4-word-phonetic', `/${item.phonetic}/`));
  const speak = node('button', 'cet4-word-speak', '🔊');
  speak.type = 'button';
  speak.setAttribute('aria-label', `朗读 ${item.word}`);
  speak.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    window.__vocabSpeak(item.word);
  });
  main.append(speak);
  if (item.pos) main.append(node('span', 'cet4-word-pos', item.pos));
  main.append(node('p', 'cet4-word-translation', item.translation));
  summary.append(main);
  const side = node('div', 'cet4-word-side');
  side.append(node('span', 'cet4-word-stars', starText(item.stars)));
  side.append(node('small', undefined, item.frq ? `词频 ${item.frq}` : '无词频'));
  summary.append(side);
  details.append(summary);

  const detail = node('div', 'cet4-word-detail');
  const rows = [
    ['音标', item.phonetic ? `/${item.phonetic}/` : '暂无（该词仅来自 KyleBing 词表）'],
    ['词性 / 释义', `${item.pos || '—'} · ${item.translation}`],
    ['柯林斯星级', item.stars ? `${item.stars} 星` : '未收录'],
    ['语料词频', item.frq ? `第 ${item.frq} 位` : '未收录'],
    ['BNC 词频', item.bnc ? `第 ${item.bnc} 位` : '未收录'],
    ['数据来源', item.source === 'kc' ? 'KyleBing + Collins' : item.source === 'c' ? 'Collins（四级标注）' : 'KyleBing 四级词表']
  ];
  rows.forEach(([k, v]) => {
    const row = node('div', 'cet4-detail-row');
    row.append(node('span', undefined, k), node('strong', undefined, v));
    detail.append(row);
  });
  if (window.__vocabAddWord) {
    const add = node('button', 'secondary-button', isAutoSchedulable(item) ? '加入今日学习' : '手动加入今日学习');
    add.type = 'button';
    add.addEventListener('click', event => {
      event.preventDefault(); event.stopPropagation();
      window.__vocabAddWord(item.word, 'cet4');
      add.textContent = '已加入今日学习';
    });
    detail.append(add);
  }
  details.append(detail);
  return details;
}

function renderMeta(manifest, words) {
  const box = document.getElementById('cet4-lib-meta');
  if (!box) return;
  box.replaceChildren();
  const title = node('strong', undefined, '数据来源与许可');
  const sources = manifest.sources || [];
  const list = node('ul');
  sources.forEach(src => {
    const li = node('li');
    li.append(document.createTextNode(`${src.name}（${src.license}）— ${src.usage} · `));
    const link = node('a', undefined, '仓库');
    link.href = src.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    li.append(link);
    list.append(li);
  });
  const note = node('p', undefined, manifest.exclusions || '');
  const attribution = node('p', 'cet4-lib-attribution', manifest.attribution || '');
  const auto = words.filter(isAutoSchedulable).length;
  const autoNote = node('p', undefined, `自动排程 ${auto} 词；${words.length - auto} 个基础词不会自动进入每日队列，可在词条详情中手动加入。`);
  box.append(title, list, attribution, autoNote, note);
}

function renderFilters(manifest, words) {
  const box = document.getElementById('cet4-lib-filters');
  if (!box) return;
  const counts = {
    all: words.length,
    high: words.filter(w => w.frq > 0 && w.frq <= 800).length,
    phonetic: words.filter(w => w.phonetic).length,
    five: words.filter(w => w.stars >= 5).length,
    basic: words.filter(w => !isAutoSchedulable(w)).length
  };
  const defs = [['all', '全部'], ['high', '高频 800'], ['phonetic', '带音标'], ['five', '柯林斯 5 星'], ['basic', '基础词']];
  box.replaceChildren();
  defs.forEach(([key, label]) => {
    const btn = node('button', 'filter-chip' + (state.filter === key ? ' active' : ''), `${label} ${counts[key]}`);
    btn.type = 'button';
    btn.onclick = () => { state.filter = key; state.page = 0; renderCet4Vocab(); };
    box.append(btn);
  });
}

function renderStats(manifest, words) {
  const box = document.getElementById('cet4-lib-stats');
  if (!box) return;
  const c = manifest.counts || {};
  box.replaceChildren(
    statCard('收录词汇', Number(c.total || 0).toLocaleString('zh-CN'), `可自动排程 ${words.filter(isAutoSchedulable).length.toLocaleString('zh-CN')} 词`),
    statCard('含音标', Number(c.withPhonetic || 0).toLocaleString('zh-CN'), '来自 Collins 词典数据'),
    statCard('高频词', Number(c.highFrequency || 0).toLocaleString('zh-CN'), '语料词频前 800'),
    statCard('柯林斯星级', Number(c.withStars || 0).toLocaleString('zh-CN'), '1–5 星词汇')
  );
}

export async function renderCet4Vocab() {
  const list = document.getElementById('cet4-lib-list');
  if (!list) return;
  if (!bound) {
    bound = true;
    document.getElementById('cet4-lib-search')?.addEventListener('input', event => {
      state.query = event.target.value.trim();
      state.page = 0;
      clearTimeout(filterTimer);
      filterTimer = setTimeout(renderCet4Vocab, 85);
    });
    document.getElementById('cet4-lib-prev')?.addEventListener('click', () => { state.page = Math.max(0, state.page - 1); renderCet4Vocab(); });
    document.getElementById('cet4-lib-next')?.addEventListener('click', () => { state.page += 1; renderCet4Vocab(); });
  }
  if (!libraryPromise) list.replaceChildren(node('p', 'partner-loading', '正在加载四级词汇资料库…'));
  try {
    const { manifest, words } = await loadCet4Library();
    if (lastChip === undefined) {
      renderStats(manifest, words);
      renderMeta(manifest, words);
      updateCet4HomeMeta();
    }
    if (lastChip !== state.filter) {
      lastChip = state.filter;
      renderFilters(manifest, words);
    }
    const rows = filtered(words);
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    state.page = Math.min(state.page, totalPages - 1);
    const pageRows = rows.slice(state.page * PAGE_SIZE, state.page * PAGE_SIZE + PAGE_SIZE);
    list.replaceChildren();
    if (!pageRows.length) {
      list.append(node('p', 'empty-state', state.query ? `没有匹配「${state.query}」的四级词，换个关键词试试。` : '没有符合筛选条件的词。'));
    } else {
      pageRows.forEach(item => list.append(renderWord(item)));
    }
    const pager = document.getElementById('cet4-lib-pager');
    const pageLabel = document.getElementById('cet4-lib-page');
    if (pager) pager.hidden = totalPages <= 1;
    if (pageLabel) pageLabel.textContent = `第 ${state.page + 1} / ${totalPages} 页 · 共 ${rows.length} 词`;
    const prev = document.getElementById('cet4-lib-prev');
    const next = document.getElementById('cet4-lib-next');
    if (prev) prev.disabled = state.page <= 0;
    if (next) next.disabled = state.page >= totalPages - 1;
  } catch (error) {
    list.replaceChildren(node('p', 'empty-state', '四级资料库加载失败：' + (error.message || '请检查网络后重试')));
    const retry = node('button', 'secondary-button', '重新加载');
    retry.type = 'button';
    retry.addEventListener('click', () => { manifestPromise = null; libraryPromise = null; renderCet4Vocab(); });
    list.append(retry);
  }
}
