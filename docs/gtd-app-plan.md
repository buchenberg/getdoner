# GTD App Plan

## Recommended approach

Build a **client-only TypeScript single-page app with Vite**, using `localStorage` for persistence and GitHub Pages for hosting. This keeps the app simple, private, and free to run.

The main tradeoff is that data stays on one browser and can be cleared, so **JSON backup/restore and schema migrations are part of the MVP**, not later additions.

## 1. Define the GTD workflow

Build the initial version around these core lists:

- **Inbox:** fast capture with minimal friction.
- **Next Actions:** concrete, actionable tasks, filterable by context such as `@computer` or `@errands`.
- **Projects:** outcomes requiring multiple actions, with related actions and a desired outcome.
- **Waiting For:** delegated items, including who owns them and when to follow up.
- **Someday / Maybe:** ideas not currently active.
- **Calendar:** only items that must happen on a specific date.
- **Reference / Trash:** non-actionable items and discarded entries.
- **Review:** a guided weekly review covering every list, stale projects, overdue follow-ups, and completed items.

The clarify flow should guide an inbox item through:

1. Is it actionable?
2. If not, move it to reference, someday/maybe, or trash.
3. If yes, can it be done in one step?
4. If not, create a project and at least one next action.
5. If it belongs to someone else, move it to Waiting For.
6. Otherwise, make it a next action with optional context and date.

## 2. Build the application foundation

- Scaffold Vite with TypeScript and a lightweight component-based UI.
- Use hash-based navigation so routes work reliably on GitHub Pages.
- Create responsive layouts for desktop and mobile browsers.
- Define accessible forms, keyboard navigation, visible focus states, and semantic HTML.
- Keep the domain model independent from the UI.

Core records should include:

- Stable ID
- Title and optional notes
- Item type and current status
- Project and context associations
- Date-specific or follow-up dates where applicable
- Creation, update, and completion timestamps
- A top-level schema version for future migrations

## 3. Add reliable local persistence

- Encapsulate storage behind a small repository module rather than calling `localStorage` throughout the UI.
- Load and validate stored data on startup.
- Handle empty, malformed, and older-version data safely.
- Save changes immediately and surface storage/quota failures to the user.
- Add formatted JSON export and validated JSON import.
- Offer both “replace current data” and, if practical, “merge imported data.”
- Keep the storage interface replaceable in case IndexedDB or synchronization is added later.

The UI should clearly state that data is stored only in the current browser.

## 4. Implement the MVP in usable increments

1. **Capture:** add inbox items, edit them, and persist across reloads.
2. **Clarify and organize:** move items into the appropriate GTD lists and create projects.
3. **Work the lists:** complete, reopen, edit, delete, search, and filter actions.
4. **Projects and delegation:** manage related actions and Waiting For follow-ups.
5. **Review:** provide a weekly-review checklist and highlight neglected items.
6. **Backup:** finish import/export and show basic storage/data status.
7. **Polish:** improve empty states, confirmations, mobile behavior, and accessibility.

Avoid adding accounts, collaboration, cloud sync, recurring-task complexity, or native notifications until the core workflow is solid.

## 5. Test the behavior that matters

Use the project’s test runner for:

- GTD state transitions, such as inbox item → next action or project.
- Project/action relationships and list filtering.
- Completion, reopening, and deletion behavior.
- Storage round trips and schema migrations.
- Invalid or partially corrupted saved data.
- JSON import validation and merge/replace behavior.

Verify the complete user scenario in a production build:

1. Capture an idea.
2. Reload and confirm it remains.
3. Clarify it into a project with a next action.
4. Complete the action and run a review.
5. Export the data, clear local storage, and restore it.
6. Repeat the workflow from the deployed GitHub Pages URL on desktop and mobile.

## 6. Deploy to GitHub Pages

- Configure Vite’s base path for the repository name.
- Add a GitHub Actions workflow that installs, tests, builds, and publishes the static output.
- Confirm client-side routes and asset URLs work under the repository subpath.
- Document local development, deployment, persistence limitations, and backup instructions.

## Assumptions

- Single-user, browser-only application.
- No backend, login, tracking, or external analytics.
- Local storage is sufficient for the initial dataset.
- Responsive web design is preferred over a native app.
- Offline installation/PWA support and cross-device sync are possible follow-ups, not MVP requirements.

## First implementation step

Scaffold the app and implement the first vertical slice: **Inbox capture → local persistence → reload-safe display**.
