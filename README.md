# Vera

**Your design story, told true.**

**Try it live: [vera-pearl-six.vercel.app](https://vera-pearl-six.vercel.app)** (real AI by Google Gemini on the free tier: files you upload are sent to Google, so don't upload confidential work).

Vera turns a UX designer's own work into a portfolio case study. You drop your screens, PDFs, links and a few notes. Vera reads all of it, finds the facts, numbers, personas and process inside, and writes a case study page you can edit, redesign and share. Every sentence links back to the file it came from, and anything Vera can't prove is asked about instead of invented.

> No source, no claim. Vera writes from your work, never from imagination.

Final project for *Vibecoding for UX Designers* (UXDM_VBC), Technische Hochschule Ingolstadt, WS26/27, by Muhammad Mostafizur Rahman. The project started as **CaseProof**; the name and the flow changed during development (see the build log in the [PRD](docs/PRD.md)).

## How it works

1. **Drop your work.** Add up to 20 images (PNG/JPG) and PDFs, up to 5 links, and notes. A checklist of 10 topics (problem, users, research, competitors, process, decisions, testing, outcome, reflection…) helps you write better notes.
2. **Vera reads it.** Each file is read on its own: text and pages from PDFs, what each screen shows, the text of each web page. Then Vera puts it together: facts by topic, numbers, personas, competitors, your process, things worth fixing (like two different participant counts) and what's still missing. Every fact keeps its source, e.g. *M2 · page 4*.
3. **Vera writes the case study.** A complete page with a cover, numbered sections, your screens shown in device mockups and layouts (flow, before → after, zoom, grid), number cards and persona cards.
4. **Make it yours.**
   - **Edit on the page:** click any text to change it; add, move, hide or delete sections; swap screens; undo anything.
   - **Tell Vera more:** missing parts show up in place with quick answers, and Vera writes them from what you say.
   - **Ask Vera:** a chat that changes the page for you: "show the process as a flow", "rephrase my sentences", "add a section about accessibility".
   - **Design:** 6 full templates (Editorial, Minimal, Swiss, Bold, Soft, Dark studio), colour options, or ask Vera for a new style like "clean and modern, minimal".
   - **Recruiter check:** a score out of 100 against what recruiters look for, with one-click fixes.
5. **Share it** as a web page (one .html file), a PDF, or Markdown with images.

## Honesty rules

- Every sentence carries its sources. Sentences you write or edit are marked as yours.
- When Vera rewrites, it may only use your facts, existing sentences, or what you typed in the chat. A request like "say users loved it" is declined if nothing in your work says so.
- Missing parts are shown as questions, not filled with made-up text.
- Each AI job is its own prompt that returns JSON, so the app checks the answer before it changes anything.

## The AI jobs

| Job | What it does |
| --- | --- |
| Reader | Reads one file, screen or page and lists its facts with where they were found |
| Analyst | Merges all facts, finds numbers, personas, competitors, process, issues and gaps |
| Storyteller | Plans the case study: sections, headlines, which facts and screens go where |
| Gap writer | Writes a missing part from the designer's own answer |
| Ask Vera | Turns a chat request into safe page changes and design changes |

## Tech stack

| Part | Choice |
| --- | --- |
| Built with | Claude (vibe coding) |
| App | Next.js 16 (React 19, TypeScript) + Tailwind CSS 4 |
| AI | Google Gemini (free tier) or Claude API, called only from server routes |
| PDFs | pdf.js, read in the browser |
| Storage | The browser (IndexedDB). No login, no database |

## Run it locally

You need [Node.js](https://nodejs.org) (LTS version).

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### Add an AI key (optional)

Without a key, Vera runs in **practice mode**: it reads and writes with simple rules so you can try every screen. For real AI, create a file called `.env.local` in the project folder and put **one** key in it:

- **Gemini (free):** get a key at [aistudio.google.com](https://aistudio.google.com) and add `GEMINI_API_KEY=…`. Vera uses `gemini-flash-lite-latest`, the model with the most generous free limits. On the free tier Google may use what you send to improve its products, so don't upload confidential work.
- **Claude (paid):** add `ANTHROPIC_API_KEY=…` from [console.anthropic.com](https://console.anthropic.com). If both keys are there, Claude is used.

Restart `npm run dev` after changing `.env.local`. To check the AI is working, open http://localhost:3000/api/status?check=1.

Keys live only in `.env.local` (never committed) or in your hosting settings, never in the code.

## Project structure

```
src/app/new/                 Start screen: drop your work
src/app/project/[id]/        ReadStep (what Vera found) and StoryStep (the case study page)
src/app/api/                 Server routes, one per AI job (read, analyze, story, fill, assist) + read-link, status
src/components/story/        StoryPage: the case study renderer used in the app and in downloads
src/lib/ai/                  The AI jobs and the Gemini/Claude client
src/lib/style.ts             Templates, fonts and the readability checks for designs
src/lib/story.ts, assist.ts  Building the story, and applying Ask Vera's changes safely
```

## Docs

- [Product requirements (PRD) and build log](docs/PRD.md)
