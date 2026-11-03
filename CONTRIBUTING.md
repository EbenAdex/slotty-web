# Slotty Frontend Development Guidelines

## Branching & Workflow
- `main` is protected. Direct commits are restricted (except initial setup).
- Branch Naming Conventions:
  - Features: `feat/feature-name` (e.g., `feat/home-page`)
  - Fixes: `fix/bug-description` (e.g., `fix/checkout-error`)
  - Tooling/Chore: `chore/task-name` (e.g., `chore/ci-setup`)

## Commit Messages
Use Conventional Commits:
- `feat: add event search debounce filter`
- `fix: prevent oversell status race condition`
- `chore: configure MSW handlers for mock checkout`

## Definition of Done (DoD)
A feature is complete when:
1. It is fully responsive and verified on mobile viewport sizes.
2. Loading, empty, and error UI states are implemented.
3. TypeScript passes with zero `any` or strict errors (`npx tsc --noEmit`).
4. ESLint passes with zero warnings (`npm run lint`).
5. Pull Request passes GitHub Actions CI and has a Vercel preview URL.