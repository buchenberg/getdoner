# getdoner

A single-user, client-only GTD (Getting Things Done) app built with React,
TypeScript, and Vite. All data lives in your browser's `localStorage` — there is
no backend, no account, and no tracking.

> Design plan: [docs/gtd-app-plan.md](docs/gtd-app-plan.md)

## Lists

- **Inbox** — fast capture with minimal friction.
- **Next Actions** — concrete actions, filterable by context (`@computer`, `@errands`, …).
- **Projects** — outcomes needing multiple actions, each with a desired outcome and its own actions.
- **Waiting For** — delegated items with an owner and a follow-up date; overdue follow-ups are highlighted.
- **Someday / Maybe** — ideas not currently active.
- **Calendar** — only items that must happen on a specific date.
- **Reference / Trash** — non-actionable and discarded items (trash is restorable).
- **Review** — a guided weekly-review checklist covering every list, stalled projects, and overdue follow-ups.

The clarify flow walks an inbox item through: actionable? → one step? →
someone else's? → next action / project / waiting for, or straight to
someday, reference, or trash.

## Local development

```bash
npm install
npm run dev        # start Vite dev server
npm test           # run the Vitest suite
npm run build      # type-check and build to dist/
npm run preview    # preview the production build
```

## Deployment (GitHub Pages)

Pushes to `main` run [.github/workflows/deploy.yml](.github/workflows/deploy.yml):
install → test → build → publish `dist/` to GitHub Pages. Enable Pages with the
"GitHub Actions" source in your repository settings once; the workflow handles
the rest.

The app uses hash-based routing (`#/inbox`, `#/next`, …) and a base path
matching the repository name, so routes and assets work under the GitHub Pages
subpath without any server rewrites.

## Persistence, limitations, and backups

- Data is stored **only in the current browser** via `localStorage`. It does not
  sync across devices or browsers.
- Clearing site data or browser storage **deletes everything** — export a
  backup regularly.
- Storage quota failures are surfaced as a banner; your in-memory work is kept
  so you can export immediately.

### Backup and restore

Open **Settings** to:

- **Export** a formatted JSON backup (`getdoner-backup-YYYY-MM-DD.json`).
- **Import** a backup by pasting JSON or choosing a file, in either mode:
  - *Merge* — keeps existing items; on id collisions the newer change wins.
  - *Replace* — the imported backup replaces all current data.
- Review per-list storage counts and erase all data (with confirmation).

## Agent tools (WebMCP)

The app registers its core workflow as [WebMCP](https://developer.chrome.com/docs/ai/webmcp)
tools on `document.modelContext`, so an AI agent running in the browser can
capture, organize, and review items on your behalf:

| Tool | What it does |
| --- | --- |
| `capture_item` | Add an item to the inbox. |
| `list_items` | Read/search items by list, status, or query. |
| `complete_item` | Complete an item by id or unambiguous title. |
| `create_project` | Create a project with its first next action. |
| `move_item_to_list` | Move an item to any list with list-specific fields. |
| `open_weekly_review` | Navigate to the review and report counts. |

WebMCP is an experimental Chrome feature (flag `chrome://flags/#enable-webmcp-testing`,
or the origin trial) and the registration is a progressive enhancement: on
browsers without it, nothing happens and the app works normally. The Settings
page shows whether the tools are registered. Read-only tools are annotated
`readOnlyHint`; tools that return user content are annotated
`untrustedContentHint` so agents handle output safely.

## Architecture

```
src/
  domain/          # framework-free core: model, storage, backup, store
    types.ts      #   Item, GtdData, schema version
    model.ts      #   pure GTD transitions and queries
    storage.ts    #   repository over localStorage: validate, migrate, load/save
    backup.ts     #   JSON export, import validation, merge/replace
    store.ts      #   observable store; React binds via useSyncExternalStore
  ui/             # React layer: hooks, components, views, clarify flow
  App.tsx         # shell: nav, route dispatch, storage-error banner
tests/            # Vitest: transitions, filtering, storage round trips,
                  # migrations, corrupted data, import merge/replace, UI smoke
```

The domain layer has no React imports, and persistence hides behind a small
repository interface, so swapping in IndexedDB or sync later touches one module.

## Issue tracking

This repo uses [bd (beads)](https://github.com/gastownhall/beads) for issue
tracking (`bd ready`, `bd show <id>`).
