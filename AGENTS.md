# Agent Instructions

Read this file first. Follow these rules for every task in this repository.

## Project

Browser-only video editor (KineMaster/CapCut-inspired, but ORIGINAL design and code).

## Hard rules

1. NEVER copy KineMaster's UI screens, icons, logos, fonts, images, strings, or source code.
2. NEVER use the name "KineMaster" in the product UI, code identifiers, or file names. Use the product name in REQUIREMENTS.md.
3. Use REA only to understand features and user flows from `targets/`. Output feature-level notes only, not decompiled code.
4. Session-only privacy: do NOT use IndexedDB, LocalStorage, SessionStorage, Cache API, cookies, or any network upload for user media or project data.
5. No backend, no database, no accounts, no login.
6. Export must be a local download (Blob URL + anchor click).
7. Work in small phases. Finish one phase, verify it runs, then stop and report before starting the next.

## Working style

- Before coding, read `REQUIREMENTS.md`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/PRIVACY.md`.
- After each phase, update `docs/CHECKLIST.md` (mark items done).
- Keep code typed (TypeScript strict mode).
- Keep components small. Put editor logic in the store, not in UI components.
- Report: what was built, how to run it, what is not done yet.
