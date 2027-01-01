# SonarQube guide

SonarQube checks the code for bugs, security problems, duplicated code and test coverage.
This project has **two Sonar projects**, one per app:

| App      | Settings file                       | Project key                               |
| -------- | ----------------------------------- | ----------------------------------------- |
| Backend  | `backend/sonar-project.properties`  | `hamadsamo7772-sketch_notes-app-backend`  |
| Frontend | `frontend/sonar-project.properties` | `hamadsamo7772-sketch_notes-app-frontend` |

Each file says where the code, the tests, the coverage report (`coverage/lcov.info`) and the
ESLint report (`reports/eslint.json`) are. The scanner reads them automatically when it runs in
that app's folder.

> **The token is a password.** It is read only from the `SONAR_TOKEN` environment variable.
> Never put it in a file, a commit, a screenshot or a chat message. `.gitignore` already
> ignores `.env` files and the scanner's `.scannerwork/` folder.

There are three ways to run SonarQube. **Option A is recommended for this project**: the repo is
public (so SonarQube Cloud is free), it needs no Docker and no server on your PC, and almost
nothing is stored on drive C:.

---

## Step 0 — make the reports (needed for every option)

Coverage and lint results are made by the apps, not by Sonar. Run these first, in PowerShell,
from the repository folder:

```powershell
cd backend
npm run test:coverage   # writes backend/coverage/lcov.info (needs MySQL running)
npm run lint:report     # writes backend/reports/eslint.json
cd ..\frontend
npm run test:coverage   # writes frontend/coverage/lcov.info
npm run lint:report     # writes frontend/reports/eslint.json
cd ..
```

Both folders are gitignored, so they are never committed.

> **Why the backend coverage is measured on compiled code.** `npm test` runs the TypeScript
> files through `tsx`, which adds hidden helper code for loading modules. Coverage tools counted
> that helper code as hundreds of extra "branches" on line 1 of every file. `npm run test:coverage`
> therefore compiles the code with TypeScript first (`tsconfig.coverage.json`) and runs the same
> tests on the result. Source maps point every number back to the real `src/*.ts` lines, so the
> report shows only real branches, and real gaps still show up as gaps.

---

## Option A (recommended) — SonarQube Cloud

### A1. Create the account and the two projects (once)

1. Open <https://sonarcloud.io> and choose **Log in with GitHub**.
2. Create an **organization** by importing your GitHub account. Choose the **Free** plan; it is
   free for public repositories. Note the **organization key** (shown in the organization's
   settings), for example `my-github-name`.
3. Click **+ → Analyze new project → create a project manually** and create two projects.
   SonarQube Cloud puts your organization key in front of each project key, so use these keys
   (or change `sonar.projectKey` in the two settings files to match what it gives you):
   - `hamadsamo7772-sketch_notes-app-backend`
   - `hamadsamo7772-sketch_notes-app-frontend`
     If you import the repository instead, choose the **monorepo** setup and enter the same two keys.
4. In **each** project: **Administration → Analysis Method → turn off Automatic Analysis**.
   Automatic Analysis cannot read the coverage reports, and SonarQube Cloud refuses a scanner
   run while it is switched on.
5. Create a token: avatar (top right) → **My Account → Security → Generate token**. Copy it.
   It is shown only once.

### A2. Run a scan (every time you want fresh results)

In a new PowerShell window, from the repository folder:

```powershell
# 1. Put the token in this window only. You paste it at the prompt; it is not shown,
#    not saved to a file and not kept in PowerShell's history.
$secure = Read-Host "Paste your SonarQube Cloud token" -AsSecureString
$env:SONAR_TOKEN = [System.Net.NetworkCredential]::new('', $secure).Password

# 2. Keep the scanner's download (about 60 MB, including a Java runtime) off drive C:.
$env:SONAR_USER_HOME = "E:\sonar-cache"

# 3. Your organization key from step A1.2.
$org = "your-organization-key"

# 4. Scan the backend, then the frontend (run Step 0 before this).
cd backend
npx --yes @sonar/scan@4 "-Dsonar.host.url=https://sonarcloud.io" "-Dsonar.organization=$org"
cd ..\frontend
npx --yes @sonar/scan@4 "-Dsonar.host.url=https://sonarcloud.io" "-Dsonar.organization=$org"
cd ..
```

When it finishes, the scanner prints a link to the results. Close the window afterwards to
forget the token, or run `Remove-Item Env:SONAR_TOKEN`.

