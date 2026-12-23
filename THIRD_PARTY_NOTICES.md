# Third-party notices

## intelligent-ui-demo

- Source: https://github.com/Disdjj/intelligent-ui-demo
- Upstream revision: `33297b8629c82fa5b7cc15dcd157ce90821463f3`
- Copyright (c) 2026 DJJ. MIT license, retained in `vendor/LICENSE`.
- `vendor/compiler`, `vendor/renderer`, `vendor/worker.js`, and `vendor/dil.css` come from that project.
- Local additions include the Obsidian importer, sandbox packaging, math rendering, and SVG factories.
- Local compiler changes collect nested body declarations and preserve LaTeX inside layout elements as math primitives.
- This is an independent compatibility implementation, not OpenAI's official renderer.

## KaTeX

- Source: https://github.com/KaTeX/KaTeX
- MIT license. License copied into the release as `KATEX-LICENSE`; see also the installed package's LICENSE.
- The iframe bundle includes KaTeX code, CSS, and font assets for offline equations.

## esbuild and Obsidian API types

These are build-time dependencies. They are not embedded as application runtimes. Exact versions are recorded in `package-lock.json`.

## Lucide Static

- Source: https://github.com/lucide-icons/lucide
- Copyright (c) 2026 Lucide Icons and Contributors. ISC license, with MIT-licensed Feather-derived icons.
- The build bundles SVG paths for offline named icons. It includes the complete license text in the release's `THIRD_PARTY_NOTICES.md`.

## Acorn and noble-hashes

- [Acorn](https://github.com/acornjs/acorn) parses DIL JavaScript fragments for syntax validation. It is MIT licensed.
- [noble-hashes](https://github.com/paulmillr/noble-hashes) computes compatible SHA-256 identifiers for notes and widget state on desktop and mobile. It is MIT licensed.
- The release includes both license texts in `THIRD_PARTY_NOTICES.md`.

## ChatGPT Exporter userscript

- Source: https://github.com/pionxzh/chatgpt-exporter
- Copyright (c) 2022-Present Pionxzh. MIT license, retained in `userscripts/LICENSE`.
- `userscripts/chatgpt-obsidian-exporter.user.js` is an adapted standalone userscript.
