#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
config="${1:-$HOME/Downloads/vocab-ielts 3/supabase-config.js}"
if [[ ! -f "$config" ]]; then
  printf '找不到旧项目的 supabase-config.js。请把该文件拖入终端，作为 bash prepare-edgeone.sh 的参数。\n' >&2
  exit 1
fi
config="$(cd "$(dirname "$config")" && pwd)/$(basename "$config")"
VOCAB_CONFIG_FILE="$config" node --input-type=module -e 'import {readCloudConfig} from "./scripts/read-cloud-config.mjs"; readCloudConfig(process.env.VOCAB_CONFIG_FILE);'
npm ci --no-audit --no-fund
VOCAB_CONFIG_FILE="$config" npm run build
test -f dist/index.html
node --input-type=module -e 'import {checkDist} from "./scripts/package-safety.mjs"; checkDist("dist");'
if [[ -e Vocab-IELTS-0.10.0-EdgeOne.zip ]]; then
  printf '发现同名旧 ZIP，请先移走它；本次新构建已生成在 dist。\n'
else
  (cd dist && zip -qX -r ../Vocab-IELTS-0.10.0-EdgeOne.zip .)
  printf '已生成 Vocab-IELTS-0.10.0-EdgeOne.zip，可上传到 EdgeOne 的预览环境。\n'
fi
