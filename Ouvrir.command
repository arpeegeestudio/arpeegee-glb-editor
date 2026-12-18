#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
url=http://127.0.0.1:4297/
if curl --noproxy '*' -fsS --max-time 2 "$url" 2>/dev/null | cmp -s - dist/index.html; then
  echo "Arpeegee - GLB Editor is already running at $url"
  exec open "$url"
fi
exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4297 --strictPort --open
