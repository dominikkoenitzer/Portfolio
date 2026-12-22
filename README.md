<div align="center">

# Dominik Könitzer, Portfolio

This code is public for viewing and reference only: using, copying, changing, sharing or selling it, in whole or in part, needs the copyright holder's written permission first, and its personal content, branding, designs, text and images may not be reused or redistributed.

**A fast, multilingual, SEO-obsessed personal portfolio for a Swiss software engineer.**

[![CI](https://github.com/dominikkoenitzer/Portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/dominikkoenitzer/Portfolio/actions/workflows/ci.yml)
[![License: All Rights Reserved](https://img.shields.io/badge/license-All%20Rights%20Reserved-red.svg)](./LICENSE)
[![Deployed on Vercel](https://img.shields.io/badge/deployed%20on-Vercel-000.svg?logo=vercel)](https://portfolio-izanagi.vercel.app)

[**Live → portfolio-izanagi.vercel.app**](https://portfolio-izanagi.vercel.app)

<img src="docs/screenshot.jpg" alt="The portfolio landing page: the hero headline under the WebGL aurora background." width="900">

</div>

---

A single-page portfolio built with React, TypeScript, and Vite. It's a personal
site, but engineered like a product: four languages, structured data and AI-SEO
throughout, a WebGL background, page transitions, and a live GitHub-contributions
widget.

## Features

- **Fast SPA.** React 19 and Vite, manually code-split, with the WebGL background lazy-loaded off the critical path.
- **Four languages.** English, German, French, Chinese, on hand-rolled i18n with no library.
- **Two themes, lifted from one illustration.** Light is dusty violet, sage and blush on a warm cream page; dark takes the same colours into the night. Both come from the reference art rather than a scale and are kept deliberately muted, with a slow WebGL aurora (React Bits' Aurora) in the theme's three colours drifting across the top. The site follows the system setting, remembers a choice made with the toggle, and picks the theme before the first paint.
- **SEO and AI-SEO treated as real work.** JSON-LD (Person / FAQ / Service), `llms.txt`, and per-page Open Graph cards.
- **Prerendered routes.** The build emits a real HTML document per route, twenty-four of them, each with its own title, description, canonical and OG image, so link unfurlers that don't run JavaScript still get the right preview.
- **Live GitHub contributions** widget, via a Vercel serverless function.
- **Accessible and responsive**, with reduced-motion-aware animation.

## Tech stack

| | |
| --- | --- |
| Framework | React 19 + TypeScript + Vite (SWC) |
| Styling | Tailwind CSS + shadcn/ui (Radix) |
| Animation | framer-motion + WebGL (`ogl`) |
| Data | `@tanstack/react-query` |
| Package manager | [bun](https://bun.sh) |
| Hosting | Vercel (deploys from `main`) |

## Quick start

Requires [bun](https://bun.sh).

```bash
bun install
bun run dev     # → http://localhost:1000
```

| Task | Command |
| --- | --- |
| Dev server (port **1000**) | `bun run dev` |
| Production build | `bun run build` |
| Preview the build | `bun run preview` |
| Typecheck | `bun run typecheck` |
| Lint | `bun run lint` |
| Unit tests | `bun run test` |
| Sitemap parity | `bun run check:sitemap` |
| JSON-LD validation | `bun run check:jsonld` |

> The GitHub-contributions widget reads a `GITHUB_TOKEN` from `.env.local`
> (server-side only, never bundled into the client). Without one it degrades
> gracefully. CI runs `typecheck`, `lint`, `test`, both SEO guards, `check:diag`
> and `build` on every push to `main`, every PR, on a schedule and when started
> by hand.

## Project structure

| Path | What |
| --- | --- |
| `src/pages/` | Route pages (default exports, lazy-loaded except Home) |
| `src/components/` | UI components (named exports via barrels) |
| `src/components/seo/` | `<SEO>` component → meta tags + JSON-LD |
| `src/lib/translations/` | Hand-rolled i18n, one module per language |
| `src/constants/projects/` | Project data, one module per project |
| `src/config/seo-data/` | FAQ and process copy (the FAQ feeds the structured data), project page titles and descriptions |
| `public/` | Static assets, `og/` social cards, `llms.txt`, `sitemap.xml` |
| `api/` | Vercel serverless functions (contact form, GitHub contributions, live test counts, latest Remnants release) |

## Contributing

It's a personal project, but bug reports, accessibility issues, and suggestions
are welcome; see [CONTRIBUTING.md](./CONTRIBUTING.md). For security reports, see
[SECURITY.md](./SECURITY.md).

## License

**All rights reserved.** The code is published for reference and learning. It,
along with the personal content and branding, is **not** licensed for reuse or
redistribution. See [LICENSE](./LICENSE).

## Author

**Dominik Könitzer**, software engineer in Zürich, Switzerland.

[portfolio-izanagi.vercel.app](https://portfolio-izanagi.vercel.app) · [CV](https://portfolio-izanagi.vercel.app/cv) · [@dominikkoenitzer](https://github.com/dominikkoenitzer) · [Contact](https://portfolio-izanagi.vercel.app/contact)
