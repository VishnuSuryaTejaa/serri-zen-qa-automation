# Zen Dashboard – QA Automation & Bug Hunt (Candidate ID: Vishnu)

Playwright + TypeScript test suite for the Serri **Zen Dashboard** beta
(`https://app.beta.serri.co.in`), covering the People, Templates and Campaigns
modules, plus API-level tests and a headless bug-evidence capture run.

Deliverables in this repository:

| Item | Where |
|------|-------|
| UI end-to-end flows (Task 1) | `tests/login.spec.ts`, `tests/templates.spec.ts`, `tests/contacts.spec.ts`, `tests/campaigns.spec.ts` |
| API tests (Task 4 bonus) | `tests/api/*.api.spec.ts` |
| Page objects / helpers | `pages/`, `utils/` |
| Bug evidence (screenshots + API/console captures, named by Bug ID) | `evidence/` – produced by `evidence/capture.spec.ts` |
| Bug reports (PDF + spreadsheet) and strategy note | sent alongside this repo (`Vishnu_Bug_Reports.pdf/.xlsx`, `Vishnu_Strategy_Note.pdf`) |

## 1. Prerequisites

* Node.js 18+ (developed on Node 24)
* npm

## 2. Setup

```bash
npm install
npx playwright install chromium
cp .env.example .env        # then fill in the credentials you were given
```

`.env` (git-ignored) is the **only** place credentials live; nothing is hardcoded.

| Variable | Meaning |
|----------|---------|
| `ZEN_BASE_URL` | Dashboard URL, default `https://app.beta.serri.co.in` |
| `ZEN_API_URL` | API base, default `https://api.beta.serri.co.in` |
| `ZEN_USERNAME` / `ZEN_PASSWORD` | Shared QA account |
| `CANDIDATE_ID` | Prefix for everything the suite creates (`Vishnu`) |
| `ZEN_WABA_ACCOUNT` | Optional, display name of the sending account (default `test`) |

## 3. Running

```bash
npm test                 # everything, headless: auth setup -> UI flows -> API tests
npm run test:ui-flows    # only the 4 UI flows (chromium project)
npm run test:api         # only the API tests
npm run test:headed      # watch the UI flows in a visible browser
npm run report           # open the HTML report of the last run
npm run evidence         # re-reproduce every reported bug and refresh evidence/*.png|json
npm run typecheck
```

Last full run (20 Dec 2026, headless Chromium 161): **33 passed, 1 skipped (campaign send – see Known blockers)**.
Traces, videos and screenshots are kept for failures under `test-results/`.

### Continuous integration

`.github/workflows/playwright.yml` runs type-check + the full suite on demand (Actions > "Playwright suite" >
Run workflow) against the beta environment and uploads the HTML report and traces as artifacts.
It reads the credentials from the repository secrets `ZEN_USERNAME` and `ZEN_PASSWORD`, which must be
created first; nothing is in the code.

## 4. How the suite is built

* **Auth once, reuse everywhere** – `tests/auth.setup.ts` logs in through the real form and stores the
  session (`playwright/.auth/user.json`, git-ignored). UI and API projects depend on it.
  `tests/login.spec.ts` deliberately starts from an empty storage state to test the login form itself.
* **Page objects** – `pages/LoginPage.ts`, `ContactsPage.ts`, `TemplatesPage.ts`, `CampaignsPage.ts`,
  `DashboardPage.ts` (all extend `AppShell`). Selectors are role / placeholder / label based; no XPath, no CSS chains.
* **No sleeps** – every action that triggers a request waits for that request
  (`page.waitForResponse` on `/api/v2/contacts/list`, `/api/v2/template/...`, `/project/v2/campaign/...`)
  or on a web-first assertion.
* **Own data only** – `utils/naming.ts` prefixes every entity with the Candidate ID and a per-run id
  (`Vishnu_contact_<runid>`, `vishnu_tpl_<runid>`), and phone numbers are generated per run, so assertions
  never depend on other candidates' or pre-loaded data and never modify it. Nothing is deleted.
* **API tests** use Playwright's `request` context with the bearer token from the stored session
  (`utils/api.ts`); unauthenticated / malformed-token cases are covered too.
* **Expected-fail tests** pin reproduced bugs so the suite documents them without going red:
  `tests/api/contacts.api.spec.ts` (BUG-03 mixed-case name search, BUG-11 surname search) and
  `tests/api/templates.api.spec.ts` (BUG-01 no approved template). When a bug is fixed the test
  reports "expected to fail but passed" – remove the `test.fail()` line.

### The four flows

| # | Flow | Main assertions |
|---|------|-----------------|
| 1 | Login + dashboard (`login.spec.ts`) | lands in the app, `/account/me` returns the configured user, nav links to all 3 modules |
| 2 | Templates (`templates.spec.ts`) | create `vishnu_tpl_<run>` with `{{1}}`/`{{2}}` + samples, assert it appears in My Templates with category/type/status; search; name validation; duplicate-name rejection |
| 3 | Contacts (`contacts.spec.ts`) | create `Vishnu_contact_<run>`, find it by phone, name-prefix search returns only matching rows, empty search, phone de-duplication, phone-length validation |
| 4 | Campaigns (`campaigns.spec.ts`) | list + search; broadcast wizard CSV audience upload (prefixed names from the reference CSV) reaches the template step with N contacts selected; full send flow (skips at the template step while blocked) |

## 5. Known blockers in the beta environment

* **BUG-01** – every template submitted to the mock BSP ends in `Failed`
  (`[190/0] Token not authorized for this business account`), so no template is ever `Approved`.
* **BUG-02** – consequently the campaign wizard offers "No templates available" and a campaign cannot be
  attached to a template or fired. The end-to-end campaign test is fully written and `test.skip`s with
  this reason at runtime; it will run the remaining steps automatically once a template is approved.

Full details, steps and evidence are in the bug report and `evidence/`.

## 6. Repository layout

```
pages/        page objects (AppShell, Login, Contacts, Templates, Campaigns, Dashboard)
tests/        auth.setup.ts + one spec per module; tests/api/ for API tests
utils/        env (dotenv), naming (prefix/run id/phones), csv (audience files), api (request helpers)
data/         sample of the reference CSV (audience files are built from it); full CSV is git-ignored
evidence/     BUG-xx screenshots + .json captures, and the capture spec/config that produce them
playwright.config.ts
```
