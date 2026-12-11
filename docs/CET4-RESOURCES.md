# 四级（CET-4）开源资料库调研与接入说明

> 本次为 0.29.0 分区骨架的数据收集阶段，**未上传、未发布**，所有产物只保存在本地仓库。
> 原则：只接入许可证明确的开源数据；历年真题、官方大纲、听力音频等版权内容不纳入。

## 一、已接入资料库

| 数据 | 来源 | 许可 | 用途 |
|---|---|---|---|
| CET-4 词表 + 中文释义 | [KyleBing/english-vocabulary](https://github.com/KyleBing/english-vocabulary) | BSD-3-Clause | 4,544 个去重 CET4 词，作为主词表 |
| 音标 / 柯林斯星级 / BNC 与当代语料词频 | [cd155/collins-vocabulary](https://github.com/cd155/collins-vocabulary) | MIT | 为词表补充音标、星级、词频；并补充 Collins 标为 `cet4` 的 384 个词 |

合并、去重、字段对齐后：

- **4,926** 个四级词汇
- **4,600** 个含音标
- **4,926** 个含中文释义
- **4,605** 个有柯林斯星级
- **579** 个高频词（语料词频前 800）
- 生成文件约 **332KB**（`public/cet4/words.json`），清单 1.5KB

输出目录：

```
public/cet4/
  manifest.json                 # 统计、来源、许可、字段说明
  words.json                    # [word, phonetic, translation, pos, stars, bnc, frq, source]
  licenses/
    kylebing-english-vocabulary-LICENSE.txt
    collins-vocabulary-LICENSE.txt
```

应用内展示位置：**四级首页 → 四级词汇**（只读资料库：搜索、筛选、查看音标/释义/星级/词频/来源）。
学习、复习、测验等学习功能仍在建设中。

## 二、调研过但未接入的来源

| 来源 | 许可 | 结论 |
|---|---|---|
| [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT) | MIT | 词条最全（含 cet4 标签、词频、词形变化），但完整 CSV 约 66MB，本次网络下载被截断；可作为下一阶段替换/补充词库的首选 |
| [Hu07761/CET4-core-words](https://github.com/Hu07761/CET4-core-words) | MIT | 仓库数据不完整（仅一个分片），暂不采用 |
| [ye767/cet4-high-frequency-words-ye767](https://github.com/ye767/cet4-high-frequency-words-ye767) | MIT | README 显示还在生成中，暂无完整数据 |
| [qqqqqqqiu0804/cet4-words-quiz](https://github.com/qqqqqqqiu0804/cet4-words-quiz) | MIT | 静态测验站点，词表内嵌在页面中；可作后续测验功能参考 |
| [ZhaoyuanLiu23/CET-Prompt-Hub](https://github.com/ZhaoyuanLiu23/CET-Prompt-Hub) | MIT | 四级写作/翻译 Prompt 集合，可作后续 AI 批改的提示词参考 |
| [Heygsc/word-wind](https://github.com/heygsc/word-wind) | 无 LICENSE | 不采用（权利不明确） |

### 明确排除的版权内容

- 历年四级真题原文、答案、听力音频、官方答题卡/大纲：版权归教育部教育考试院等权利人，不随本项目分发；后续如需真题，只能使用明确授权的来源或引导用户使用官方渠道。
- 标注“整理自某本词汇书”的词表：即使仓库有 MIT 许可，底层书籍内容也可能存在版权风险，本次未采用。

## 三、复现构建

```bash
# 依赖：Python 3 + 两个源文件（本地下载）
# 1) KyleBing CET4 词表（BSD-3-Clause）
curl -L -o /tmp/kyle-cet4.json \
  'https://raw.githubusercontent.com/KyleBing/english-vocabulary/master/json/3-CET4-顺序.json'

# 2) Collins 词表（MIT）
curl -L -o /tmp/collins.csv \
  'https://cdn.jsdelivr.net/gh/cd155/collins-vocabulary@master/lists/collins.csv'

# 3) 生成资料库
python3 scripts/build-cet4-library.py \
  --kyle /tmp/kyle-cet4.json \
  --collins /tmp/collins.csv \
  --out public/cet4
```

脚本只做去重、字段合并与词频排序，不改写原始释义。
如果之后拿到完整的 ECDICT CSV，可扩展脚本替换音标/词频/词形变化的来源，同时保留现有 attribution。

## 四、应用内署名（已展示在四级词汇页底部）

> 四级词汇数据来自 KyleBing/english-vocabulary（BSD-3-Clause）与 cd155/collins-vocabulary（MIT）；
> 本库仅做去重、字段合并与词频排序。

## 五、下一步

1. 用完整 ECDICT 补充词形变化（过去式/复数等）与更准确的词频，做“词形变化”展示。
2. 接入四级词汇学习/复习（复用现有间隔复习引擎）。
3. 评估合规真题来源（官方授权 / 明确开放许可），否则只做词汇与练习句型。
4. 如需听力/翻译/写作专项，优先使用可授权或 AI 生成的练习内容，引用来源要逐条标注。
