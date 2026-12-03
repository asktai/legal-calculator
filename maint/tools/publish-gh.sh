#!/bin/bash
# GitHub 发布（推送 main + tag + 建 Release 上传三件套）
# =====================================================
# 用法：
#   maint/tools/publish-gh.sh <PAT>      直接带 token 发布（PAT 需 repo 权限）
#   maint/tools/publish-gh.sh --device   设备码流程：脚本打印 user_code，到
#                                        https://github.com/login/device 输入后自动继续（900 秒有效）
#
# 前置：release/ 下已有当前版本三件套与 SHA256SUMS.txt；本地已建同名 tag。
# 说明：token 只经环境变量传给 gh/git，不落盘（--device 模式除外，会写 /tmp/gh_token 供复用）；
#       推送 URL 中的 token 在日志里一律脱敏。
set -uo pipefail

REPO="${REPO:-asktai/legal-calculator}"
WORK="$(cd "$(dirname "$0")/../.." && pwd)"
PRODUCT='法律计算器大全'
VER=$(grep -oP "VERSION = '\K[^']+" "$WORK/src/core/version.ts")
DATE=$(grep -oP "RELEASE_DATE = '\K[^']+" "$WORK/src/core/version.ts" | tr -d '-')
TAG="v$VER"
BASE="${PRODUCT}_v${VER}_${DATE}_(legal-calculator)"
QWEN="${PRODUCT}-千问版_v${VER}_${DATE}_(legal-calculator)"
DOUBAO="${PRODUCT}-豆包版_v${VER}_${DATE}_(legal-calculator)"
ASCII="legal-calculator_v${VER}_${DATE}"
STAGE=/tmp/publish-gh-$VER
UA='legal-calculator-release'
CID="${IDE_EDITOR_SERVER_GITHUB_CLIENT_ID:-}"

cd "$WORK" || exit 1

# ── 前置自检 ──
for ext in skill skill.zip zip html; do
  [ -f "release/${BASE}.${ext}" ] || { echo "MISSING release/${BASE}.${ext}"; exit 10; }
done
[ -f "release/${QWEN}.zip" ] || { echo "MISSING release/${QWEN}.zip"; exit 10; }
[ -f "release/${DOUBAO}.zip" ] || { echo "MISSING release/${DOUBAO}.zip"; exit 10; }
git rev-parse -q --verify "refs/tags/$TAG" > /dev/null || { echo "MISSING tag $TAG"; exit 11; }
if command -v sha256sum > /dev/null; then
  ( cd release && sha256sum -c SHA256SUMS.txt > /dev/null ) || { echo "SHA256 MISMATCH"; exit 12; }
fi

# ── 取 token ──
TOKEN="${1:-}"
if [ "$TOKEN" = "--device" ] || [ -z "$TOKEN" ]; then
  [ -n "$CID" ] || { echo "MISSING IDE_EDITOR_SERVER_GITHUB_CLIENT_ID"; exit 13; }
  resp=$(curl -m 45 -sS -X POST https://github.com/login/device/code \
           -H "Accept: application/json" -H "User-Agent: $UA" \
           -d "client_id=$CID" -d "scope=repo") || exit 14
  device=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin)["device_code"])')
  code=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin)["user_code"])')
  iv=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("interval",5))')
  exp=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("expires_in",900))')
  printf '%s' "$code" > /tmp/gh_code
  echo "AUTH_REQUIRED code=$code url=https://github.com/login/device expires=${exp}s"
  deadline=$(( $(date +%s) + exp - 15 ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    sleep "$iv"
    tr=$(curl -m 30 -sS -X POST https://github.com/login/oauth/access_token \
           -H "Accept: application/json" -H "User-Agent: $UA" \
           -d "client_id=$CID" -d "device_code=$device" \
           -d "grant_type=urn:ietf:params:oauth:grant-type:device_code")
    TOKEN=$(printf '%s' "$tr" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("access_token") or "")' 2>/dev/null)
    err=$(printf '%s' "$tr" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("error") or "")' 2>/dev/null)
    [ -n "$TOKEN" ] && break
    case "$err" in
      slow_down) iv=$((iv+5)) ;;
      expired_token) echo "EXPIRED"; exit 15 ;;
      *) echo "waiting ${err:-pending}" ;;
    esac
  done
  [ -n "$TOKEN" ] || { echo "TIMEOUT_NO_TOKEN"; exit 16; }
  umask 077; printf '%s' "$TOKEN" > /tmp/gh_token
fi

# ── 推送 ──
PUSH_URL="https://x-access-token:${TOKEN}@github.com/${REPO}.git"
git push "$PUSH_URL" main > /tmp/push-main.log 2>&1
sed -i -E 's#x-access-token:[^@]*@#***@#g' /tmp/push-main.log
echo "PUSH_MAIN=$?  $(tail -1 /tmp/push-main.log)"

git push "$PUSH_URL" "$TAG" > /tmp/push-tag.log 2>&1
sed -i -E 's#x-access-token:[^@]*@#***@#g' /tmp/push-tag.log
echo "PUSH_TAG=$?  $(tail -1 /tmp/push-tag.log)"

# ── 资产准备（ASCII 名，避开 GitHub 对中文括号的 URL 转义） ──
rm -rf "$STAGE"; mkdir -p "$STAGE"
for ext in skill skill.zip zip html; do
  cp "release/${BASE}.${ext}" "$STAGE/${ASCII}.${ext}"
done
cp "release/${QWEN}.zip" "$STAGE/${ASCII}-qwen.zip"
cp "release/${DOUBAO}.zip" "$STAGE/${ASCII}-doubao.zip"

# ── Release ──
NOTES="release/RELEASE_NOTES-${TAG}.md"
[ -f "$NOTES" ] || NOTES=/tmp/release-notes.md
GH_TOKEN="$TOKEN" gh release create "$TAG" \
  --repo "$REPO" \
  --title "${TAG}（${DATE:0:4}-${DATE:4:2}-${DATE:6:2}）诉讼成本测算单定稿" \
  --notes-file "$NOTES" \
  "$STAGE/${ASCII}.skill" "$STAGE/${ASCII}.skill.zip" "$STAGE/${ASCII}.zip" \
  "$STAGE/${ASCII}.html" "$STAGE/${ASCII}-qwen.zip" "$STAGE/${ASCII}-doubao.zip" > /tmp/release-gh.log 2>&1
rc=$?
echo "RELEASE=$rc"; tail -8 /tmp/release-gh.log
[ "$rc" -eq 0 ] && echo "OK https://github.com/${REPO}/releases/tag/${TAG}"
exit "$rc"
