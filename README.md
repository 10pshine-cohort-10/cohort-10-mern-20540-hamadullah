# Notes App

A full-stack notes app with accounts, rich-text notes, search, pinning and light/dark themes.
Built for the 10Pearls Shine internship, Cohort 10 (MERN track): a React frontend and a
Node/Express API on MySQL, both written in strict TypeScript.

## Screenshots

**Dashboard, light theme.** A new account sees the empty state, with search, the All/Pinned
filter and sorting ready to use.

![Notes dashboard in the light theme: the "My notes" heading, a search box, All and Pinned filter buttons, a "Last edited" sort menu, a "New note" button, and an empty state saying "No notes yet" with a "Create your first note" button.](docs/screenshots/dashboard-light.png)

**Dashboard, dark theme.** The same page with the dark theme switched on from the header.

![Notes dashboard in the dark theme, with the same heading, search, filter, sort and "No notes yet" empty state on a dark background.](docs/screenshots/dashboard-dark.png)

**Editor.** The toolbar shows which styles are on (here bold and a bulleted list), and the
status line warns about unsaved changes.

![Note editor showing the title "First Note", Cancel and Save buttons, the "Unsaved changes" status, and a formatting toolbar with Bold and Bulleted list highlighted above a bulleted list in bold text.](docs/screenshots/editor.png)

**Login.** Logging out leads here with a confirmation message.

![Login page with a ruled-paper panel on the left saying "A quiet place for the thoughts you want to keep." and, on the right, a "Welcome back" form with a "You have been logged out." message, email and password fields and a "Log in" button.](docs/screenshots/login.png)

**Profile.** Name, email, join date, total notes and a logout button.

