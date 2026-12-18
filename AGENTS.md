# Working in this repo

`README.md` is the real documentation — architecture, fonts, the build
plugins, Cloudflare, token scopes. Read it before a non-trivial change.
This file is only the things that are easy to get wrong and cheap to
say up front.

## Shape of the thing

A static site. One page (`index.html`), plain CSS in
`src/styles/`, plain ES modules in `src/js/`, Vite for the build,
Cloudflare Workers for hosting. No framework, no CMS, no TypeScript, no
test runner. Four Vite plugins in `build/`: three do the generation
and `build/require-fonts.js` guards the build. `build/favicon-ico.js`
beside them is a one-off script, not part of the build.

**Pushing to `main` deploys.** `.github/workflows/deploy.yml` builds and
ships every push, so a push is a release, not a backup.
`.github/workflows/lint.yml` runs `format:check` and `npm run build` on
every push to every branch, Renovate's included, and never deploys.
Renovate automerges non-major updates once that check passes.

**`main` has a ruleset, "Require lint on main"** (added 2026-12-18): a
pull request can't merge until the `lint` check passes. That check is
the job id in `lint.yml`, so never rename the job. Repo admins
bypass it, so Roy's direct pushes, and an agent pushing as Roy, still
work. Allow auto-merge is on, so "Enable auto-merge" on a pull request
merges it once `lint` passes. Change the rule in Settings → Rules →
Rulesets, not in this repo.

The code carries long comments explaining _why_ — the font weight range,
why the email copies instead of opening a mail client, why the project
screenshots dim with opacity rather than `brightness()`. That prose is
load-bearing and it is stripped from `dist/`, so it costs the reader
nothing. **Match it.** A change that removes the reasoning is a
regression even when the markup is right.

## Single sources of truth

Edit these, not their output:

| Thing                           | Lives in                              | Rendered by                                              |
| ------------------------------- | ------------------------------------- | -------------------------------------------------------- |
| Freelance projects              | `src/data/projects.js`                | `build/projects.js` → `<!--#projects-->` in `index.html` |
| Console + View Source signature | `src/js/signature.js`                 | `build/strip-html-comments.js`                           |
| `dist/llms.txt`                 | `index.html` + `src/data/projects.js` | `build/llms-txt.js`                                      |

Everything else on the page is written where you see it.

## Content rules

- No metrics or results: no numbers, percentages or time saved.
- No teammate names. Freelance client names are fine.
- Describe Lusha work only by what's publicly visible. No internal systems, tools, processes or security details.
- Don't describe code as hand-written, and don't say "no page builders".
- Job titles: Lusha – Marketing Web Developer; Wix – Design Engineer (Technical Designer); Elementor – Front-End Developer (WordPress); Freelance – WordPress & Webflow Developer.
  Both freelance roles keep that title, including 2017–20, which used
  only WordPress and Elementor (no Figma, no Webflow). Roy decided this
  on 2026-12-17, so don't flag the mismatch or "fix" the title.
- The Lusha bullets must match on the homepage and the CV.
- The CV must fit on one page, on screen and printed.

The career history is written out three times and nothing generates
one from another, so a change to a job lands in all three:

- the Career cards in `index.html` (years only, "2024 — Now")
- the Experience section of `public/cv.html` (short months, "Sep 2022 – Oct 2023")
- the `worksFor` roles in the `index.html` JSON-LD (titles, and months
  where the CV gives them)

The meta description, `og:description` and the signature in
`src/js/signature.js` are copy too, so the rules apply to them. Check
the CV fits by printing it to PDF and counting pages, not by eye.

## Traps

- **`public/fonts/Satoshi-Variable.woff2` is gitignored** (licence), so
  a worktree or fresh clone does not have it. `build/require-fonts.js`
  fails the build when it is missing — copy it in (README → Deploy);
  never work around the check. It used to fail silently and ship the
  site with no body font. CI downloads it from the live site instead.
- **`npm run deploy` builds fresh and needs `CLOUDFLARE_API_TOKEN` from
  the gitignored `.env`.** Normally unnecessary now — pushing to `main`
  deploys. Never hand-edit `dist/`.
- **Never add `actions/upload-artifact` to the deploy workflow.** The
  repo is public and so are its artifacts; uploading `dist/` would
  redistribute Satoshi.
- **The repo is public.** Anything committed is published immediately.
- **The bottom nav measures itself once, in pixels.** `measure()` in
  `src/js/nav.js` pins the pill's size inline. Measured before
  `nav.css` has applied, the pill comes out viewport-sized and its
  frosted background blurs the whole page. That was misread twice as a
  Safari backdrop-filter bug before it was traced. If the page goes dark
  and blurred when the nav appears, check the pill's inline `width`
  first.
- Standalone pages in `public/` (`cv.html`, `404.html`, `privacy.html`,
  `accessibility.html`) have inline CSS and no build step. They are
  prettier-ignored; do not reformat them.

## Before you say it works

`npm run build` is the test suite. All four plugins assert and fail the
build rather than shipping a damaged page, so a green build genuinely
means something. Then check the rendered result in the browser — this is
a site whose whole point is how it looks.

```bash
npm run build && npm run format:check
```

After any change to `public/cv.html`, print it and count the pages. The
on-screen sheet does not prove the print fits: `@page` margins shrink
the printable box. With `npm run preview` running on port 4173:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer --print-to-pdf=/tmp/cv.pdf http://localhost:4173/cv.html
python3 -c "import re; print(len(re.findall(rb'/Type\s*/Page[^s]', open('/tmp/cv.pdf','rb').read())), 'page(s)')"
```

At 375px the CV sheet scrolls sideways: it is a fixed 210mm sheet inside
`.desk { overflow-x: auto }`, a page rather than a responsive layout.
That is how it was built, not a regression from a copy change.

## Guardrails Claude Code enforces

The rules above that must never break are also set up as config, so
they hold even when this file is lost to a long context:

- **A Stop hook runs the checks above** (`.claude/hooks/on-stop.sh`):
  build and format check on any dirty tree, plus the one-page print
  whenever `public/cv.html` changed. A failure sends Claude back to fix
  it; after three failed tries it lets Claude stop and report.
- **Deny rules in `.claude/settings.json`** block reading `.env`, git
  commands that throw away uncommitted work or rewrite pushed history,
  merging pull requests, and editing the hook or that settings file.
  Change them by hand.
- **Pushes and deploys always ask first.** That `ask` list lives in
  Roy's own `.claude/settings.local.json`, not the repo: in a cloud
  session a prompt nobody answers stalls the run.
