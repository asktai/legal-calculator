#!/bin/bash
# GitHub 发布（推送 main + tag + 建 Release 上传三件套）
# =====================================================
# 用法：
#   maint/tools/publish-gh.sh --dry-run   只打印将推送/发布什么，不动网络（默认）
#   maint/tools/publish-gh.sh --apply     真正推送并建 Release
#   maint/tools/publish-gh.sh --apply <PAT>   带 token 发布（PAT 需 repo 权限）
#   maint/tools/publish-gh.sh --apply --device 设备码流程：脚本打印 user_code，到
#                                        https://github.com/login/device 输入后自动继续（900 秒有效）
#
# 前置：release/ 下已有当前版本三件套与 SHA256SUMS.txt；本地已建同名 tag。
# 说明：token 只经环境变量传给 gh/git，不落盘（--device 模式除外，会写 /tmp/gh_token 供复用）；
#       推送 URL 中的 token 在日志里一律脱敏。
#
# 【闸门】不带 --apply 一律干跑：推 main / 推 tag / 建 Release 都是**对外可见**的动作，
#   推出去撤不回来。未获用户明确指令不得执行——与 build-release.mjs、bump-version.mjs 同一套语义。
#   干跑在**取 token 之前**返回，避免干跑也走设备码流程（那要用户现场输一次码）。
set -uo pipefail

REPO="${REPO:-asktai/legal-calculator}"
WORK="$(cd "$(dirname "$0")/../.." && pwd)"
PRODUCT='法律计算器大全'
# 行首锚定 export const VERSION：双版本号解耦后 WEB_VERSION 也含 "VERSION = "，
# 不加 ^export 锚定会同时命中两行，VER 拼成 "1.18.1\n2.2.0"，tag / 资产名全错。
VER=$(grep -oP "^export const VERSION = '\K[^']+" "$WORK/src/core/version.ts")
DATE=$(grep -oP "RELEASE_DATE = '\K[^']+" "$WORK/src/core/version.ts" | tr -d '-')
TAG="v$VER"
# 技能标识真源：src/core/version.ts 的 SLUG（2026-12-03 起 legal-calculator-suite）
SLUG=$(grep -oP "SLUG = '\K[^']+" "$WORK/src/core/version.ts")
BASE="${PRODUCT}_v${VER}_${DATE}_(${SLUG})"
ASCII="${SLUG}_v${VER}_${DATE}"
STAGE=/tmp/publish-gh-$VER
UA='legal-calculator-release'
CID="${IDE_EDITOR_SERVER_GITHUB_CLIENT_ID:-}"

cd "$WORK" || exit 1

# ── 干跑：打印将推送什么，然后到此为止 ──
# 放在取 token 之前：干跑不该触发设备码流程（那要用户现场输码），
# 也不该有任何网络写入。命令参数里的 PAT 会被忽略——干跑不需要凭据。
APPLY=0
for a in "$@"; do
  case "$a" in
    --apply) APPLY=1 ;;
    --dry-run) APPLY=0 ;;
  esac
done

if [ "$APPLY" -eq 0 ]; then
  echo "【干跑】将发布 v${VER}（${DATE}）到 ${REPO}，但**不推送、不建 Release**。"
  echo ""
  echo "将要推送："
  echo "  main   $(git rev-parse --short HEAD 2>/dev/null || echo '?')  $(git log -1 --format=%s 2>/dev/null | cut -c1-60)"
  echo "  tag    ${TAG}  $(git rev-parse --short "refs/tags/${TAG}" 2>/dev/null || echo '未创建')"
  echo ""
  echo "将要创建 Release："
  echo "  ${TAG}  标题取自 release/RELEASE_NOTES-${TAG}.md 的一级标题"
  echo ""
  echo "将要上传的资产（4 件）："
  for n in ".skill" ".zip" ".html" "-src.zip"; do
    f="release/${BASE}${n}"
    if [ -f "$f" ]; then
      printf '  %-52s %8s\n' "${ASCII}${n}" "$(du -h "$f" | cut -f1)"
    else
      printf '  %-52s %8s\n' "${ASCII}${n}" "缺（未出包）"
    fi
  done
  echo ""
  # 就绪状态只报告、不拦：干跑的意义是「让人看清当前状态」，
  # 不是「状态不达标就拒绝报告」。真要推的时候下面有硬自检。
  echo "就绪状态："
  ready=1
  for f in "${BASE}.skill" "${BASE}.zip" "${BASE}.html" "${BASE}-src.zip"; do
    [ -f "release/${f}" ] || { echo "  未就绪：release/${f} 不存在"; ready=0; }
  done
  git rev-parse -q --verify "refs/tags/${TAG}" > /dev/null || { echo "  未就绪：tag ${TAG} 尚未创建"; ready=0; }
  if [ "$ready" -eq 1 ]; then echo "  就绪：发布件与 tag 均已就位"; fi
  echo ""
  echo "以上本次均不执行。确认要真正发布时，加 --apply："
  echo "  maint/tools/publish-gh.sh --apply"
  echo ""
  echo "推送与建 Release 是对外可见动作——发出去撤不回来，所以属于「重动作」："
  echo "未经明确指令不动手（见 maint/action-policy.json）。"
  exit 0
fi

