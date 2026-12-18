// 大学英语六级大区骨架：当前只展示规划模块，不承载任何学习数据与功能。
export const CET6_PLAN = [
  { key: 'vocab', icon: '▤', title: '六级词汇', desc: '核心词表、三模式背词与间隔复习', phase: '第一阶段' },
  { key: 'listening', icon: '◉', title: '听力专项', desc: '长对话、听力篇章与讲座', phase: '第二阶段' },
  { key: 'reading', icon: '▤', title: '阅读专项', desc: '选词填空、长篇匹配与仔细阅读', phase: '第二阶段' },
  { key: 'writing', icon: '✎', title: '写作与翻译', desc: '写作批改、汉译英与表达积累', phase: '第二阶段' },
  { key: 'mock', icon: '◫', title: '全真模考', desc: '125 分钟流程与 710 分制参考估分', phase: '第三阶段' },
  { key: 'review', icon: '◎', title: '冲刺复盘', desc: '错题本、薄弱项与考前计划', phase: '第三阶段' },
  { key: 'stats', icon: '▥', title: '六级统计', desc: '词汇、专项与模考进度', phase: '第三阶段' },
  { key: 'partners', icon: '☺', title: '学习伙伴', desc: '六级考友与学习名片', phase: '后续规划' }
];
const ROADMAP = [
  ['01', '骨架搭建', '分区入口、导航结构与规划页面', '已完成'],
  ['02', '内容与专项', '词汇、听力、阅读、写作翻译', '待开始'],
  ['03', '模考与复盘', '全真模考、错题本、冲刺计划', '待开始']
];

function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function renderCet6(root = document.getElementById('cet6-body')) {
  if (!root) return;
  root.replaceChildren();
  const heading = node('div', 'section-heading');
  const headingInner = node('div');
  headingInner.append(node('div', 'eyebrow', 'PLANNED MODULES'), node('h2', undefined, '规划模块'));
  heading.append(headingInner);
  root.append(heading);
  const grid = node('div', 'cet6-plan-grid');
  CET6_PLAN.forEach(item => {
    const card = node('article', 'cet6-plan-card');
    const top = node('div', 'cet6-plan-top');
    top.append(node('span', 'cet6-plan-icon', item.icon), node('span', 'cet6-plan-phase', item.phase));
    card.append(top, node('h3', undefined, item.title), node('p', undefined, item.desc));
    const status = node('em', 'cet6-plan-status', '功能规划中');
    card.append(status);
    grid.append(card);
  });
  root.append(grid);
  const roadmapHeading = node('div', 'section-heading cet6-section-heading');
  const roadmapInner = node('div');
  roadmapInner.append(node('div', 'eyebrow', 'ROADMAP'), node('h2', undefined, '建设路线'));
  roadmapHeading.append(roadmapInner);
  root.append(roadmapHeading);
  const roadmap = node('div', 'cet6-roadmap');
  ROADMAP.forEach(([no, title, desc, status]) => {
    const row = node('article', 'cet6-roadmap-row');
    row.append(node('span', 'cet6-roadmap-no', no));
    const copy = node('div');
    copy.append(node('strong', undefined, title), node('small', undefined, desc));
    row.append(copy, node('em', 'cet6-roadmap-status' + (status === '已完成' ? ' done' : ''), status));
    roadmap.append(row);
  });
  root.append(roadmap);
}
