# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

Documentation site for **phxagents**, deployed at [phxagents.dev](https://phxagents.dev). Claude Code receives the full canonical plugin; Amp, Codex, Pi, and OpenCode receive generated skill distributions. Built with **Astro 7 using native, hand-written layouts** (Starlight was dropped in commit `c58b6dd` in favor of a custom design + catalog + client search). Hosted on Cloudflare Pages.

**This repo contains no plugin source.** The plugin lives in [`oliver-kriska/claude-elixir-phoenix`](https://github.com/oliver-kriska/claude-elixir-phoenix) and is consumed at build time via `./plugin-source/`. That directory is gitignored — it is either a local symlink (dev) or a full clone (CI). Full history is required to derive honest per-file `dateModified` values.

## Common commands

```bash
# Local dev (requires plugin-source symlink — see below)
npm run dev:link                                 # symlink ../elixir-live-claude-engineer → ./plugin-source
sh scripts/dev-link.sh /path/to/plugin-repo      # or pass an explicit path
npm run dev                                      # http://localhost:4321

# Builds
npm run build:local                              # build without re-cloning (uses existing symlink/clone)
npm run build                                    # CI build: clones plugin-source first, then astro build
npm run preview                                  # serve dist/ locally
```

Node 22 LTS, at least 22.23.4 (Astro 7.4.2's minimum, the October 2026 security release), is required (pinned in `.nvmrc`, `.tool-versions`, and `package.json` engines). On Node 23+ install with `npm ci --ignore-scripts` because `sharp` doesn't yet ship prebuilds.

There is no test suite, linter, or formatter wired up. Verification is `npm run build:local` succeeding, which gates on `astro check` (TypeScript/Astro diagnostics, zero errors required) before building and runs the research and hook parity checks after. `npm run check` runs the type check on its own. `tsconfig.json` excludes `plugin-source` — the plugin repo's own TypeScript is checked in its own repo, and scanning it here buries this site's diagnostics under ~40 errors that cannot be fixed from this side. That script clears the content-layer cache (see "Rendered Markdown is cached locally" below), runs `astro check`, then `astro build`, then `scripts/verify-research-parity.mjs` (fails the build if a research report's HTML page and its `.md` twin disagree on any figure), then `scripts/verify-hooks-parity.mjs` (fails the build if `HOOKS.md`'s stated hook/event counts disagree with the scripts on disk and `hooks.json`, if a script is unregistered, or if an upstream hook deep dive has no site route), then `scripts/verify-plugins-parity.mjs` (fails the build if a marketplace plugin is missing from `/plugins/`, if an add-on skill or agent on disk lacks its page, `.md` twin, OG card, catalog card, search entry or `llms.txt` line, or if `/llms-full.txt` carries a repository-relative link).

## Architecture: zero-manual-update derivation

The single most important fact about this codebase: **every count, version, list, and page on the site is derived at build time from `./plugin-source/`.** Do not hand-edit anything that mirrors plugin content.

### Build-time data flow

```
plugin-source/plugins/elixir-phoenix/
├── .claude-plugin/plugin.json        → src/data/stats.ts → version, description, keywords
├── skills/<name>/SKILL.md            → src/content.config.ts (skills collection) → /skills/<name>/ + /skills/<name>.md
├── skills/<name>/references/*.md     → src/content.config.ts (references collection) → counted only, no route
└── agents/*.md                       → src/content.config.ts (agents collection) → /agents/<slug>/ + /agents/<slug>.md

plugin-source/docs/{amp,codex,pi,opencode}.md → upstreamDocs collection → /install/<runtime>/
plugin-source/docs/runtime-support.md          → upstreamDocs collection → /compatibility/
plugin-source/HOOKS.md                         → hookDocs collection    → /hooks/
plugin-source/plugins/elixir-phoenix/hooks/docs/*.md  → hookDocs        → /hooks/<group>/
plugin-source/plugins/elixir-phoenix/hooks/README.md  → hookDocs        → /hooks/contributing/
plugin-source/plugins/elixir-phoenix/hooks/scripts/   → src/data/stats.ts → hook count
plugin-source/plugins/elixir-phoenix/hooks/hooks.json → src/data/stats.ts → lifecycle-event count
plugin-source/scripts/port_lib/skill_transforms.py → src/lib/skillNames.ts → Claude and generated command names
plugin-source/CLAUDE.md               → src/data/stats.ts → Iron Laws count (regex on "## Iron Laws Enforcement")

plugin-source/.claude-plugin/marketplace.json + plugins/*/.claude-plugin/plugin.json
                                      → src/lib/plugins.ts → /plugins/, catalog plugin filter, install commands
plugin-source/plugins/{rewrite,catchup}/README.md          → pluginReadmes → /plugins/<id>/
plugin-source/plugins/{rewrite,catchup}/skills/*/SKILL.md  → pluginSkills  → /plugins/<id>/skills/<slug>/ (+ .md)
plugin-source/plugins/{rewrite,catchup}/agents/*.md        → pluginAgents  → /plugins/<id>/agents/<slug>/ (+ .md)

skills + agents + upstreamDocs + hookDocs + research → /llms-full.txt
skills + agents + src/data/pages.ts       → /llms.txt

src/data/research/<slug>.md           → src/data/research.ts → /research/<slug>.md + /llms-full.txt + /llms.txt + /search.json
```

Key files:

- `src/content.config.ts` — defines **eight** Astro Content Collections (`skills`, `agents`, `references`, `upstreamDocs`, `hookDocs`, and for the add-on plugins `pluginSkills`, `pluginAgents`, `pluginReadmes`, whose globs come from `src/lib/plugins.ts`). The first three are rooted at `./plugin-source/plugins/elixir-phoenix/`; `upstreamDocs` loads the canonical runtime Markdown from `./plugin-source/docs/`; `hookDocs` loads the hook documentation, which is scattered across the plugin repo (root `HOOKS.md`, the hooks `README.md`, and `hooks/docs/*.md`) and so uses a custom `generateId` driven by `src/lib/hookDocs.ts`. Schemas use `.loose()` (Zod 4's `.passthrough()`) because plugin frontmatter evolves independently. `references` is loaded for counts only; it has no public route.
- `src/lib/plugins.ts` — the marketplace registry. Reads `marketplace.json` and every `plugin.json` for ids, versions, descriptions, dependencies and counts; `PLUGIN_META` adds only what upstream has no field for (role: `core`/`namespace`/`addon`, status, runtimes, docs URL, whether the plugin gets a README page and catalog entries, and whether its commands are `/plugin:skill` or bare). A marketplace plugin with no `PLUGIN_META` entry fails the build. `ecto` and `lv` are `namespace` plugins: their commands already appear as phx skills mapped by `skillNames.ts`, so they get no catalog entries of their own.
- `src/lib/addonEntries.ts` — normalizes the `pluginSkills`/`pluginAgents` collections (display name, URL, Markdown URL, source path) for the detail routes, catalog, `/search.json`, `/llms.txt`, `/llms-full.txt` and OG cards. Add-on collection IDs are `<plugin id>/<slug>` and their routes live under `/plugins/<id>/` because add-on slugs collide with phx ones (`rewrite`'s `verify`). phx keeps `/skills/` and `/agents/`.
- `src/lib/upstreamLinks.mjs` — the map from upstream relative links to site routes, shared by the `rehypeUpstreamDocLinks` HTML pass and the `/llms-full.txt` rebasing.
- `src/lib/skillNames.ts` — reads upstream `CANONICAL_PORTABLE_NAMES` at build time. v3 frontmatter names contain only final command segments, so the site must derive `/phx:*`, `/ecto:*`, `/lv:*`, and generated hyphenated names from this map rather than from `name:` prefixes.
- `src/lib/docsNav.ts` — runs at build time (filesystem reads via `process.cwd()`, not Astro APIs) to build the Skills/Agents sidebar nav. Skills group by the command identities from `skillNames.ts`; agents group by model tier (opus = Orchestrators, sonnet = Specialists, haiku = Mechanical).
- `src/lib/hookDocs.ts` — the registry mapping each upstream hook document to its public route, nav label, SEO title/description and lifecycle events. One source for the `hookDocs` collection IDs, the `/hooks/` routes, the sidebar, `/search.json`, `/llms.txt`, `/llms-full.txt` and the OG cards. Adding an upstream deep dive means adding an entry here **and** to `HOOK_GROUPS` in `src/lib/upstreamLinks.mjs`; the hook parity check fails the build until both exist.
- `src/lib/sourceDates.ts` — derives `dateModified` from each plugin source file's last Git commit. `scripts/clone-source.sh` must retain full plugin history; a shallow clone without a frontmatter fallback fails rather than publishing fake freshness.
- `src/lib/og.ts` — build-time Open Graph card generator. `satori` lays out a flexbox tree with embedded Inter (prose) and JetBrains Mono (commands, identifiers, counts, paths) and emits SVG; `sharp` rasterizes it to PNG (no system-font dependency). Cards follow DESIGN.md in the light theme: the real brand mark, kind color only on the badge, no decoration. satori needs static fonts (hence the `@fontsource/inter` devDependency alongside the site's variable Inter) and understands only a CSS subset (hex/rgb, no oklch), so the palette is the hardcoded hex of the light-theme tokens.
- `src/data/stats.ts` — same `process.cwd()` filesystem-read pattern; exposes `{ skills, agents, references, ironLaws, hooks, hookEvents, version, description, keywords }` to pages via import.
- `src/data/research.ts` — site-owned long-form reports. Unlike everything above these are **not** plugin-derived: the prose lives in `src/data/research/<slug>.md` and that Markdown is the artifact, served verbatim at `/research/<slug>.md` and embedded in `/llms-full.txt`. The matching `.astro` page is the presentation layer over the same figures; `scripts/verify-research-parity.mjs` fails the build if the two disagree.
- `src/data/release.ts` — fetches the latest GitHub release **and** stargazer count at build time; uses `GITHUB_TOKEN` env var if set (CI does this) to avoid rate limits. Results are memoized per build.

### Routes (all under `src/pages/`)

- Narrative pages are **`.astro` files**, not MDX: `index.astro`, `install.astro`, `iron-laws.astro`, `catalog.astro`, `tidewave-mcp.astro`, `research/index.astro`, `research/elixir-retrieval-gap.astro`, `404.astro`. (`iron-laws.astro` uses `marked` to render some inline markdown.)
- The changelog is split by major version: `src/lib/changelog.ts` parses upstream `CHANGELOG.md` (Keep a Changelog, one `## [x.y.z] - date` section per release). `changelog/index.astro` shows the current major plus Unreleased, and `changelog/[major].astro` emits one archive per earlier major at `/changelog/v<n>/`. Both render through `src/components/ChangelogPage.astro`. Release headings are `<h2 id="v<version>">`, so a single release can be linked. The archives' sidebar entries, search/`llms.txt` lines and OG cards are generated from the same module, so a new major needs no edit here.
- `src/pages/install/[runtime].astro` and `src/pages/compatibility.astro` render canonical upstream Markdown through `UpstreamDocPage.astro`. Astro redirects the legacy `/amp/` URL to `/install/amp/`.
- `src/pages/skills/[...slug].astro` and `src/pages/agents/[...slug].astro` — dynamic routes that render plugin markdown via `getCollection()` + `render()`, with prev/next nav. The skill route strips a trailing `/SKILL` segment from the collection ID (`pattern: '*/SKILL.md'` produces IDs like `oban/SKILL`).
- `src/pages/skills/[slug].md.ts` and `src/pages/agents/[slug].md.ts` — additive raw-Markdown twins built from each collection entry's retained `body`.
- `src/pages/plugins/index.astro` — the `/plugins/` overview of every marketplace plugin, rendered from `getPlugins()`. `src/pages/plugins/[plugin]/index.astro` renders each add-on's upstream README through `UpstreamDocPage.astro` (`collection="pluginReadmes"`) with a derived facts strip and command/agent index in the intro slot; `[plugin]/skills/[slug].astro`, `[plugin]/agents/[slug].astro` and their `.md.ts` twins reuse `DocsLayout.astro` through its `addon` prop (plugin breadcrumb, Claude-Code-only invocation, add-on URLs). `/catalog/` lists all plugins' entries with a Plugin filter (`?plugin=<id>`).
- `src/pages/llms.txt.ts` and `src/pages/llms-full.txt.ts` — generated LLM discovery index and concatenated full export. The full export deliberately excludes per-skill reference appendices; it carries skills, agents, upstream runtime docs and research report bodies (~530 KB).
- `src/pages/hooks/index.astro` and `src/pages/hooks/[slug].astro` — the hook documentation section. Both render upstream Markdown through `UpstreamDocPage.astro` (which now takes `collection`, `sourcePath` and `active` props so it can serve either upstream collection). The overview owns `/hooks/`; the six group deep dives and the contributor guide come from `hookDocPages`.
- `src/pages/research/index.astro` — the section index at `/research/`, derived from `researchReports` (a new report appears with no edit here). Each card's heading is the report's own Markdown H1, read at build time by `readHeadline()` rather than stored as a fourth title variant.
- `src/pages/research/[slug].md.ts` — the raw-Markdown twin for each research report, the site-owned counterpart to the skill/agent `.md` routes.
- `src/pages/og/[...slug].png.ts` — build-time endpoint emitting one OG PNG per page at `/og/<slug>.png` (home → `og/home.png`, `/skills/plan/` → `og/skills/plan.png`). `Default.astro` derives each page's `og:image` URL from its pathname; `default` is the fallback.
- `src/pages/search.json.ts` — emits `/search.json`, a flat index of every skill/agent (type, name, desc, url, group). This is the search backend (Pagefind was removed with Starlight). Its page entries are shared with `/llms.txt` through `src/data/pages.ts`, which appends one entry per research report so the nav label, search entry and `llms.txt` line cannot drift.

### Layouts & shared client behavior

- `src/layouts/Default.astro` — base HTML shell for every page: `<head>` SEO meta, self-referential canonical, OG/Twitter tags, JSON-LD (`Organization` + `WebSite`), the inline **Plausible** snippet, and the footer. (Plausible moved here from `astro.config.mjs` when Starlight was dropped.)
- `src/layouts/DocPage.astro` — wrapper for narrative doc pages (sidebar + content).
- `src/components/DocsLayout.astro` — wrapper for skill/agent **detail** pages (sidebar + content + prev/next). Carries the CSS counterpart to the heading-shift rehype plugin.
- `src/scripts/site.js` — shared client behavior: theme toggle, the search palette (fetches `/search.json`), the `/` keybinding that opens search, mobile menu, GitHub star count, and code copy buttons.

### What is safe to hand-edit

- `src/styles/global.css` — design tokens (teal accent, Inter/JetBrains Mono fonts, hero gradient, cards)
- `src/assets/logo.svg`, `src/assets/houston.webp`, `public/favicon.svg` — brand assets
- `astro.config.mjs` — `site`, the `sitemap()` integration, `markdown.processor` (`unified()` from `@astrojs/markdown-remark`) carrying the `rehypeShiftHeadings` plugin (one-`<h1>`-per-page), `compressHTML: true` (restores v6 inline-whitespace collapsing — Astro 7's Rust compiler defaults to `'jsx'`, which strips newline-only whitespace between inline elements and would glue words like `dedicated<a>…`), and Shiki `langAlias` for `heex`/`eex`/`sface` (aliased to `html`)
- The narrative `.astro` pages' prose (`index`, `install`, `iron-laws`, `changelog/*`, `catalog`, `tidewave-mcp`, and the site-owned comparison framing in `compatibility`). The Iron Laws *count*, version, and skill/agent *lists* on them are still derived via the `stats`/`getCollection` imports — only the surrounding copy is editable. Runtime guide and compatibility matrix bodies remain upstream-owned Markdown.
- Footer text and the Plausible tag live in `src/layouts/Default.astro`.
- Page metadata in `src/lib/hookDocs.ts` (nav label, `<h1>`/SEO title, description, lifecycle-event badges) and the site-owned intro slots in `src/pages/hooks/index.astro` and `hooks/[slug].astro`. The hook *bodies* are upstream-owned — the plugin's own CLAUDE.md requires `HOOKS.md` and the group docs to move with every hook change, so fix wrong prose in the plugin repo, not here.
- Report metadata in `src/data/research.ts` drives the index card, nav label, search entry, `llms.txt` line and OG card at once — `title`, `sample` and `heroStats` are read by both the report page and its Open Graph image, so a shared preview cannot quote a figure the page has dropped.
- `src/data/research/<slug>.md` and the matching `src/pages/research/<slug>.astro` — **edit both together**; the build's parity check rejects a change made to only one. Report metadata (nav label, `<title>`, description, date) lives once in `src/data/research.ts`.
- `public/skills/index.html` and `public/agents/index.html` — static meta-refresh **redirect stubs** to `/catalog/?type=skill|agent`, carrying `noindex`. These are the `/skills/` and `/agents/` landing URLs.

If you find yourself editing anything else by hand, you are probably duplicating plugin-repo content — change it there instead.

## Deployment

Cloudflare Pages, deployed via `cloudflare/wrangler-action@v3` (direct upload, **no Git connection on the CF side** — the GitHub Action is the only deploy path).

- `.github/workflows/deploy.yml` — runs on push to `main`, on `repository_dispatch` event `plugin-content-changed` (fired by the plugin repo when its content changes), and on manual `workflow_dispatch`. Always uses `wranglerVersion: '4'` (pinned because v3 had a different command surface).
- `.github/workflows/daily-rebuild.yml` — cron `0 6 * * *` UTC daily, refreshes the latest-release/star widgets and other time-sensitive data without requiring a commit.

For a release, publish the plugin tag and GitHub Release before deploying the matching site update. The site manifest version can lead the latest public release while work is staged; release-first ordering prevents marketplace install commands from lagging the version described on the site.

Required GitHub secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. Custom domain `phxagents.dev` is wired via Cloudflare Pages → Custom domains (CNAME → `phxagents-site.pages.dev`, proxied). DNS records on the `phxagents.dev` zone require `Zone:DNS:Edit` on the API token if managing via API.

Build command on CF and in CI is `npm run build:local` after `sh scripts/clone-source.sh` runs separately. Do not switch CI to `npm run build` — that script is for non-CI environments where the workflow doesn't already clone the plugin source.

Full deployment details: `docs/cloudflare-setup.md`.

## Conventions specific to this site

- **One `<h1>` per page** — `rehypeShiftHeadings` in `astro.config.mjs` (wired through `markdown.processor: unified({ rehypePlugins: [...] })` under Astro 7) demotes every in-content heading by one level (h1→h2 … h6 stays) so the layout's title is the only `<h1>`. It runs on the rehype HTML AST, so `#` inside fenced code blocks is untouched; the companion CSS in `DocsLayout.astro` is shifted by the same +1, leaving rendering unchanged.
- **Upstream link rewriting** — upstream Markdown links to sibling documents by relative path, which 404s once published here. `rehypeUpstreamDocLinks` in `astro.config.mjs` maps every spelling of each target to its site route, using the map in `src/lib/upstreamLinks.mjs`; `/llms-full.txt` runs the same map through `rebaseMarkdownLinks` (fences and code spans untouched) and sends every other relative link to the file on GitHub, so the text export carries no repo-relative links. Hook group docs are reachable from three depths (repo-root `HOOKS.md`, the hooks `README.md`, and each other), so each spelling is listed explicitly rather than resolved positionally.
- **Rendered Markdown is cached locally** — the content layer stores each entry's rendered HTML by *file* digest in `.astro/data-store.json` and `node_modules/.astro/data-store.json` (the second is the one `astro build` reads). A change to a remark/rehype plugin or Shiki transformer in `astro.config.mjs` (or to `src/lib/upstreamLinks.mjs`) changes no file digest, so a cached build keeps serving the old HTML. `build:local` therefore deletes both stores first; a bare `astro build` or `astro dev` does not, so clear them by hand before trusting either after such a change. CI installs fresh and is unaffected.
- **`compressHTML` and pre-formatted blocks** — `compressHTML: true` collapses a newline sitting *between two adjacent inline elements* into a single space. Inside a `white-space: pre-wrap` block that is not a `<pre>` (a hand-built terminal pane, say) that silently joins two lines. Keep each newline inside a text node or within a single element — never between `</span>` and the next `<span>`.
- **Sitemap `<lastmod>`** — `sitemapLastmod` in `astro.config.mjs` copies each page's JSON-LD `dateModified` from the built HTML, so the sitemap and the page can never disagree. Plugin-derived pages take it from `src/lib/sourceDates.ts` (`getPluginSourceDate`, or `getLatestPluginSourceDate` for a page built from several sources). Site pages that carry none pass `dateModified` to `Default`/`DocPage`. Pages whose content is mostly site-owned prose (home, `/install/`, `/tidewave-mcp/`) deliberately have none: CI checks this repo out shallow, and a build-time stamp would teach crawlers to ignore the field.
- **Per-page OG images** — generated at build by `satori` → `sharp` (`src/lib/og.ts` + `/og/[...slug].png.ts`). No runtime image service.
- **Heex/EEx/Surface code blocks** — Shiki doesn't bundle these. `astro.config.mjs` aliases `heex`/`eex`/`sface` to `html` (matches hexdocs.pm). Don't register a real grammar — the alias is fine.
- **Plausible analytics** — inline `<head>` script in `src/layouts/Default.astro`. Privacy-first, no cookies.
- **Search** — custom: the `/search.json` endpoint + the client palette in `src/scripts/site.js`. `/` opens the modal (no Pagefind).
- **LLM-readable outputs** — `/llms.txt` is a generated absolute-URL index; `/llms-full.txt` concatenates skills, agents, upstream runtime docs, and research reports; every skill, agent and research HTML page has an additive `.md` twin. Keep all of them collection-derived so removed upstream content cannot leave stale links.
- **Trailing slashes** — not configured (Astro default). Astro emits `dir/index.html`; Cloudflare Pages 308-redirects the no-slash variant to the trailing-slash URL.

## Research persistence

Per the user's global rule: any non-trivial research done in a session about this repo (design directions, comparisons, evaluations) goes in `.claude/research/YYYY-MM-DD-topic.md`. Do not put research in `output/`, `dist/`, or temp paths. The folder already exists.

## Design context

Strategic and visual design intent for this site is captured in `PRODUCT.md` (strategy) and `DESIGN.md` (visual system) at the repo root, maintained via the `/impeccable` skill.

- **Register: `brand`** — design IS the product. The landing/conversion surface leads; reference docs are secondary. Future design work should treat the marketing surfaces as the priority and avoid generic "just another docs site" defaults.
- **Personality:** Precise · Opinionated · Fast. **Specialist, not superlative** — win on Phoenix-specificity, never absolute hype. Never imply affiliation with Phoenix Framework or commercial `phoenix.new`.
- **Design principles:** (1) practice what you preach — the site's craft is the argument; (2) show the rules, don't assert them; (3) specialist, not superlative; (4) findable beats average; (5) derived, never duplicated.
- **Anti-references:** generic SaaS-cream landing; AI-slop hero tropes (gradient text, glassmorphism, hero-metric template, per-section uppercase eyebrows); playful/mascot-heavy.
- **Accessibility target:** WCAG 2.2 AA (both light and dark themes pass independently).

Read `PRODUCT.md` / `DESIGN.md` before any design-related change. Do not duplicate plugin content (see the derivation note above).
