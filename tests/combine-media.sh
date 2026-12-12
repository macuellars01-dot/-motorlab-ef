#!/bin/sh
set -eu
umask 077
dir=$(mktemp -d)
a="$dir/Alpha"
b="$dir/Beta"
for root in "$a" "$b"; do
  mkdir -p "$root/images/fotos" "$root/videos"
  printf abc > "$root/images/fotos/privada 1.jpg"
done
printf beta > "$b/videos/segunda.mp4"
printf alpha > "$a/videos/primera.webm"
combine(){
  sh scripts/combine-media.sh "$a" "$b" "$@"
}
combine > "$dir/report"
grep -F '"identical": 1' "$dir/report"
printf xyz > "$b/images/fotos/privada 1.jpg"
if combine "$dir/conflict" > "$dir/report" 2>&1; then exit 1; fi
grep -F '"conflicts": 1' "$dir/report"
if grep -F 'privada' "$dir/report"; then exit 1; fi
test ! -e "$dir/conflict/images"
test "$(cat "$a/images/fotos/privada 1.jpg")" = abc
test "$(cat "$b/images/fotos/privada 1.jpg")" = xyz
printf abc > "$b/images/fotos/privada 1.jpg"
combine "$dir/medios finales" > "$dir/report"
grep -F 'Copia combinada verificada' "$dir/report"
cmp "$a/videos/primera.webm" "$dir/medios finales/videos/primera.webm"
cmp "$b/videos/segunda.mp4" "$dir/medios finales/videos/segunda.mp4"
cmp "$a/images/fotos/privada 1.jpg" "$dir/medios finales/images/fotos/privada 1.jpg"
if combine "$dir/medios finales"; then exit 1; fi
if combine "$a/images/output"; then exit 1; fi
test ! -e "$a/images/output"
: > "$a/videos/empty.mp4"
if combine; then exit 1; fi
ln -s "$a/videos" "$b/images/link"
if combine; then exit 1; fi
