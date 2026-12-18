#!/usr/bin/env bash
# Print the CV the way a browser does and say how many pages it takes.
#
# The on-screen sheet does not prove the print fits: @page margins
# shrink the printable box, so a CV that looks like one page can print
# as two. Counting pages in a real PDF is the only check that holds.
#
# It serves dist/ rather than opening the file, because cv.html loads its
# fonts from root-relative /fonts/ URLs. Under file:// those fail, the
# CV prints in fallback fonts with different metrics, and the count is
# wrong in either direction. dist/ is what ships, so it is also the
# honest thing to measure: run `npm run build` first.
#
# Exit 0 when it is exactly one page, 1 otherwise, so it can sit in a
# shell `&&` chain. The Stop hook (.claude/hooks/on-stop.sh) does the
# same check on its own; this script is for checking by hand, mid-task.

set -u
cd "$(git rev-parse --show-toplevel)" || exit 1

chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
[ -x "$chrome" ] || { echo "Chrome not found at $chrome" >&2; exit 1; }
[ -f dist/cv.html ] || { echo "dist/cv.html missing: run npm run build first" >&2; exit 1; }

port=$((42000 + RANDOM % 1000))
python3 -I -m http.server "$port" -d dist -b 127.0.0.1 >/dev/null 2>&1 &
server=$!
disown "$server" # no "Terminated" job notice when the trap kills it
tmp=$(mktemp -d)
pdf="$tmp/cv.pdf"
trap 'kill $server 2>/dev/null; rm -rf "$tmp"' EXIT

for _ in 1 2 3 4 5 6 7 8 9 10; do
  curl -s -o /dev/null "http://127.0.0.1:$port/cv.html" && break
  sleep 0.3
done

"$chrome" --headless=new --no-pdf-header-footer --print-to-pdf="$pdf" \
  "http://127.0.0.1:$port/cv.html" >/dev/null 2>&1

pages=$(python3 -I -c "import re,sys; print(len(re.findall(rb'/Type\s*/Page[^s]', open(sys.argv[1],'rb').read())))" "$pdf")
echo "cv.html prints to $pages page(s)"
[ "$pages" = "1" ]
