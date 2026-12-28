#!/usr/bin/env bash
# Выкладка: собрать образ по Dockerfile, достать из него готовые файлы и положить в ветку release.
# Coolify (сервер beget-msk-2) собирает сайт из ветки release: там только копирование, без тяжёлой сборки.
# Запускает .github/workflows/release.yml после каждого push в main; руками нужно только при сбое.
set -euo pipefail
cd "$(dirname "$0")/.."
df=Dockerfile
paths="/etc/nginx/conf.d/default.conf /usr/share/nginx/html"
check=/usr/share/nginx/html/pagefind/pagefind.js
rev=$(git rev-parse --short HEAD)
docker build --pull -q -f "$df" -t release-build . >/dev/null
tmp=$(mktemp -d)
cid=$(docker create release-build)
trap 'docker rm -f "$cid" >/dev/null 2>&1 || true; git worktree remove --force "$tmp/w" 2>/dev/null || true; rm -rf "$tmp"' EXIT
git fetch -q --depth 1 origin release:refs/remotes/origin/release 2>/dev/null || true
if git rev-parse -q --verify origin/release >/dev/null; then
  git worktree add -q --detach "$tmp/w" origin/release
else
  git worktree add -q --detach "$tmp/w" HEAD
  git -C "$tmp/w" checkout -q --orphan release-new
fi
find "$tmp/w" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
for p in $paths; do
  mkdir -p "$tmp/w/rootfs$(dirname "$p")"
  docker cp -q "$cid:$p" "$tmp/w/rootfs$p"
done
[ -s "$tmp/w/rootfs$check" ] || { echo "Сборка неполная: нет $check"; exit 1; }
cp deploy/Dockerfile.release "$tmp/w/$df"
printf '.git\n' > "$tmp/w/.dockerignore"
printf '* -text\n' > "$tmp/w/.gitattributes"
cd "$tmp/w"
git add -A -f
git diff --cached --quiet && { echo "Изменений в сборке нет."; exit 0; }
git commit -q -m "release $rev"
git push -q origin HEAD:refs/heads/release
echo "release $rev отправлен."
