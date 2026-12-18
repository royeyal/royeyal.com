---
name: verify
description: Prove a change to royeyal.com works before saying so. Use after editing index.html, src/, build/, public/cv.html or any standalone page, and whenever asked to check, test or verify the site or the CV.
---

# Verify a change to royeyal.com

A green build is necessary, not sufficient: this is a site whose whole
point is how it looks, so every check ends with looking at it. Show the
evidence (command output, a screenshot), not a summary of it.

## 1. Build and format check

```bash
npm run build && npm run format:check
```

The four plugins in `build/` assert and fail the build rather than ship
a damaged page, so a pass means something. If the build stops on
`require-fonts`, Satoshi is missing (a worktree or fresh clone): copy it
in as README → Deploy says. Never work around that check.

## 2. The CV fits on one page, printed

Only after a change to `public/cv.html`, or to anything it shares (the
fonts in `public/fonts/`). Build first, then:

```bash
bash .claude/skills/verify/cv-pages.sh
```

It must say 1 page. Read the script for why it serves `dist/` instead of
opening the file. If it says 2, tighten the copy or spacing; don't
shrink the type below what the rest of the sheet uses.

## 3. Look at it

Start the `preview` server from `.claude/launch.json` (port 4173, the
built `dist/`; `dev` on 5173 serves source and skips the build plugins).
Then, in the browser:

- Open the page you changed at desktop width and at 375px, and take a
  screenshot of the part that changed.
- Read the console for errors.
- For the CV, look at `/cv.html` on screen too: the print count proves
  the page break, not that the sheet looks right.

At 375px the CV sheet scrolls sideways. It is a fixed 210mm sheet inside
`.desk { overflow-x: auto }`, a page rather than a responsive layout.
That is how it was built, not a regression from a copy change.

If the page goes dark and blurred when the bottom nav appears, check the
nav pill's inline `width` before anything else (AGENTS.md → Traps).