# ── 前置自检（真推时才拦）──
# 干跑只报告状态，实推必须拦：发布件缺失或哈希对不上就推出去，
# 等于把一个坏包发到 GitHub，且撤不回来。
for f in "${BASE}.skill" "${BASE}.zip" "${BASE}.html" "${BASE}-src.zip"; do
  [ -f "release/${f}" ] || { echo "MISSING release/${f}"; exit 10; }
done
git rev-parse -q --verify "refs/tags/${TAG}" > /dev/null || { echo "MISSING tag $TAG"; exit 11; }
if command -v sha256sum > /dev/null; then
  ( cd release && sha256sum -c SHA256SUMS.txt > /dev/null ) || { echo "SHA256 MISMATCH"; exit 12; }
fi

# ── 取 token ──
TOKEN=""
for a in "$@"; do
  case "$a" in
    --apply|--dry-run) ;;
    *) [ -z "$TOKEN" ] && TOKEN="$a" ;;
  esac
done
if [ "$TOKEN" = "--device" ] || [ -z "$TOKEN" ]; then
  [ -n "$CID" ] || { echo "MISSING IDE_EDITOR_SERVER_GITHUB_CLIENT_ID"; exit 13; }
  # 本沙箱到 github.com 约 1/3 请求卡满超时，这里必须重试：一次失败就整轮报废，
  # 而设备码 15 分钟窗口只够走一趟。超时压到 15s 让重试有机会发生。
  resp=$(curl --http1.1 -m 15 --retry 4 --retry-delay 2 --retry-all-errors -sS \
           -X POST https://github.com/login/device/code \
           -H "Accept: application/json" -H "User-Agent: $UA" \
           -d "client_id=$CID" -d "scope=repo workflow") || exit 14
  device=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin)["device_code"])')
  code=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin)["user_code"])')
  iv=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("interval",5))')
  exp=$(printf '%s' "$resp" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("expires_in",900))')
  printf '%s' "$code" > /tmp/gh_code
  echo "AUTH_REQUIRED code=$code url=https://github.com/login/device expires=${exp}s"
  deadline=$(( $(date +%s) + exp - 15 ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    sleep "$iv"
    # 超时从 30s 收到 12s 并重试 2 次：本沙箱到 github.com 约 1/3 请求会卡满超时，
    # 卡一次就白等 30 秒，设备码 15 分钟窗口里经不起这么耗。
    tr=$(curl --http1.1 -m 12 --retry 2 --retry-delay 1 --retry-all-errors -sS \
           -X POST https://github.com/login/oauth/access_token \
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
git -c http.version=HTTP/1.1 push --force "$PUSH_URL" main > /tmp/push-main.log 2>&1
sed -i -E 's#x-access-token:[^@]*@#***@#g' /tmp/push-main.log
echo "PUSH_MAIN=$?  $(tail -1 /tmp/push-main.log)"

git -c http.version=HTTP/1.1 push "$PUSH_URL" "$TAG" > /tmp/push-tag.log 2>&1
sed -i -E 's#x-access-token:[^@]*@#***@#g' /tmp/push-tag.log
echo "PUSH_TAG=$?  $(tail -1 /tmp/push-tag.log)"

# 历史 tag 一并补推：只推当前版本会让 Releases 页缺档（v1.6.0 / v1.7.0 之类凭空消失）
git -c http.version=HTTP/1.1 push "$PUSH_URL" --tags > /tmp/push-tags.log 2>&1
sed -i -E 's#x-access-token:[^@]*@#***@#g' /tmp/push-tags.log
echo "PUSH_ALL_TAGS=$?  $(tail -2 /tmp/push-tags.log | tr '\n' ' ')"

# ── 资产准备（ASCII 名，避开 GitHub 对中文括号的 URL 转义） ──
rm -rf "$STAGE"; mkdir -p "$STAGE"
cp "release/${BASE}.skill"   "$STAGE/${ASCII}.skill"
cp "release/${BASE}.zip"     "$STAGE/${ASCII}.zip"
cp "release/${BASE}.html"    "$STAGE/${ASCII}.html"
cp "release/${BASE}-src.zip" "$STAGE/${ASCII}-src.zip"

# ── Release ──
NOTES="release/RELEASE_NOTES-${TAG}.md"
[ -f "$NOTES" ] || NOTES=/tmp/release-notes.md
# 标题取发布说明的一级标题；缺失则退化为「vX.Y.Z（日期）」。
# 原先是写死的「诉讼成本测算单定稿」——那是上一版的内容，每版沿用会把 Release 标题变成谎话。
REL_TITLE=$(sed -n 's/^# //p' "$NOTES" 2>/dev/null | head -1)
[ -n "$REL_TITLE" ] || REL_TITLE="${TAG}（${DATE:0:4}-${DATE:4:2}-${DATE:6:2}）"
GH_TOKEN="$TOKEN" gh release create "$TAG" \
  --repo "$REPO" \
  --title "$REL_TITLE" \
  --notes-file "$NOTES" \
  "$STAGE/${ASCII}.skill" "$STAGE/${ASCII}.zip" "$STAGE/${ASCII}.html" \
  "$STAGE/${ASCII}-src.zip" > /tmp/release-gh.log 2>&1
rc=$?
echo "RELEASE=$rc"; tail -8 /tmp/release-gh.log
[ "$rc" -eq 0 ] && echo "OK https://github.com/${REPO}/releases/tag/${TAG}"
exit "$rc"
