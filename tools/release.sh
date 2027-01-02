#!/usr/bin/env bash
# 完成品だけを、公開用のリポジトリへ送る。ソースは非公開のまま
# 使い方: bash tools/release.sh <公開用リポジトリを置いた場所>
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=${1:?公開用リポジトリの場所を指定してください}
[ -d "$OUT/.git" ] || { echo "$OUT は git のリポジトリではありません" >&2; exit 1; }
npx tsc --noEmit
npm test
npm run build
find "$OUT" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -r dist/. "$OUT/"
cp LICENSE TERMS.md CREDITS.md "$OUT/"
cp tools/release-readme.md "$OUT/README.md"
# Jekyll に触らせず、置いたまま配る
touch "$OUT/.nojekyll"
# ソースの対応表が紛れていないか確かめる
if find "$OUT" -name '*.map' -o -name '*.ts' | grep -v '/.git/' | grep -q .; then echo 'ソースが混ざっています' >&2; exit 1; fi
cd "$OUT"
git add -A
# 履歴を残さず、いつも1件だけにする
git -c user.name=RASPLATA -c user.email=noreply@users.noreply.github.com commit -q --amend --no-edit --reset-author 2>/dev/null ||
  git -c user.name=RASPLATA -c user.email=noreply@users.noreply.github.com commit -qm '公開用ファイル'
echo "用意できました: $OUT（git push --force origin main main:gh-pages で公開）"
