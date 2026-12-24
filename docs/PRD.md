# CaseProof – Product Requirements Document (PRD)

Dec 24, 2026 · @Pasta · Vibecoding for UX Designers, THI, WS26/27

## Overview

CaseProof is a web app that helps UX students and junior designers turn scattered project material into an honest portfolio case study. Version 1 delivers one working flow for the course demo on 25 January 2027: upload images and text, answer an AI interview, review a structured draft with evidence links and gap flags, and export it as a web page or Markdown.

**Core principle:** AI suggests, the designer decides. No source, no claim.

**v1 decisions:** uploads are images and pasted text only · no login, projects are saved in the browser · export is a web page plus Markdown.

## Problem and goals

Designers are judged by their case studies, but their material sits across FigJam, Figma, Behance, screenshots and notes. Writing the story takes days, so most projects never get documented. AI chatbots make it fast but fill gaps with invented research, metrics and decisions.

**Goals for v1**

1. A designer can go from raw material to a structured case study draft in one sitting.
2. Every claim in the draft is either linked to the designer’s own material or flagged as unsupported.
3. The tool never invents research, numbers, quotes or decisions.
4. The flow is simple enough to demo end to end in under 5 minutes.

**Non-goals for v1**

- Visual portfolio design or page templates
- Hosting the finished case study online
- Collaboration, sharing or team accounts
- Reading Figma or FigJam files directly

## Users and scenario

| User | Who | What they need |
| --- | --- | --- |
| Primary | UX master’s students | Turn semester projects into case studies before internship and working-student applications |
| Secondary | Junior designers (0–3 years) | Update their portfolio between jobs or for a promotion |

**Scenario (illustrative persona):** Lena has four days until an internship deadline. Her project lives in one FigJam board and 20 screenshots. A chatbot writes her a case study with test results she never had. In CaseProof she uploads her screenshots and notes, answers 8 questions, and gets an honest draft in one evening, with two flags showing what evidence is missing.

**Job to be done:** When I finish a design project, I want to turn my messy material into a clear, honest case study, so I can show my process to hiring teams without making anything up.

## Scope

| Feature | v1 | Notes |
| --- | --- | --- |
| Create a project (name, role, timeframe) | Must |  |
| Upload images (PNG, JPG) | Must | Max 20 files, 5 MB each |
| Paste text notes | Must | Each note becomes one piece of material |
| AI interview, one question at a time | Must | 8–10 questions, skippable |
| Draft in six sections | Must | Context, Problem, Process, Key decisions, Outcome, Reflection |
| Evidence links on each section | Must | Shows which material backs it |
| Gap flags with suggested fixes | Must | Add evidence, rephrase, or answer more |
| Edit the draft by hand | Must | Plain text editing per section |
| Export as web page and Markdown | Must | Download only |
| Save projects in the browser | Must | No login |
| PDF upload, Figma or FigJam links | Later |  |
| Portfolio templates and themes | Later |  |
| Export to Framer or PDF | Later |  |
| Accounts and cloud saving | Later |  |
| Team collaboration | Out of scope |  |

## User flow

One linear flow from start to finish; the user can step back at any point.

1. **Create project** – name, role and timeframe.
2. **Upload material** – drop images, paste text notes.
3. **AI interview** – answer 8–10 questions, one at a time, or skip.
4. **Review and fix flags** – edit sections, add evidence, rephrase unsupported claims.
5. **Export** – preview, then download as web page or Markdown.

## Screens and functional requirements

### Screen 0 · Projects (home)

- **R0.1** Lists saved projects with name and last edited date.
- **R0.2** “New project” asks for project name, the designer’s role and timeframe. All three are required.
- **R0.3** A project can be opened or deleted. Delete asks for confirmation.

### Screen A · Upload material

- **RA.1** One drop zone accepts PNG and JPG images (max 20 files, 5 MB each) and pasted text.
- **RA.2** Each item appears as a tile with a thumbnail or first line, and an editable name.
- **RA.3** The user can add a one-line caption to each item (“usability test notes, round 2”).
- **RA.4** “Start interview” is enabled once there is at least one item.

*Done when:* a user can add 5 images and 2 notes, rename one, and remove one.

### Screen B · AI interview

- **RB.1** Shows one question at a time, with progress (“Question 3 of 8”).
- **RB.2** When a question is about a specific item, that item is shown beside it.
- **RB.3** Every question can be skipped with “I don’t know”. Skipped answers are never filled in by the AI.
- **RB.4** The user can go back and change earlier answers.

*Done when:* the interview covers all six sections and ends with a “Build my draft” button.

### Screen C · Draft editor with evidence check

- **RC.1** Left: the six sections. Middle: the selected section’s text. Right: the evidence check panel.
- **RC.2** Under each section, chips show which material items back it.
- **RC.3** Claims without a source are highlighted in yellow with a “no source” label.
- **RC.4** Each flag offers fixes: *Add evidence* (link an item), *Rephrase* (AI softens the claim), *Answer more* (follow-up questions).
- **RC.5** The user can edit any text by hand. Edited text is re-checked for evidence.

