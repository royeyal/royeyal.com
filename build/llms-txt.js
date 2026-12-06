/*
 * Emits dist/llms.txt — a Markdown rendering of the site, for LLMs and
 * the agent tooling that increasingly does the first-pass read on a
 * candidate. Linked from index.html as
 * <link rel="alternate" type="text/markdown">.
 *
 * WHY THIS IS GENERATED, NOT WRITTEN BY HAND
 * A second copy of a CV that someone has to remember to update is a CV
 * that goes stale, and a stale one is worse than none. This derives
 * every line from index.html at build time — except the freelance list,
 * which comes from src/data/projects.js, the same array the page itself
 * is rendered from. Either way there is one source and no drift.
 *
 * WHY IT THROWS
 * The extraction is regex over known class hooks (.work-card__company
 * and friends) rather than a real DOM parse, because a parser is a
 * dependency and this file is the only thing that needs one. The
 * trade-off is that a markup change can silently stop matching — so
 * every selector asserts, and a miss fails the build loudly instead of
 * shipping a half-empty document. If you rename a class below, the
 * error tells you which one.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECTS } from '../src/data/projects.js';

/* public/ resolved from this file rather than from process.cwd(), so the
   README drift check works from any directory, same as the build. */
const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));

const SITE = 'https://royeyal.com/';

/* The printable one-page CV (public/cv.html, served at /cv). Named as a
   constant rather than extracted, because it is a location rather than
   content — there is nothing in index.html to derive it from, and a
   constant cannot drift out of step with markup the way an extraction
   can. Same reasoning as SITE above.

   Worth surfacing here specifically: an agent doing the first-pass read
   is exactly who wants the one-page version, and it is the only URL on
   the site that is not reachable by following a link from the root. */
const CV = 'https://royeyal.com/cv';

/* Cloudflare's Search for Agents endpoint (zone Overview -> Quick
   Actions, switched on 2026-12-06). Cloudflare answers it at the edge
   from an AI Search index of the four pages — nothing in this repo
   serves it, and the agent:* meta tags that advertise it are injected
   into the HTML by Cloudflare too, so there is nothing in index.html to
   derive it from. A constant, like SITE and CV.

   Listed here because an agent that has only fetched llms.txt would
   otherwise never see those meta tags. If the feature is ever switched
   off, remove this line in the same breath: the path then falls through
   to the asset server and returns the 404 page, and a dead link in the
   one file written for agents is worse than no link.

   Note the default match threshold (0.4) drops short questions such as
   "What does Roy do?" with no results; keyword queries work. That is a
   setting on the AI Search instance, not something to fix here. */
const SEARCH = 'https://royeyal.com/.well-known/search?q={query}';

/* Only the entities index.html actually uses, plus the numeric form.
   Deliberately not a full table: an unknown entity should look wrong in
   review rather than be silently half-decoded. */
const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  mdash: '—',
  ndash: '–',
  hellip: '…',
};

/* HTML fragment -> plain text. <strong> survives as Markdown bold
   because the work-card bullets lead with a bolded label that carries
   real meaning ("Production code.", "AI automation."). */
function text(html) {
  return html
    .replace(/<\s*strong[^>]*>/gi, '**')
    .replace(/<\s*\/\s*strong\s*>/gi, '**')
    .replace(/<\s*br\s*\/?\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => ENTITIES[name] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/* Every read goes through one of these two so that a rename surfaces as
   a build error naming the thing that vanished. */
function one(html, re, label) {
  const m = html.match(re);
  if (!m)
    throw new Error(`llms.txt: no match for ${label} — did the markup change?`);
  return text(m[1]);
}

function all(html, re, label, { min = 1 } = {}) {
  const out = [...html.matchAll(re)].map((m) => text(m[1]));
  if (out.length < min) {
    throw new Error(
      `llms.txt: expected at least ${min} match(es) for ${label}, found ${out.length}`
    );
  }
  return out;
}

/* Split on a repeated block open-tag. The cards never nest, so slicing
   between successive openings is enough and avoids balancing tags. */
function blocks(html, opener) {
  const parts = html.split(opener);
  parts.shift();
  return parts;
}

/* The standalone pages in public/ (cv, accessibility, privacy) are
   listed with their own <title> and meta description, read from the
   files themselves. Those two tags are what a search result shows for
   each page, so they are already written as one-line summaries, and
   reading them here means a reworded page cannot leave a stale line
   behind in llms.txt. The canonical URL comes from the same file for
   the same reason: /cv, not /cv.html, is the address the page claims.

   Asserts like everything else: these files are prettier-ignored and
   hand-edited, so a dropped tag is a real possibility. */
function page(file) {
  const html = readFileSync(resolve(PUBLIC, file), 'utf8');
  return {
    title: one(html, /<title>([\s\S]*?)<\/title>/, `${file} <title>`),
    url: one(
      html,
      /<link\s+rel="canonical"\s+href="([^"]+)"/,
      `${file} link[rel=canonical]`
    ),
    description: one(
      html,
      /<meta\s+name="description"\s+content="([\s\S]*?)"/,
      `${file} meta[name=description]`
    ),
  };
}

/* The skills list from the Person JSON-LD in index.html. It is the one
   place the page states its skills as a flat list rather than spread
   through prose and chips, which is the shape an agent matching a
   candidate against a brief actually wants. Parsed as JSON rather than
   matched with a regex: the block is real JSON, and JSON.parse fails
   loudly on exactly the edits that would make a regex quietly wrong.
   Its own comment in index.html already requires every value in it to
   be stated in the visible page, so this adds nothing the page does not
   say. */
