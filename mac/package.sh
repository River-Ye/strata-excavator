#!/bin/bash
# Build on a Mac with Xcode Command Line Tools. Only the .app is needed to play.
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
if [[ $# -ne 1 || "$1" != *.app ]]; then
  echo '用法：bash mac/package.sh "目的資料夾/STRATA 挖土機模擬器.app"' >&2
  exit 2
fi
here=$(cd "$(dirname "$0")" && pwd)
site="$here/../dist"
dest="$1"
[[ -s "$site/index.html" ]] || { echo '請先執行 npm run build 產生 dist。' >&2; exit 1; }
[[ ! -e "$dest" && ! -L "$dest" ]] || { echo "該位置已有檔案，請另選路徑：$dest" >&2; exit 1; }
[[ -z "$(find "$site" -type l -print -quit)" ]] || { echo 'dist 不可包含符號連結。' >&2; exit 1; }
mkdir -p "$(dirname "$dest")"
tmp=$(mktemp -d "$(dirname "$dest")/.strata-build.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
app="$tmp/Strata.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$tmp/Strata.iconset"
cp "$here/Info.plist" "$app/Contents/Info.plist"
plutil -lint "$app/Contents/Info.plist" >/dev/null
ditto --norsrc --noextattr --noqtn "$site" "$app/Contents/Resources/Site"
xcrun clang -Os -fobjc-arc -framework Cocoa "$here/Icon.m" -o "$tmp/icon"
"$tmp/icon" "$tmp/Strata.iconset"
iconutil -c icns "$tmp/Strata.iconset" -o "$app/Contents/Resources/Strata.icns"
xcrun clang -Os -arch arm64 -mmacosx-version-min=12.0 -fobjc-arc -framework Cocoa   "$here/Launcher.m" -o "$app/Contents/MacOS/Strata"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict "$app"
mv "$app" "$dest"
printf '已建立 %s\n' "$dest"
