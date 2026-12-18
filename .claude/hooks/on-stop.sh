#!/usr/bin/env bash
# Stop hook: Claude may not end a turn on a tree that fails the checks.
#
# AGENTS.md says `npm run build && npm run format:check` is the test
# suite. Saying so is advice; this hook is what makes it happen. It runs
# whenever Claude tries to stop, and when public/cv.html changed it also
# prints the CV and counts the pages, because "must fit on one page" is
# the rule that is easiest to break without seeing it.
#
# EXIT CODES ARE THE INTERFACE
# 0 lets Claude stop. 2 sends stderr back to Claude and it keeps
# working. Any other code counts as a broken hook and Claude stops
# anyway, which is why every failure below goes through fail(), never a
# bare `set -e` exit 1 from npm.
#
# WHEN IT STAYS OUT OF THE WAY
# - A clean tree (no edits this turn, a question answered) skips the
#   checks: there is nothing new to check, and a missing Satoshi in a
#   fresh worktree should not block a conversation.
# - After three failed attempts in a row it gives up and lets Claude stop
#   with the failure reported, rather than burning turns. Claude Code
#   has its own cap (eight blocks), but three is enough to know a fix
#   needs a human.
# - No Chrome (a cloud session, Linux) skips the page count with a note;
#   it never fakes a pass.
#
# Protected by a deny rule on Edit(./.claude/hooks/**) in
# .claude/settings.json, so Claude can't loosen its own check. Edit it
# by hand.

input=$(cat)
session=$(printf '%s' "$input" | jq -r '.session_id // "unknown"' 2>/dev/null)
cwd=$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null)

# cwd, not CLAUDE_PROJECT_DIR: in a worktree the project dir stays on the
# main checkout, and the edits are in the worktree.
cd "${cwd:-${CLAUDE_PROJECT_DIR:-.}}" || exit 0
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0

if [ -z "$(git status --porcelain)" ]; then
  echo "on-stop: clean tree, nothing to check"
  exit 0
fi

state_dir="${TMPDIR:-/tmp}/royeyal-stop-hook"
mkdir -p "$state_dir"
tries_file="$state_dir/${session}"
tries=$(cat "$tries_file" 2>/dev/null || echo 0)

fail() {
  tries=$((tries + 1))
  if [ "$tries" -ge 3 ]; then
    rm -f "$tries_file"
    echo "on-stop: checks still failing after 3 attempts; letting Claude stop. Tell Roy what fails." >&2
    exit 0
  fi
  echo "$tries" >"$tries_file"
  {
    echo "Stop hook: $1 (attempt $tries of 3). Fix it before finishing."
    echo "$2" | tail -40
  } >&2
  exit 2
}

if ! out=$(npm run build 2>&1); then
  fail "npm run build failed" "$out"
fi

if ! out=$(npm run format:check 2>&1); then
  fail "npm run format:check failed; run npm run format and read the diff" "$out"
fi

# The CV: only when it changed, staged or not, against HEAD.
if git status --porcelain -- public/cv.html | grep -q .; then
  chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  if [ ! -x "$chrome" ]; then
    echo "on-stop: public/cv.html changed but Chrome is missing; page count not checked"
  else
    # Serve dist/ (the build above copied public/ into it) so the CV's
    # root-relative /fonts/ URLs resolve, as they do on the live site.
    # file:// would print it in fallback fonts and count the wrong pages.
    port=$((41000 + RANDOM % 1000))
    python3 -I -m http.server "$port" -d dist -b 127.0.0.1 >/dev/null 2>&1 &
    server=$!
    trap 'kill $server 2>/dev/null' EXIT
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      curl -s -o /dev/null "http://127.0.0.1:$port/cv.html" && break
      sleep 0.3
    done
    pdf="$state_dir/cv-${session}.pdf"
    "$chrome" --headless=new --no-pdf-header-footer --print-to-pdf="$pdf" \
      "http://127.0.0.1:$port/cv.html" >/dev/null 2>&1
    pages=$(python3 -I -c "import re,sys; print(len(re.findall(rb'/Type\s*/Page[^s]', open(sys.argv[1],'rb').read())))" "$pdf" 2>/dev/null)
    rm -f "$pdf"
    if [ "$pages" != "1" ]; then
      fail "public/cv.html prints to ${pages:-an unknown number of} pages; it must fit on one" ""
    fi
  fi
fi

rm -f "$tries_file"
echo "on-stop: build, format check${pages:+ and one-page CV} passed"
exit 0