function skills(html) {
  const raw = one(
    html,
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    'JSON-LD <script>'
  );
  const person = JSON.parse(raw)['@graph']?.find(
    (n) => n['@type'] === 'Person'
  );
  const list = person?.hasOccupation?.skills;
  if (!list)
    throw new Error('llms.txt: no Person.hasOccupation.skills in the JSON-LD');
  return list;
}

/* Exported so the guard rails above can actually be exercised — see the
   drift check in the repo README. Takes the HTML, returns the Markdown;
   no Vite. The only files it reads are the three standalone pages in
   public/, via page() above. */
export function renderMarkdown(html) {
  const title = one(html, /<title>([\s\S]*?)<\/title>/, '<title>');
  const description = one(
    html,
    /<meta\s+name="description"\s+content="([\s\S]*?)"/,
    'meta[name=description]'
  );
  const heroSub = one(
    html,
    /class="hero__sub"[^>]*>([\s\S]*?)<\/p>/,
    '.hero__sub'
  );
  const aboutText = all(
    html,
    /<div class="about__text"[^>]*>([\s\S]*?)<\/div>/g,
    '.about__text'
  );

  const stepHeads = all(
    html,
    /class="step-timeline__content-h">([\s\S]*?)<\/h3>/g,
    '.step-timeline__content-h',
    { min: 2 }
  );
  const stepBodies = all(
    html,
    /class="step-timeline__p">([\s\S]*?)<\/p>/g,
    '.step-timeline__p',
    { min: 2 }
  );
  if (stepHeads.length !== stepBodies.length) {
    throw new Error(
      `llms.txt: timeline headings (${stepHeads.length}) and paragraphs (${stepBodies.length}) are out of step`
    );
  }

  const roles = blocks(html, '<li class="work-card"').map((b) => ({
    company: one(
      b,
      /class="work-card__company">([\s\S]*?)<\/h3>/,
      '.work-card__company'
    ),
    role: one(b, /class="work-card__role">([\s\S]*?)<\/p>/, '.work-card__role'),
    years: one(
      b,
      /class="work-card__years[^"]*">([\s\S]*?)<\/p>/,
      '.work-card__years'
    ),
    points: all(b, /<li>([\s\S]*?)<\/li>/g, '.work-card__points > li'),
    chips: [...b.matchAll(/class="chip">([\s\S]*?)<\/li>/g)].map((m) =>
      text(m[1])
    ),
  }));
  if (roles.length < 1) throw new Error('llms.txt: no .work-card blocks found');

  /* The freelance grid is the one section not scraped out of the page:
     index.html holds a placeholder, and build/projects.js renders the
     cards from src/data/projects.js. Reading the same array here is
     both simpler than the scrape it replaced and stricter — the data is
     already validated by that plugin, so there is no selector to rot. */
  if (PROJECTS.length < 1)
    throw new Error('llms.txt: src/data/projects.js is empty');

  const email = one(html, /data-clip="([^"]+)"/, '[data-clip] (email)');
  const linkedin = one(
    html,
    /href="(https:\/\/www\.linkedin\.com\/[^"]+)"/,
    'LinkedIn URL'
  );
  const github = one(
    html,
    /href="(https:\/\/github\.com\/[^"]+)"/,
    'GitHub URL'
  );

  const cv = page('cv.html');
  if (cv.url !== CV)
    throw new Error(`llms.txt: cv.html canonical is ${cv.url}, expected ${CV}`);
  /* Accessibility and privacy go under "## Optional" at the end. In the
     llms.txt proposal that heading marks links an agent may skip when
     it is short on context: both pages are about the site, not about
     Roy, so nobody sizing up a candidate needs them first. */
  const optional = [page('accessibility.html'), page('privacy.html')];

  const out = [];
  out.push(`# ${title}`, '');
  out.push(`> ${description}`, '');
  out.push(heroSub, '');
  out.push(`- Canonical page: ${SITE}`);
  out.push(`- [${cv.title}](${cv.url}): ${cv.description}`);
  out.push(`- Skills: ${skills(html)}`);
  out.push(
    `- Search this site: GET ${SEARCH} — returns matching passages as Markdown`
  );
  out.push('');

  out.push('## About', '');
  for (const p of aboutText) out.push(p, '');
  for (let i = 0; i < stepHeads.length; i++) {
    out.push(`### ${stepHeads[i]}`, '', stepBodies[i], '');
  }

  out.push('## Career', '');
  for (const r of roles) {
    out.push(`### ${r.company} — ${r.role} (${r.years})`, '');
    for (const p of r.points) out.push(`- ${p}`);
    out.push('');
    if (r.chips.length) out.push(`Tools: ${r.chips.join(', ')}`, '');
  }

  out.push('## Selected freelance work', '');
  for (const p of PROJECTS) out.push(`- [${p.name}](${p.href}) — ${p.meta}`);
  out.push('');

  out.push('## Contact', '');
  out.push(`- Email: ${email}`);
  out.push(`- LinkedIn: ${linkedin}`);
  out.push(`- GitHub: ${github}`);
  out.push('');

  out.push('## Optional', '');
  for (const p of optional)
    out.push(`- [${p.title}](${p.url}): ${p.description}`);
  out.push('');

  return out.join('\n');
}

export default function llmsTxt() {
  let root;
  return {
    name: 'royeyal-llms-txt',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      root = config.root;
    },
    writeBundle(options) {
      const html = readFileSync(resolve(root, 'index.html'), 'utf8');
      const md = renderMarkdown(html);
      writeFileSync(resolve(options.dir, 'llms.txt'), md, 'utf8');
      this.info?.(`llms.txt: ${md.split('\n').length} lines`);
    },
  };
}
