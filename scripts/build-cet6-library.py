#!/usr/bin/env python3
"""构建六级词汇资料库（本地运行，不联网）。

数据来源（均为开源许可，详见 docs/CET6-RESOURCES.md）：
  1. KyleBing/english-vocabulary — BSD-3-Clause — CET6 词表 + 中文释义
  2. cd155/collins-vocabulary — MIT — 音标 / 柯林斯星级 / BNC 与当代语料词频

用法：
  python3 scripts/build-cet6-library.py \
    --kyle /tmp/kyle-cet6.json \
    --collins /tmp/collins.csv \
    --out public/cet6
"""
import argparse, csv, datetime, json, os, re

WORD_RE = re.compile(r"^[A-Za-z][A-Za-z' -]*$")
POS_RE = re.compile(r"^([a-z]+\.(?:\s*[a-z]+\.)*)")


def load_kyle(path):
    raw = json.load(open(path, encoding="utf-8"))
    words = {}
    for entry in raw:
        word = (entry.get("word") or "").strip()
        if not word or not WORD_RE.match(word):
            continue
        key = word.lower()
        if key in words:
            continue
        translations, types = [], []
        for t in entry.get("translations") or []:
            text = (t.get("translation") or "").strip()
            if text:
                translations.append(text)
            kind = (t.get("type") or "").strip()
            if kind:
                types.append(kind)
        if not translations:
            continue
        words[key] = {
            "word": word,
            "translation": "；".join(dict.fromkeys(translations)),
            "pos": " ".join(dict.fromkeys(types)),
            "from_kyle": True,
        }
    return words


def load_collins(path):
    rows = {}
    with open(path, encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            word = (row.get("word") or "").strip()
            if not word or not WORD_RE.match(word):
                continue
            rows[word.lower()] = row
    return rows


def to_int(value):
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return 0


def build(kyle_path, collins_path):
    kyle = load_kyle(kyle_path)
    collins = load_collins(collins_path)
    collins_cet6 = {k: v for k, v in collins.items() if "cet6" in (v.get("tags") or "").split()}

    keys = set(kyle) | set(collins_cet6)
    items = []
    for key in keys:
        k = kyle.get(key)
        c = collins.get(key)
        translation = (k or {}).get("translation") or (c.get("translation") if c else "") or ""
        if not translation:
            continue
        phonetic = (c.get("phonetic") or "").strip() if c else ""
        stars = to_int(c.get("stars")) if c else 0
        bnc = to_int(c.get("bnc")) if c else 0
        frq = to_int(c.get("frq")) if c else 0
        pos = (k or {}).get("pos") or ""
        if not pos and c:
            match = POS_RE.match((c.get("translation") or "").strip())
            if match:
                pos = match.group(1)
        word = (c.get("word") if c else None) or (k or {}).get("word") or key
        if word != word.lower():
            # 保留常见专有名词的大写，其余统一小写，避免同词重复
            if word.lower() != key:
                word = key
        source = "kc" if (k and c) else ("k" if k else "c")
        items.append([word.lower(), phonetic, translation, pos, stars, bnc, frq, source])
    items.sort(key=lambda row: (row[6] == 0, row[6], row[0]))
    return items, kyle, collins_cet6


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--kyle", required=True)
    parser.add_argument("--collins", required=True)
    parser.add_argument("--out", default="public/cet6")
    args = parser.parse_args()

    items, kyle, collins_cet6 = build(args.kyle, args.collins)
    os.makedirs(os.path.join(args.out, "licenses"), exist_ok=True)
    today = datetime.date.today().isoformat()

    high = sum(1 for r in items if 0 < r[6] <= 800)
    manifest = {
        "schema": 1,
        "name": "六级词汇资料库",
        "updatedAt": today,
        "fields": ["word", "phonetic", "translation", "pos", "stars", "bnc", "frq", "source"],
        "sourceCodes": {"kc": "KyleBing + Collins", "k": "KyleBing", "c": "Collins"},
        "counts": {
            "total": len(items),
            "withPhonetic": sum(1 for r in items if r[1]),
            "withTranslation": sum(1 for r in items if r[2]),
            "withStars": sum(1 for r in items if r[4] > 0),
            "highFrequency": high,
            "fromKyleList": len(kyle),
            "collinsCet6Only": len(set(collins_cet6) - set(kyle)),
        },
        "highFrequencyRule": "Collins 语料词频 frq 排名 1–800",
        "sources": [
            {
                "name": "KyleBing/english-vocabulary",
                "url": "https://github.com/KyleBing/english-vocabulary",
                "license": "BSD-3-Clause",
                "licenseFile": "licenses/kylebing-english-vocabulary-LICENSE.txt",
                "usage": f"CET6 词表与中文释义（{len(kyle):,} 个去重词）",
            },
            {
                "name": "cd155/collins-vocabulary",
                "url": "https://github.com/cd155/collins-vocabulary",
                "license": "MIT",
                "licenseFile": "licenses/collins-vocabulary-LICENSE.txt",
                "usage": f"音标、柯林斯星级、BNC / 语料词频，并补充 Collins 标注为 cet6 的 {len(set(collins_cet6) - set(kyle)):,} 个词",
            },
        ],
        "attribution": "六级词汇数据来自 KyleBing/english-vocabulary（BSD-3-Clause）与 cd155/collins-vocabulary（MIT）；本库仅做去重、字段合并与词频排序。",
        "exclusions": "未收录历年六级真题原文、听力音频与官方大纲文件：这些内容版权归属教育部教育考试院等权利人，不随本资料库分发。",
    }

    words_path = os.path.join(args.out, "words.json")
    with open(words_path, "w", encoding="utf-8") as fh:
        json.dump(items, fh, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(args.out, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)

    print("total:", len(items))
    print("with phonetic:", manifest["counts"]["withPhonetic"])
    print("high frequency:", high)
    for src, dst in [("/tmp/kyle-license.txt", "kylebing-english-vocabulary-LICENSE.txt"),
                     ("/tmp/collins-license.txt", "collins-vocabulary-LICENSE.txt")]:
        if os.path.exists(src):
            with open(src, encoding="utf-8") as f, open(os.path.join(args.out, "licenses", dst), "w", encoding="utf-8") as o:
                o.write(f.read())
    print("written:", words_path)
    print("size:", os.path.getsize(words_path), "bytes")


if __name__ == "__main__":
    main()
