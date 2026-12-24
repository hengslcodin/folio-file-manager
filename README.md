# Folio

[Heng Siang Lun](https://github.com/hengslcodin) · SuDu AI internship project · Simple File Management System

Folio is a small web app for plain-text notes. You can jot down a reminder, pin a checklist or find a meeting note by searching for a phrase you remember from it.

![A pinned checklist in reading mode](docs/screenshots/workspace-desktop.png)

## Run it locally

Use Node.js 24 and npm. From the folder containing `package.json`, run

```sh
npm ci
npm run dev
```

Open the address Vite prints in the terminal, usually [localhost:5173](http://localhost:5173). This starts both the Vue app and the Express server. SQLite creates `data/notes.sqlite` the first time you run the app. You don't need an API key or a separate database server.

### A quick way to try it

1. Click **New note**, give it a title and write a few lines. Click the pin icon, then **Create note**.
2. Add another note. Your pinned note stays at the top, even when the second note is newer.
3. Open the first note, click **Edit** and change a line. Try switching notes before saving. Choose **Cancel** to keep editing, then press **Ctrl+S** or **Cmd+S** to save.
4. Refresh the page and search for a word you just added. Open the note and try deleting it. You can cancel before the app removes it.

## How it works

On a desktop, the note list stays beside the editor. On a phone, tapping a note opens the editor on its own so there's room to type. The back button returns to the list.

| Notes on a phone | Editing a note |
| --- | --- |
| ![List of notes](docs/screenshots/mobile-list.png) | ![Editing the pinned checklist](docs/screenshots/mobile-editor.png) |

### Reading and editing

Creating or saving a note opens it in read-only mode. **Edit** lets you change the title, text or pin. **Close** clears the selection without deleting anything. On a phone you can also use the back arrow to return to the list.

### Saving changes

The editor in [App.vue](src/App.vue) keeps a draft separate from the saved note. That lets you cancel an edit without having to undo a database write. The trade-off is that you need to save before leaving. Even a change to the pin icon counts as an edit.

When you save, [api.js](src/api.js) sends the draft to Express. The [notes route](server/notes.js) checks the fields and writes them to SQLite using prepared statements. Titles can be up to 120 characters and can't be blank. The body can be empty or contain up to 20,000 characters.

### Finding notes

Vue filters the titles and text already loaded in the browser. This keeps search simple for a small collection. If the list grew to thousands of notes, the first change I'd make would be to move search and pagination to the server.

## API

The Express server listens on port 3000 by default. Vite forwards requests under `/api` to that port during development.

| Request | Result |
| --- | --- |
| `GET /api/health` | Check the server and database (200) |
| `GET /api/notes` | List pinned notes first, then sort by last edit within each group (200) |
| `GET /api/notes/:id` | Get one note (200) |
| `POST /api/notes` | Create a note (201) |
| `PATCH /api/notes/:id` | Update the supplied fields (200) |
| `DELETE /api/notes/:id` | Delete a note (204) |

For example, you can create a note from a second terminal while the server is running.

```sh
curl -X POST http://localhost:3000/api/notes \
  -H 'Content-Type: application/json' \
  -d '{"title":"Friday demo","content":"Bring the HDMI adapter.","pinned":true}'
```

The response includes the note's `id`, `created_at` and `updated_at`. Creating a note requires both `title` and `content`. The `pinned` field defaults to `false`. To change just the title, send only that field in a PATCH request. Invalid input returns 400 and a missing note returns 404.

## Tests

Run these commands after installing the dependencies. The browser tests use the production build.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

- [API tests](tests/api.test.js) exercise the routes over HTTP. One test closes and reopens a temporary database to check that a saved note survives a restart.
- [Browser tests](tests/browser.mjs) use Playwright to check editing, search, sorting, pinning and deletion. They also check that cancelling a delete keeps the note and that the mobile view fits the screen.

The tests use separate databases, so they won't change your notes. If Chromium is already installed, you can set `CHROMIUM_PATH` to its executable and skip the download. Set `E2E_SCREENSHOT_DIR` to save screenshots during the browser tests.

![Confirming which note to delete](docs/screenshots/delete-confirmation.png)

## Running the production build

After `npm ci`, run `npm run build` and then `npm start`. Express serves both the app and the API at [localhost:3000](http://localhost:3000).

For Docker, run `docker compose up --build`. The Compose file uses a named volume called `folio-data`. For a hosted container, mount writable storage at `/app/data` and set `DATABASE_PATH=/app/data/notes.sqlite`. The server reads `PORT` from the environment. The Railway configuration uses `/api/health` for its health check.

The local build, API tests and Chromium tests passed on Node.js 24. Docker and the hosted deployment haven't been tested yet.

**Privacy** — Everyone who opens the same running instance shares one set of notes. Anyone can edit or delete them. Use sample data for a public demo. If two people edit the same note, the last save wins.

## How I used AI

I used ChatGPT to generate the initial code, tests and documentation, then asked it to check the implementation against the brief. It ran the local tests and revised the interface and documentation. These are three examples of that work, with the requests paraphrased.

| Request | What ChatGPT produced | What changed and why |
| --- | --- | --- |
| Build a notes app using Vue, Express and SQLite. | A Vue editor and Express routes backed by SQLite. | The API validates titles even when a request bypasses the form. A restart test checks that the data is still there when the database reopens. |
| Make the editor usable on a phone. | Separate list and editor views for narrow screens. | The notification moved away from the editing controls. A browser test checks for sideways scrolling at 390 pixels wide. |
| Test creating and deleting notes. | Playwright tests for the main editing flow. | Two buttons shared the label **Create note**. Scoping the test to the editor makes it click the button that saves the draft. |
