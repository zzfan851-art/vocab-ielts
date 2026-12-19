# 六级（CET-6）词汇数据接入说明

> 1.3.0 六级词汇资料库。只接入许可证明确的开源数据，不包含历年六级真题、官方大纲或官方音频。

## 数据来源

| 数据 | 来源 | 许可 | 用途 |
|---|---|---|---|
| CET-6 词表 + 中文释义 | [KyleBing/english-vocabulary](https://github.com/KyleBing/english-vocabulary) | BSD-3-Clause | 六级主词表 |
| 音标 / 柯林斯星级 / BNC 与语料词频 | [cd155/collins-vocabulary](https://github.com/cd155/collins-vocabulary) | MIT | 补充音标、星级、词频以及标注为 `cet6` 的词 |

合并、去重、字段对齐后：

- **5,809** 个六级词
- **5,321** 个含音标
- **5,809** 个含中文释义
- **5,333** 个有柯林斯星级
- **245** 个语料高频词（词频排名前 800）

文件：

```text
public/cet6/
  manifest.json
  words.json
  licenses/kylebing-english-vocabulary-LICENSE.txt
  licenses/collins-vocabulary-LICENSE.txt
```

## 复现构建

```bash
curl -L -o /tmp/kyle-cet6.json \
  'https://raw.githubusercontent.com/KyleBing/english-vocabulary/master/json/4-CET6-顺序.json'
curl -L -o /tmp/collins.csv \
  'https://cdn.jsdelivr.net/gh/cd155/collins-vocabulary@master/lists/collins.csv'
python3 scripts/build-cet6-library.py \
  --kyle /tmp/kyle-cet6.json \
  --collins /tmp/collins.csv \
  --out public/cet6
```

脚本只做去重、字段合并与词频排序，不改写原始释义；应用内底部署名和数据清单保持可追溯。

## 学习与计划

- 六级词汇使用 `data.cet6` 独立保存进度，避免与雅思、四级混淆。
- 资料库 5,809 词中 **5,805 词可自动排程**；4 个基础词（what/can/way/ox 等）不自动进入每日队列，可在词库「基础词」筛选中打开词条后手动加入今日学习。
- 计划中的 `minutes` 经 `study-plan.js` 换算为今日词量；`weak` 调整三模式顺序；`date` 显示考试倒计时。
- 原有六级「四级熟词抽查」继续读取四级进度，不回写四级数据。

## 版权边界

历年六级真题、官方大纲、官方听力音频和标注“整理自某本书”的底层内容不纳入本资料库。后续需要真题或听力时，只使用明确授权或可再分发的来源，并逐条标注。