![Profile page showing the user's initial, name and email, then rows for Name, Email, Joined (30 December 2026) and Total notes (1 note), and a "Log out" button.](docs/screenshots/profile.png)

---

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Folder structure](#folder-structure)
- [Setup from zero on Windows](#setup-from-zero-on-windows)
- [Environment variables](#environment-variables)
- [API](#api)
- [Database schema](#database-schema)
- [Tests, coverage and code quality](#tests-coverage-and-code-quality)
- [SonarQube](#sonarqube)
- [Security choices](#security-choices)
- [Known limitations](#known-limitations)

---

## Features

**Accounts**

- Sign up, log in and log out. The login lives in a secure httpOnly cookie, never in the page's storage.
- The session is checked when the app opens and when you come back to the tab. When it
  expires, you are sent to the login page and brought back to where you were afterwards.
- A profile page shows your name, email, join date and total number of notes.

**Notes dashboard**

- Shows only your own notes as a responsive card grid: title, short excerpt, last edited time and pin status. Pinned notes come first.
- Search (it waits for a short pause in typing), All/Pinned filter, six sort orders and pages of 12.
  All of these live in the address bar, so refresh, bookmarks and the Back button work.
- Pin and unpin from a card. Delete after a confirmation dialog.
- Loading skeletons, an error message with **Try again**, and different messages for "no notes
  yet", "nothing matches your search" and "no pinned notes".
- An older, slower search result can never replace a newer one. Deleting the last note on a page
  goes to the previous page.

**Editor** (TipTap, downloaded only when you first open a note)

- Bold, italic, underline, strikethrough, headings 1–3, bulleted and numbered lists, quote,
  inline code, code block, divider, links, undo and redo. Buttons show which styles are on, and
  every one has a keyboard shortcut (shown in its tooltip).
- The toolbar offers exactly what the server keeps, so no formatting is lost after saving. Only
  web (`http`/`https`) and email (`mailto`) links are allowed.
- **Save** or **Ctrl+S**. Saving twice is prevented. **Save** and **Cancel** both return to the dashboard.
- Unsaved changes are protected: you are asked before Cancel, Back, links inside the app or
  logging out throw them away, and the browser warns before a refresh or closing the tab.
- If saving fails, your text stays on screen. If the session expires while you edit, a backup
  copy is kept in this tab and restored after you log in again.
- A friendly page for notes that do not exist.

**Design**

- One "Paper & Ink" design system: color, type and spacing tokens in `frontend/src/index.css`.
- Light and dark themes (follows the system by default, and your choice is remembered).
- Toasts, subtle animations that respect "reduce motion", and layouts that work from phone width up.
- Accessible: labelled forms, focus trapped in dialogs, keyboard-operable menus and toolbar,
  visible focus rings, live regions for status messages and a skip link.

## Tech stack

| Area     | Tools                                                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, Vite, TypeScript (strict), React Router (data router), Tailwind CSS 4, TipTap 3, Axios, lucide-react                                                                              |
| Backend  | Node.js 22.18+, Express 5, TypeScript (strict), Sequelize 6 with Umzug migrations, MySQL 8+, Zod, bcrypt, jsonwebtoken, Helmet, CORS, express-rate-limit, sanitize-html, Pino and pino-http |
| Tests    | Backend: Mocha, Chai, Sinon, Supertest and c8. Frontend: Jest, React Testing Library and user-event                                                                                         |
| Quality  | ESLint (strict type-checked rules, React Hooks, jsx-a11y), Prettier, SonarQube, CodeRabbit                                                                                                  |

## Folder structure

```text
.
├── backend/
│   ├── src/
│   │   ├── config/         # validated environment, database connection, logger
│   │   ├── routes/         # URL → controller (+ authentication, rate limiting)
│   │   ├── controllers/    # read the request, call a service, send the response
│   │   ├── services/       # business rules (auth, notes, tokens)
│   │   ├── repositories/   # all database queries, always scoped to the user
│   │   ├── models/         # Sequelize models (User, Note)
│   │   ├── validators/     # Zod schemas for bodies, ids and query strings
│   │   ├── middlewares/    # authenticate, request logging, errors, 404, rate limit
│   │   ├── utils/          # AppError, auth cookie, HTML sanitizer
│   │   ├── db/             # migrations, migrator, create-database script
│   │   ├── app.ts          # builds the Express app
│   │   └── server.ts       # starts it
│   ├── test/               # unit/ and integration/ tests, helpers, global setup
│   ├── .env.example        # copy to .env
│   └── sonar-project.properties
├── frontend/
│   ├── src/
│   │   ├── api/            # Axios client, auth and notes API calls
│   │   ├── components/     # ui/ (buttons, dialogs…), layout/, notes/, editor/
│   │   ├── context/        # auth, theme, toasts, unsaved changes
│   │   ├── hooks/          # useNotePage (dashboard data)
│   │   ├── lib/            # small helpers: URL state, drafts, links, dates, validation
│   │   ├── pages/          # one file per page (+ its tests)
│   │   ├── routes/         # ProtectedRoute, PublicOnlyRoute
│   │   └── test/           # test setup, fake API, render helper
│   └── sonar-project.properties
├── docs/sonarqube.md       # SonarQube Cloud, Docker and local install
└── .coderabbit.yaml        # CodeRabbit review settings
```

Requests travel **routes → controllers → services → repositories → models**. Each layer only
talks to the next one.

## Setup from zero on Windows

### 1. Install the tools

| Tool                                                                 | Version        | Check with                                                    |
| -------------------------------------------------------------------- | -------------- | ------------------------------------------------------------- |
| [Node.js](https://nodejs.org) (LTS, includes npm)                    | 22.22 or newer | `node -v` (the frontend needs 22.22, the backend 22.18)       |
| [Git](https://git-scm.com/download/win)                              | any recent     | `git --version`                                               |
| [MySQL Community Server](https://dev.mysql.com/downloads/installer/) | 8.0 or newer   | `mysql --version`, or see the MySQL service in `services.msc` |

While installing MySQL, choose a password for the `root` user (or create your own user) and
remember it. Make sure the MySQL service is **running**.

### 2. Get the code

Open **PowerShell** and run:

```powershell
git clone https://github.com/<your-account>/cohort-10-mern-20540-hamadullah.git
cd cohort-10-mern-20540-hamadullah
```

### 3. Backend

```powershell
cd backend
npm ci
Copy-Item .env.example .env
```

Open `backend\.env` in a text editor and fill in:

- `DB_USER` and `DB_PASSWORD`: your MySQL user and password. Type the password into the file
  yourself, and never commit `.env` (it is already in `.gitignore`).
- `JWT_SECRET`: a long random value. Generate one and paste it in:

  ```powershell
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```

Then create the databases and tables:

```powershell
npm run db:create     # creates notes_app if it does not exist
npm run db:migrate    # creates the users and notes tables
npm run dev           # API on http://localhost:4000
```

Check it: open <http://localhost:4000/api/health>. It should show `"database":"up"`. Leave this
window running.

> The test database (`notes_app_test`) is created automatically the first time you run
> `npm test`. Tests refuse to run unless its name ends in `_test`, so they can never clear your
> real notes.

### 4. Frontend

Open a **second** PowerShell window in the repository folder:

```powershell
cd frontend
npm ci
npm run dev           # app on http://localhost:5173
```

Open <http://localhost:5173> and create an account. The frontend needs no `.env` file: Vite
forwards every `/api` request to the backend on port 4000, so the browser sees a single address
and the login cookie works.

### 5. Production build (optional)

```powershell
cd backend;  npm run build; npm start          # runs dist/server.js
cd ..\frontend; npm run build; npm run preview  # serves dist/ on http://localhost:4173
```

For a real production server, set `NODE_ENV=production` (this makes the cookie HTTPS-only), set
`CORS_ORIGIN` to the site's address, and serve the frontend and `/api` from the **same origin**.

## Environment variables

All of them go in `backend/.env` (see `backend/.env.example`). The app checks them at startup
and stops with a clear message if one is missing or wrong. Values already set in the shell win
over the file.

| Variable                          | Required | Default                                                         | Meaning                                                                                                                                                                    |
| --------------------------------- | -------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                        | no       | `development`                                                   | `development`, `test` or `production`                                                                                                                                      |
| `PORT`                            | no       | `4000`                                                          | Port of the API                                                                                                                                                            |
| `LOG_LEVEL`                       | no       | `debug` in development, `info` in production, `silent` in tests | Pino log level                                                                                                                                                             |
| `CORS_ORIGIN`                     | no       | `http://localhost:5173`                                         | Browser origins allowed to call the API (comma-separated)                                                                                                                  |
| `DB_HOST`                         | no       | `localhost`                                                     | MySQL host                                                                                                                                                                 |
| `DB_PORT`                         | no       | `3306`                                                          | MySQL port                                                                                                                                                                 |
| `DB_USER`                         | **yes**  | –                                                               | MySQL user                                                                                                                                                                 |
| `DB_PASSWORD`                     | no       | empty                                                           | MySQL password                                                                                                                                                             |
| `DB_NAME`                         | no       | `notes_app`                                                     | Database for `npm run dev`                                                                                                                                                 |
| `DB_NAME_TEST`                    | no       | `notes_app_test`                                                | Database for `npm test`. It **must** end in `_test`                                                                                                                        |
| `DB_TLS`                          | no       | `false` for `localhost`, `true` for any other host              | Encrypt the MySQL connection and verify the server's certificate. It cannot be `false` for a remote host, and with TLS on `DB_HOST` must be a host name, not an IP address |
| `DB_TLS_CA_FILE`                  | no       | –                                                               | PEM file of the authority that signed the MySQL certificate, as an absolute path or relative to `backend`. Without it, the authorities built into Node.js are trusted      |
| `JWT_SECRET`                      | **yes**  | –                                                               | Secret for signing logins, at least 32 characters                                                                                                                          |
| `JWT_EXPIRES_IN_MINUTES`          | no       | `1440` (1 day)                                                  | How long a login lasts (minimum 5)                                                                                                                                         |
| `BCRYPT_SALT_ROUNDS`              | no       | `12`                                                            | Password hashing cost                                                                                                                                                      |
| `LOGIN_RATE_LIMIT_MAX`            | no       | `10`                                                            | Login/signup attempts per IP address per window                                                                                                                            |
| `LOGIN_RATE_LIMIT_WINDOW_MINUTES` | no       | `15`                                                            | Length of that window                                                                                                                                                      |

SonarQube uses one more variable, `SONAR_TOKEN`, which you set only in the PowerShell window
that runs the scanner (see [docs/sonarqube.md](docs/sonarqube.md)).

## API

Base URL: `/api`. Every response is JSON in the same shape:

```json
{ "success": true, "data": { } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "title", "message": "…" }] } }
```

| Method | Path               | Login | Body / query                                                                                                | Success                                   | Errors                                                   |
| ------ | ------------------ | ----- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------- |
| GET    | `/api/health`      | no    | –                                                                                                           | 200 `{status, database}`                  | 503 database down                                        |
| POST   | `/api/auth/signup` | no    | `{name, email, password}`                                                                                   | 201 `{user}` + cookie                     | 400, 409 email taken, 429                                |
| POST   | `/api/auth/login`  | no    | `{email, password}`                                                                                         | 200 `{user}` + cookie                     | 400, 401 (same message for wrong email or password), 429 |
| POST   | `/api/auth/logout` | no    | –                                                                                                           | 200, cookie cleared                       | –                                                        |
| GET    | `/api/auth/me`     | yes   | –                                                                                                           | 200 `{user}` (with `createdAt`)           | 401                                                      |
| GET    | `/api/notes`       | yes   | `?search=&pinned=true\|false&sort=updatedAt\|createdAt\|title&order=asc\|desc&page=1&limit=12` (limit ≤ 50) | 200 `{notes[], pagination}`, pinned first | 400, 401                                                 |
| POST   | `/api/notes`       | yes   | `{title, content?}`                                                                                         | 201 `{note}`                              | 400, 401                                                 |
| GET    | `/api/notes/:id`   | yes   | –                                                                                                           | 200 `{note}`                              | 400 bad id, 401, 404                                     |
| PATCH  | `/api/notes/:id`   | yes   | any of `{title, content, isPinned}`                                                                         | 200 `{note}`                              | 400, 401, 404                                            |
| DELETE | `/api/notes/:id`   | yes   | –                                                                                                           | 200 `{id}`                                | 400, 401, 404                                            |

- **Limits**: name ≤ 100 characters, title 1–200, content ≤ 100,000 characters of HTML, search ≤ 200.
- **List items** contain `id, title, excerpt, isPinned, createdAt, updatedAt`.
  `pagination` is `{page, limit, totalItems, totalPages, hasNextPage, hasPreviousPage}`.
- **Unknown fields** in a note body (such as `userId`) are rejected with 400. Signup and login
  ignore unknown fields.
- **Other people's notes**: a note that belongs to someone else answers **404**, exactly like one
  that does not exist.
- **Expired logins** answer 401 with the code `TOKEN_EXPIRED`.

## Database schema

Created by the migrations in `backend/src/db/migrations` (`npm run db:migrate`, undo the last
one with `npm run db:migrate:undo`).

**users**

| Column                     | Type         | Notes                           |
| -------------------------- | ------------ | ------------------------------- |
| `id`                       | INT UNSIGNED | primary key, auto increment     |
| `name`                     | VARCHAR(100) | not null                        |
| `email`                    | VARCHAR(255) | not null, **unique**            |
| `password_hash`            | VARCHAR(255) | bcrypt hash, never the password |
| `created_at`, `updated_at` | DATETIME     | set automatically               |

**notes**

| Column                     | Type         | Notes                                                             |
| -------------------------- | ------------ | ----------------------------------------------------------------- |
| `id`                       | INT UNSIGNED | primary key, auto increment                                       |
| `user_id`                  | INT UNSIGNED | foreign key → `users.id`, **indexed**, `ON DELETE CASCADE`        |
| `title`                    | VARCHAR(200) | not null                                                          |
| `content`                  | MEDIUMTEXT   | sanitized HTML                                                    |
| `content_text`             | MEDIUMTEXT   | the note's plain words, used for search, so tag names never match |
| `is_pinned`                | BOOLEAN      | default `false`                                                   |
| `created_at`, `updated_at` | DATETIME     | set automatically                                                 |

## Tests, coverage and code quality

Run these inside `backend\` or `frontend\` (the backend tests need MySQL running):

| Command                 | What it does                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm test`              | All tests (backend: unit + integration against `notes_app_test`)                                                       |
| `npm run test:unit`     | Backend only: unit tests, no database needed                                                                           |
| `npm run test:coverage` | Tests plus a coverage report in `coverage/` (`lcov.info` for SonarQube, `lcov-report/index.html` to open in a browser) |
| `npm run typecheck`     | TypeScript, strict mode                                                                                                |
| `npm run lint`          | ESLint (`lint:fix` fixes what it can, and `lint:report` writes `reports/eslint.json` for SonarQube)                    |
| `npm run format:check`  | Prettier (`format` rewrites the files)                                                                                 |
| `npm run build`         | Production build                                                                                                       |

Current results (at the time of writing):

|          | Tests       | Lines | Branches |
| -------- | ----------- | ----- | -------- |
| Backend  | 250 passing | 99.3% | 95.2%    |
| Frontend | 185 passing | 98.4% | 92.7%    |

The backend coverage is measured on code compiled by TypeScript, so helper code added by the
test runner is not counted as fake branches (see [docs/sonarqube.md](docs/sonarqube.md)).

## SonarQube

Each app has a `sonar-project.properties` file with its source, test, exclusion and coverage
paths. The short version for **SonarQube Cloud** (free for public repositories, no installation):

1. Sign in at <https://sonarcloud.io> with GitHub, create an organization, and create two
   projects with the keys `hamadsamo7772-sketch_notes-app-backend` and
   `hamadsamo7772-sketch_notes-app-frontend`.
   In each project, turn **Automatic Analysis** off.
2. Create a token (**My Account → Security**).
3. Run `npm run test:coverage` and `npm run lint:report` in both apps.
4. In PowerShell, set the token for that window only, then scan from each app's folder:

   ```powershell
   $secure = Read-Host "Paste your SonarQube Cloud token" -AsSecureString
   $env:SONAR_TOKEN = [System.Net.NetworkCredential]::new('', $secure).Password
   $env:SONAR_USER_HOME = "E:\sonar-cache"   # keeps the scanner download off drive C:
   cd backend
   npx --yes @sonar/scan@4 "-Dsonar.host.url=https://sonarcloud.io" "-Dsonar.organization=<your-org>"
   ```

   Repeat the last two commands in `frontend\`.

Full steps, the Docker and local-install options, and how to choose the TypeScript rules
(Quality Profiles and Quality Gate) are in **[docs/sonarqube.md](docs/sonarqube.md)**.

## Security choices

- **Passwords** are hashed with bcrypt (cost 12) and never logged or returned.
- **Login token**: a JWT (HS256, with an expiry) in an **httpOnly**, **SameSite=Strict** cookie.
  It is **secure** (HTTPS-only) in production. JavaScript in the page cannot read it, and it is
  never stored in localStorage or sessionStorage.
- **Login errors** are the same for a wrong email and a wrong password, so they do not reveal
  which emails have accounts.
- **Rate limiting** on login and signup (10 attempts per 15 minutes per IP address by default).
- **Every notes query is scoped** to the logged-in user, inside the repository layer. The owner
  always comes from the cookie, never from the request body. Someone else's note answers 404.
- **Validation** with Zod on every body, id and query string. Note bodies reject unknown fields;
  signup, login, the id and the query string drop them, so they can never reach the database.
- **Rich text is sanitized on the server** with an allowlist: only `p, br, h1–h3, strong, em,
u, s, code, pre, blockquote, ul, ol, li, a, hr`. Links must be `http`, `https` or `mailto`, and
  always get `rel="noopener noreferrer nofollow"`. The editor follows the same list.
- **Helmet** security headers and **CORS** limited to `CORS_ORIGIN`, with credentials.
- **Database connections**: a MySQL server on this machine is used without TLS. Any other host
  must use TLS, and the server's certificate must be valid and issued for `DB_HOST`. There is no
  setting that skips these checks, and the server's RSA public key is only fetched for
  `localhost`. With TLS on, `DB_HOST` must be a host name, not an IP address: the MySQL driver
  only checks that a certificate belongs to the host when it has a name.
- **Errors** go through one error middleware with the same JSON shape every time. Stack traces
  and internal messages are never sent to the client.
- **Logging** with Pino records requests, responses, errors and user activity (by user id).
  Passwords, tokens, cookies, note titles, note content and search text are never logged.
- **Secrets** live only in `backend/.env`, which is gitignored. `.env.example` has empty
  placeholders. The Git history has been checked for committed secrets.
- **Unsaved drafts** are kept in `sessionStorage` (this tab only, cleared when it closes). They
  are labelled with the user id and deleted on logout. They never contain the login token.

## Known limitations

- **Logout does not revoke the token on the server.** Logging out deletes the cookie in the
  browser, but a copy of the token taken earlier would stay valid until it expires
  (`JWT_EXPIRES_IN_MINUTES`, 1 day by default). Fixing this needs a server-side check, for
  example a `token_version` column on users that logout increases. That was left out on purpose
  to keep the project simple.
- **Rate limits are kept in memory**, so they reset when the server restarts and are not shared
  between several server processes. Behind a reverse proxy in production, Express's
  `trust proxy` setting would also be needed, or every visitor would share one limit.
- **Two tabs editing the same note**: the last save wins, with no warning and no live updates.
- **Drafts are kept per tab.** A backup saved in one tab is not visible in another tab or browser.
- **Search** uses `LIKE` on the plain-text column. That is fine for personal notes, but it is
  not full-text search and has no ranking.
- **No password reset, email verification, profile editing or account deletion.**
- **Production hosting is not included.** The frontend and the API must be served from the same
  origin (the cookie is SameSite=Strict). Locally, Vite's proxy takes care of this.
- **Not built yet**: the optional features (JSON export/import, real-time updates with Socket.IO).
- **SonarQube** is configured but has not been run by the author yet. See
  [docs/sonarqube.md](docs/sonarqube.md).
