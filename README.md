# CaseProof

**Evidence-first case studies for UX designers.**

CaseProof helps UX students and junior designers turn scattered project material (screenshots, notes, links) into an honest portfolio case study. An AI interviews the designer, drafts the story in six sections, links every claim to the designer's own material, and flags gaps instead of inventing them.

> AI suggests, the designer decides. No source, no claim.

Final project for *Vibecoding for UX Designers* (UXDM_VBC), Technische Hochschule Ingolstadt, WS26/27 – by Muhammad Mostafizur Rahman.

## Status

🚧 In development. Project setup is done; the core flow is next. See the [PRD](docs/PRD.md) for scope and plan.

## The flow (v1)

1. **Create project** – name, role, timeframe
2. **Upload material** – images and pasted text
3. **AI interview** – one question at a time, skippable
4. **Review and fix flags** – sources under every section, unsupported claims flagged
5. **Export** – web page or Markdown

## Tech stack

| Part | Choice |
| --- | --- |
| Built with | Claude Code (vibe coding) |
| App | Next.js (React, TypeScript) + Tailwind CSS |
| AI | Claude API, called from a server route |
| Storage | Browser (IndexedDB), no login |
| Hosting | Vercel |

## Run it locally

You need [Node.js](https://nodejs.org) (LTS version).

```bash
npm install
cp .env.local.example .env.local   # then add your Claude API key
npm run dev
```

Open http://localhost:3000.

## Docs

- [Product requirements (PRD)](docs/PRD.md)
