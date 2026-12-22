# Questlog

Questlog is a personal game library where you can keep track of your games, manage your backlog, and record your gaming experiences.

Organize your collection by status, keep track of playtime, rate your games, and add personal notes.

## Features

- Browse your personal game library.
- Filter games by status: Want to Play, Playing, Completed, and Dropped.
- Add, edit, and delete games.
- Add cover images, platforms, ratings, and personal notes.
- Track playtime, with support for imported Steam playtime data.
- Responsive design for mobile and desktop.

## Tech Stack

- **React** – UI library
- **TypeScript** – Type-safe JavaScript
- **Vite** – Development server and build tool
- **React Router** – Client-side routing
- **Tailwind CSS** – Styling
- **Lucide React** – Icons
- **REST API** – Game data storage and CRUD operations
- **Local Storage** – Persistent client-side preferences and Steam playtime data

## Getting Started

### Prerequisites

- Node.js
- npm

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/elychnell/questlog.git
   ```

2. Navigate to the project directory:

   ```bash
   cd questlog
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

The application will be available at the local URL provided by Vite.

## Live Demo

[Open Questlog](https://questlog-two-chi.vercel.app/)

## GitHub Repository

[View the source code](https://github.com/elychnell/questlog)

## API

Questlog uses the Questlog REST API to manage game data.

### API handle: `emil-l`

**API endpoint:**

`https://questlog-api.vercel.app/api/emil-l/games`

The application uses the API to fetch, create, update, and delete games.

## Custom Hooks and Architecture

Questlog uses custom React hooks to separate data handling and application logic from the UI components.

- **useGames:** Fetches the game collection from the API and supports filtering by game status.
- **useGame:** Fetches an individual game using its ID.
- **useSaveGame, useUpdateGame and useDeleteGame:** Handle creating, updating, and deleting games through the API.
- **useLocalStorage:** Provides a reusable way to read and persist values in the browser's local storage.
- **useSteamData:** Matches games against an imported local Steam library and provides playtime information, including manually adjusted playtime.

The API-related hooks handle loading states and errors, allowing page components to focus on displaying data and handling user interactions.

This architecture separates data fetching and API operations from the UI components. By keeping this logic in custom hooks, the page components do not need to manage API requests themselves.

This reduces duplicated code, makes the logic reusable, and keeps the application easier to maintain and extend. Each hook has a clear responsibility, making the code more organized and easier to work with.

## Grade Target

The target grade for this assignment is **VG (Pass with Distinction)**.

## End-to-End Testing (Playwright)

Questlog includes 7 automated E2E tests in `e2e/questlog.spec.ts` using **Playwright**.

### Run Tests

```bash
# Run all E2E tests headless
npm run test:e2e

# Run with Playwright UI mode
npm run test:e2e:ui

# Run in a visible browser window
npm run test:e2e:headed
```

Playwright automatically starts the Vite dev server on `http://127.0.0.1:4173` and mocks all requests to `https://questlog-api.vercel.app/api/emil-l/games` via `page.route(...)`, so tests are fast, deterministic, and do not modify live API data.

### Covered User Flows

1. **Library, filtering & sorting**
   - Displays all games, filters by status (`Playing`), and verifies filter persistence via `localStorage` across reloads.
   - Sorts by title (ascending/descending) and rating.
2. **CRUD operations**
   - Creates a new game with decimal playtime (`4.1` hours -> `4h 6m`) and verifies detail rendering.
   - Edits an existing game and verifies updated fields.
   - Deletes a game after confirming the `window.confirm` dialog and verifies redirect to the home page.
3. **Negative cases (validation & error handling)**
   - Blocks submission when `Cover URL` does not match `http://` or `https://` and verifies zero `POST` requests are sent.
   - Displays the Swedish 404 error message for a missing game ID (`/games/finns-inte`) and renders the `404 – Page not found` page for unknown URLs (`/okand-sida`).

### Bug Caught and Fixed (Red → Green)

The create-game E2E test revealed a real JavaScript floating-point bug when entering `4.1` hours in `GameForm.tsx`:

- `Number("4.1") * 60` evaluates to `245.99999999999997` instead of `246`.
- `formatPlaytime.ts` displayed **`4h 5.999999999999972m`** instead of **`4h 6m`**.
- **Fix:** Round the minute total with `Math.round(...)` in `src/components/GameForm.tsx` and `src/utils/formatPlaytime.ts` (and omit trailing space when `minutes === 0`).

## Quality Assurance

The repository uses three quality assurance techniques:

1. **ESLint (`npm run lint`)** – Static code analysis for React, React Hooks, and TypeScript rules (ignores `dist`, `playwright-report`, and `test-results`).
2. **TypeScript Type Checking (`npm run typecheck`)** – Runs `tsc -b --noEmit` across the project references (`tsconfig.app.json` and `tsconfig.node.json`) to catch type errors before runtime.
3. **GitHub Actions CI (`.github/workflows/ci.yml`)** – Automatically runs `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build`, and `npm run test:e2e` on every push to `main` and every pull request.

## AI Usage & Review

AI tools (Antigravity) were used during the testing setup to:

- Plan E2E user flows and identify real bugs in the existing Questlog codebase.
- Scaffold `playwright.config.ts`, `e2e/questlog.spec.ts` (including `page.route` API mocking), and `.github/workflows/ci.yml`.
- Draft the presentation outline and documentation.

### What Was Reviewed and Corrected

- **Cleaned up leftover Vitest/Babel config:** Removed uncommitted `babel.config.js`, `vitest`, `@babel/preset-typescript`, and the `test` block in `vite.config.ts` that caused `tsc -b` to fail.
- **Fixed `typecheck` script:** Updated `tsc --noEmit` to `tsc -b --noEmit` because `tsconfig.json` uses project references with `"files": []`, so the previous command skipped checking source files.
- **Verified the red → green bug reproduction:** Initially `1.1` hours was tested, which unexpectedly evaluated to exact `66` minutes in JavaScript/Chromium. Running the test revealed this, so the test was updated to `4.1` hours, which accurately reproduced `4h 5.999999999999972m` before the fix and passed with `4h 6m` after the fix.
- **Verified selectors and routes against actual source code** (`Layout.tsx`, `GameForm.tsx`, `GameCard.tsx`, `useGame.ts`, `NotFoundPage.tsx`) so all tests assert real user-facing behavior.