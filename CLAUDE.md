@AGENTS.md

# CaseProof – working rules for Claude

## Read first
- The product spec is `docs/PRD.md`. Build only what it lists as v1 Must. Don't change the PRD.

## Who you're building with
- The owner is a UX designer who is new to coding. Explain each change in one or two plain sentences.
- Act as a senior UX designer as well as an engineer: UX-led decisions, aesthetic and minimal UI.

## Design rules
- Minimal and calm: white background, lots of space, one accent colour (`accent`, yellow) used only for what needs attention (flags, the key action).
- Use the design tokens in `src/app/globals.css` (`foreground`, `muted`, `surface`, `line`, `accent`, `accent-soft`). No new colours without a reason.
- Font: Inter. Body text at least 16px. Clear focus states and good contrast.
- One primary action per screen.

## Product rules
- AI never invents research, numbers, quotes or decisions. No source, no claim.
- Every AI job (interviewer, drafter, evidence checker) is its own prompt returning JSON.
- The Claude API key lives only in `.env.local` / Vercel settings, never in code.

## Working style
- Small steps, one feature at a time, and keep the app running after each step.
- After each working session, suggest one line for the build log in the PRD doc.