- `npx --yes @sonar/scan@4` downloads the official SonarSource scanner the first time it runs.
  Nothing is added to `package.json`.
- Running it again on the same branch updates the results.

### Optional: scan automatically on GitHub

You can later run the same commands in GitHub Actions. Store the token as a repository secret
named `SONAR_TOKEN` (**Settings → Secrets and variables → Actions**), never in the workflow file.
The backend tests need a MySQL service in the workflow. This is not set up in this project.

---

## Option B — SonarQube on your PC with Docker

You need Docker Desktop (not installed on this PC). SonarSource lists **at least 4 GB of RAM**
(8 GB for production) and **30 GB of disk space** for a small installation
([server host requirements](https://docs.sonarsource.com/sonarqube-community-build/server-installation/server-host-requirements)).
This PC has much less free space than that, which is why SonarQube Cloud is the main option.
To keep it off C:, move Docker Desktop's disk image to E: (**Settings → Resources → Disk image
location**).

```powershell
docker run -d --name sonarqube -p 9000:9000 sonarqube:community
```

1. Open <http://localhost:9000> (the first start takes a minute or two). Log in with
   `admin` / `admin` and choose a new password when asked.
2. **Create a local project** twice, using the two project keys from the table above.
3. **My Account → Security → Generate token** (type: Global Analysis Token).
4. Run Step 0, set `SONAR_TOKEN` as in A2 step 1, and set `SONAR_USER_HOME` as in A2 step 2. Then:

```powershell
cd backend
npx --yes @sonar/scan@4 "-Dsonar.host.url=http://localhost:9000"
cd ..\frontend
npx --yes @sonar/scan@4 "-Dsonar.host.url=http://localhost:9000"
cd ..
```

Stop the server with `docker stop sonarqube`, and start it again with `docker start sonarqube`.

---

## Option C — SonarQube installed on your PC (no Docker)

The same RAM and disk requirements as Option B apply.

1. Install Java 21 (for example Eclipse Temurin 21) and check it with `java -version`.
2. Download **SonarQube Community Build** (a zip file) from
   <https://www.sonarsource.com/products/sonarqube/downloads/>.
3. Unzip it to a short path on drive E:, for example `E:\sonarqube`.
4. Start it: `E:\sonarqube\bin\windows-x86-64\StartSonar.bat`, and leave that window open.
5. Follow Option B from step 1 (the address is the same: <http://localhost:9000>).

To stop it, press Ctrl+C in the StartSonar window.

---

## Choosing the JavaScript/TypeScript rules

SonarQube decides which rules run through a **Quality Profile**. It decides whether a scan
"passes" through a **Quality Gate**.

1. **Quality Profiles** (top menu; in SonarQube Cloud it is inside your organization).
   Find the built-in **Sonar way** profile for **TypeScript** (the frontend `.tsx` files use it
   too) and for **JavaScript** (the few `.js`/`.cjs` config files).
2. Built-in profiles cannot be edited. Click **⋯ → Copy** and name the copy
   `Notes App way`.
3. Open the copy and click **Activate More**. Useful extra rules for this project are in these
   groups:
   - **Security hotspots and vulnerabilities**: cookies, CORS, regular expressions, logging of
     sensitive data.
   - **Cognitive Complexity** (S3776): lower the threshold to 15 to keep functions small.
   - **React / accessibility**: rules tagged `react` and `accessibility`.
     Deactivate a rule only when it clashes with a choice this project made on purpose, and write
     the reason in the rule's comment.
4. **⋯ → Set as Default**, or in each project open **Project Settings → Quality Profiles** and
   choose `Notes App way` for TypeScript and JavaScript.
5. **Quality Gate**: keep **Sonar way**. On new code it requires at least 80% coverage, no new
   bugs or vulnerabilities, all security hotspots reviewed, and at most 3% duplicated lines.
   That matches this project's 80% coverage goal.
6. **ESLint results**: `sonar.eslint.reportPaths` imports this project's own ESLint findings.
   They appear as **external issues**, so the strict TypeScript, React Hooks and jsx-a11y rules
   from `eslint.config.*` show up in the same dashboard.
7. **Type information**: `sonar.typescript.tsconfigPaths=tsconfig.json` lets the analyzer read
   the real types, which makes TypeScript rules more accurate.

To ignore a single finding that is a false positive, mark it **Accept** or **False positive** in
the issue view and add a comment. Do not add exclusions to hide real problems.