*Done when:* a draft with one unsupported claim shows one flag, and fixing it removes the flag.

### Screen D · Export

- **RD.1** Shows a preview of the finished case study.
- **RD.2** “Web page” downloads one HTML file with images included. “Markdown” downloads a .md file plus images.
- **RD.3** If flags are still open, the user sees how many before exporting, but can still export.

*Done when:* both downloads open correctly on another computer.

## AI behaviour and rules

The AI has three jobs. Each is a separate prompt with its own input and output, so it can be tested and improved on its own.

| Job | Input | Output |
| --- | --- | --- |
| Interviewer | Project info, material items with captions, answers so far | The next question, which section it serves, and which item it refers to (if any) |
| Drafter | Project info, all answers, material list | Six sections of text, each sentence tagged with the item IDs or answer IDs it comes from |
| Evidence checker | One section’s text plus its tags | A list of claims, each marked *supported* (with sources) or *unsupported* (with a suggested fix) |

**Guardrails, in every prompt**

- Use only facts from the designer’s answers and material. Never invent research, users, numbers, quotes, results or decisions.
- If a section has no information, write a short placeholder (“\[Describe how you tested this\]”), never filler text.
- Ask plain, short questions, one at a time. No jargon.
- When rephrasing an unsupported claim, make it weaker and more honest (“we expected” instead of “we proved”), never stronger.
- Write in the designer’s first person and keep their wording where possible.
- Return structured JSON so the app can show sources and flags.

## Data model and storage

Everything is saved in the browser (IndexedDB), so there is no login and no server database. Images are stored as files in the browser too.

| Object | Main fields |
| --- | --- |
| Project | id, name, role, timeframe, createdAt, updatedAt |
| Material item | id, projectId, type (image or text), name, caption, content or file |
| Answer | id, projectId, question, sectionKey, materialId (optional), text, skipped |
| Section | projectId, key (one of the six), text, sourceIds |
| Flag | id, sectionKey, claimText, suggestion, status (open or fixed) |

Risk to state in the demo: clearing the browser deletes projects. Export is the backup.

## Tech stack and architecture

A single Next.js web app: the screens run in the browser, and one small server route talks to the Claude API so the API key is never exposed.

| Part | Choice | Why |
| --- | --- | --- |
| Build tool | Claude Code | Vibe coding from this PRD |
| App | Next.js (React) + Tailwind CSS | One project for screens and the API route |
| AI | Claude API, called from one server route | Keeps the API key secret |
| Storage | IndexedDB in the browser | No login or database needed |
| Code | GitHub repo | Required for submission |
| Hosting | Vercel | Free tier, deploys from GitHub |

The API key lives in Vercel’s environment settings, never in the code or the repo.

## Success metrics and testing plan

v1 succeeds if 3–5 classmates can each turn one of their own projects into a draft without help, and trust what it says.

| Measure | Target |
| --- | --- |
| Completes upload → export without help | 4 of 5 testers |
| Time to a first draft | under 30 minutes |
| Invented facts found in drafts | 0 |
| Testers who say the flags were useful | 4 of 5 |

**Test session (about 30 minutes each):** the tester brings one real project, uses CaseProof while thinking aloud, then answers three questions: What was confusing? Did anything feel made up? Would you use this before your next application? Notes, quotes and screenshots go into the build log.

## Risks and open questions

| Risk | Fallback |
| --- | --- |
| The AI still invents details | Stricter prompts, plus the evidence checker runs on every section before display |
| Claude API costs during testing | Use a cheaper model for the interview, set a spending limit |
| Image understanding is weak for wireframes | Rely on the user’s captions; the AI asks about an image instead of describing it |
| Building takes longer than planned | Cut “Rephrase” and keep “Add evidence” only; Markdown export before web page |
| Browser storage gets cleared | Remind users to export; mention in the demo |

**Open questions**

- [ ] Does the professor’s scope feedback change any must-haves?
- [ ] Which Claude model gives good enough results at a low cost?
- [ ] Should the interview be fixed questions plus AI follow-ups, or fully AI-generated?

## Milestones and build log

*Chart: The final package lands on 25 January, after a week of user testing (build plan · 5 phases, final submission 25 Jan)*

CaseProof build plan by week, Dec 2026 to Jan 2027\
PRD and setup\
Build core flow\
Test with classmates\
Improve and write up\
Video and submit\
Final submission

The build gets two weeks; testing gets its own week so there is time to fix what classmates find.

**Build log** – one row per working session, newest first. This is the evidence for the reflection report and the portfolio case study, so add a screenshot whenever something changes.

| Date | What I did | What went wrong or surprised me | Decision or change |
| --- | --- | --- | --- |
| 24 Dec 2026 | Wrote this PRD |  | v1: images and text only, no login, web page and Markdown export |
| 23 Dec 2026 | Concept deck submitted (Milestone 2) |  | Restyled to a minimal look with low-fi wireframes |
| 17 Dec 2026 | Idea pitched to the professor (Milestone 1) |  | Chose the evidence-first case study builder |
