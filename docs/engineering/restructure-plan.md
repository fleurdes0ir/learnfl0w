# Repository Restructure Plan

> **Status:** Done | **Owner:** LearnFl0w | **Created:** 2026-12-25
> **Decision record:** [ADR-0013](../adr/0013-praktik-monorepo-dan-modul-domain.md)
> **Audience:** every human and AI coding agent working in this repository.

This plan keeps the current monorepo layout (`backend/`, `frontend/`, `langflow/`, `infra/`, `docs/`, `data/`) and applies industry practices inside it. The goal is a clean repository with fewer merge conflicts. **No app folder is renamed or moved.**

Read sections 1 to 4 before you start. Then do **one task from section 6 per branch and PR**.

---

## 1. Goals and non-goals

**Goals**

1. Fewer merge conflicts when several developers or agents work in parallel.
2. Clear ownership per directory (`CODEOWNERS`).
3. A clean, predictable layout: every kind of file has one home.
4. Zero behavior change. Product, API, database schema, and flows stay the same.

**Non-goals**

- No rename of `backend/`, `frontend/`, or `langflow/` (no `apps/` folder). The cost (broken branches, path churn, unverified cloud deploy) is higher than the gain. See ADR-0013.
- No split into several repositories (ADR-0001 still valid).
- No monorepo build tool (Nx, Turborepo, Bazel). `make` stays the single task runner.
- No new features, no dependency upgrades, no API changes, no schema changes.
- Never edit applied Alembic migrations.

---

## 2. Analysis of the current repository

Snapshot taken on 2026-12-25 from branch `chore/test-evidence` (310 tracked files).

### 2.1 What is already good (keep it)

- One monorepo with one folder per deployable service. Common industry layout for small and mid-size teams.
- `frontend/src/features/<name>/` is already feature-based.
- `docs/` already follows a docs-as-code structure: `product/`, `specs/`, `adr/`, `architecture/`, `engineering/`, `operations/`.
- CI already uses path filters per service; branch policy is enforced.

### 2.2 Conflict hotspots (files changed most often since 2026-10-01, all branches)

| Changes | File | Why it conflicts | Fix |
|---|---|---|---|
| 21 | `docs/evidence/TEST_RESULTS.md` | One shared log, every run appends to it | One file per run (T1.4) |
| 11 | `frontend/src/lib/i18n/id.ts` | One 362-line dictionary for all features | i18n per feature (T4.1) |
| 11 | `backend/app/services/conversation.py` | 366-line service with many concerns | Split after module move (T3.8) |
| 10 | `backend/app/models/__init__.py` | Central import list, every new model edits it | Model auto-discovery (T3.1) |
| 8 | `backend/app/api/v1/router.py` | Central router list | Sorted module registry (T3.1) |
| 8 | `docs/specs/README.md` | Hand-maintained index table | Append-only rows (rule R6) |
| 8 | `.github/workflows/ci.yml` | One workflow file for every service | One workflow per service (T2.2) |
| n/a | `frontend/src/lib/api/schema.d.ts`, `package-lock.json` | Generated files merged by hand | Regenerate, never hand-merge (T1.2) |

### 2.3 Structural problems

1. **Machine contracts live in `docs/api/`.** `openapi.yaml`, `internal-tools.openapi.yaml`, and `roadmap.schema.json` are build inputs (frontend `gen:api`, CI path filter), not prose documentation.
2. **Backend is layer-based.** One feature touches `api/v1/`, `services/`, `models/`, `schemas/`, plus two central registry files. Two people on two different features still edit the same files.
3. **No `.gitattributes`.** No line-ending rule, no generated-file marking.
4. **`CODEOWNERS` is fully commented out.** No automatic reviewer and no ownership signal.
5. **Root clutter.** Untracked working files at the root: `INSTRUKSI_*.md`, `PROJECT_SUMMARY.md`, `checklist-screenshot-uas.md`, billing CSV exports.
6. **Stale branches.** 8 remote branches are not merged into `dev` (for example `fix/remove-9router`, `chore/unified-cicd`, `feat/terraform-gcp`).
7. **Frontend pre-commit gap.** Pre-commit runs `ruff` for the backend but no Prettier for the frontend, so formatting-only diffs collide.

---

## 3. Target layout

Only the marked items change. Everything else stays where it is.

```text
.
├── backend/
│   ├── app/
│   │   ├── core/              # config, logging, errors (shared)
│   │   ├── db/                # engine, session, base
│   │   │   └── registry.py    # NEW: model auto-discovery
│   │   ├── auth/              # hashing, JWT, RBAC dependencies (shared)
│   │   ├── ai/                # dialog/, langflow/, guardrails/, tools/, embeddings/, schemas/ (unchanged)
│   │   ├── modules/           # NEW: one folder per business domain
│   │   │   ├── accounts/      #   router.py service.py models.py schemas.py
│   │   │   ├── analytics/
│   │   │   ├── catalog/       #   + link_checker.py
│   │   │   ├── conversations/
│   │   │   ├── profile/
│   │   │   └── roadmaps/
│   │   ├── api/               # health.py, internal_tools.py, v1/router.py (registry only)
│   │   └── main.py
│   │   # REMOVED at the end: app/models/, app/services/, app/schemas/, api/v1/<domain>.py
│   ├── migrations/            # unchanged
│   ├── scripts/               # unchanged
│   └── tests/
│       ├── modules/<name>/    # NEW: mirrors app/modules/
│       └── ai/                # unchanged
├── frontend/
│   └── src/
│       ├── features/<name>/i18n.id.ts   # NEW: per-feature strings
│       └── lib/i18n/          # common.id.ts + id.ts (merge only)
├── langflow/                  # unchanged
├── contracts/                 # NEW: was docs/api/ machine files
│   ├── openapi.yaml
│   ├── internal-tools.openapi.yaml
│   ├── roadmap.schema.json
│   └── README.md              # how to change a contract, who reviews
├── data/seed/                 # unchanged
├── infra/                     # unchanged
├── scripts/                   # unchanged
├── docs/
│   ├── api/langflow-flows.md  # prose stays in docs
│   ├── evidence/runs/         # NEW: one file per test run
│   └── ...                    # unchanged
├── .github/workflows/         # backend.yml, frontend.yml, langflow.yml, ci-ok, branch-policy.yml
├── .gitattributes             # NEW
└── (root files unchanged: Makefile, docker-compose*.yml, AGENTS.md, README*.md)
```

**Why `contracts/` at the root and not `packages/contracts/`:** there is only one shared package. A `packages/` folder with one child is ceremony. If a second shared package ever appears, move both then.

**Backend module rule (after this plan):** a new business feature is a new folder in `backend/app/modules/`. Cross-cutting code stays in `core/`, `db/`, `auth/`, `ai/`. A module may import from shared folders and from another module's `service.py` only. It must not import another module's `models.py` or `router.py` directly.

---

## 4. Rules for every agent and developer

- **R1. One task per branch.** Branch name `chore/restructure-<task-id>-<topic>`, for example `chore/restructure-t3.2-analytics`. PR into `dev`. Squash merge.
- **R2. Moves are pure.** A PR that moves files contains `git mv` plus the minimum import and path fixes. No refactor, no reformat, no symbol rename in the same PR, so Git shows renames and not delete plus add.
- **R3. Never hand-merge generated files.** On conflict in `schema.d.ts`, `package-lock.json`, or any lockfile: take either side, then regenerate (`npm run gen:api`, `npm install`). Commit the regenerated file.
- **R4. Shared registries are append-only and sorted.** When a central list cannot be removed, add one entry per line in alphabetical order. Never reorder existing lines.
- **R5. Docs follow code in the same PR.** Every path change updates `AGENTS.md`, `backend/AGENTS.md`, `frontend/AGENTS.md`, `README*.md`, `CONTRIBUTING.md`, and every doc that names the old path. Check with `git grep -n "<old-path>"`. The result must be empty, except inside `docs/evidence/` and `docs/adr/` (historical records stay as written).
- **R6. Index tables.** In `docs/specs/README.md`, `docs/adr/README.md`, and `docs/evidence/TEST_RESULTS.md`, add new rows at the end in ID or date order. Do not edit other rows in the same PR.
- **R7. Gates.** `make check` must pass. Backend tasks also need `make up && make migrate && make seed && make smoke`. Report the real output in the PR.
- **R8. Hard rules from `AGENTS.md` still apply.** No secrets, no migration edits, no new dependency without a reason in the PR, no weakened auth or guardrails.
- **R9. When this plan does not match reality, stop.** If a path, file, or count here is wrong, fix this plan in the same PR or ask. Do not improvise a different layout.

---

## 5. Phase overview

```mermaid
flowchart LR
    P0["P0 Prepare"] --> P1["P1 Hygiene"]
    P1 --> P2["P2 Contracts and CI"]
    P2 --> P3["P3 Backend modules"]
    P2 --> P4["P4 Frontend i18n"]
    P3 --> P5["P5 Docs closeout"]
    P4 --> P5
```

P1 tasks are independent and can run in parallel. P3 and P4 run in parallel: different services, different owners.

---

## 6. Tasks

Each task lists steps and acceptance criteria. Check off the criteria in the PR description.

### P0: Prepare

**T0.1 Approve.** Team accepts ADR-0013 (status `Diterima`) and sets this plan to `Active`.

**T0.2 Clean branches.** For each unmerged remote branch: merge into `dev`, or close and delete.
- [ ] `git branch -r --no-merged origin/dev` lists only `origin/main` and branches of this plan.

**T0.3 Tag the baseline.** Tag `dev` as `pre-restructure`.
- [ ] Tag pushed. `make check` green on the tag.

### P1: Hygiene

**T1.1 Add `.gitattributes`.**
```gitattributes
* text=auto eol=lf
*.sh text eol=lf
frontend/src/lib/api/schema.d.ts linguist-generated=true -diff
frontend/package-lock.json linguist-generated=true -diff
langflow/flows/*.json linguist-generated=true
```
- [ ] Line-ending renormalization (`git add --renormalize .`) committed as its own commit, no content change.

**T1.2 Generated-file check.** Add a CI step in the frontend job: `npm run gen:api` then `git diff --exit-code src/lib/api/schema.d.ts`. Document rule R3 in `docs/engineering/git-workflow.md`.
- [ ] CI fails when the OpenAPI file changes without a regenerated `schema.d.ts`.

**T1.3 Enable `CODEOWNERS`.** Replace placeholders with real GitHub usernames. Both owners own `docs/api/` (later `contracts/`) and `.github/`.
- [ ] GitHub shows code owners on a test PR.

**T1.4 Split the evidence log.** *(Deferred until `chore/test-evidence` merges into `dev`.)* Move each section of `docs/evidence/TEST_RESULTS.md` into `docs/evidence/runs/YYYY-MM-DD-<topic>.md`. Keep `TEST_RESULTS.md` as a short index of links (rule R6).
- [ ] No content lost (word count before and after differs only by headings and links).

**T1.5 Root cleanup.** Move untracked working files (`INSTRUKSI_*.md`, `PROJECT_SUMMARY.md`, `checklist-screenshot-uas.md`) to `docs/evidence/raw/` or delete them. Never commit the billing CSVs: they contain account data. Add `*.csv` at root and `INSTRUKSI_*.md` to `.gitignore` if they keep appearing.
- [ ] `git status --short` shows no stray files at the root.

**T1.6 Frontend pre-commit.** Add a Prettier hook limited to `^frontend/`.
- [ ] `pre-commit run --all-files` passes with no changes.

### P2: Contracts and CI

**T2.1 Move machine contracts.** `git mv docs/api/openapi.yaml docs/api/internal-tools.openapi.yaml docs/api/roadmap.schema.json contracts/`. Keep `docs/api/langflow-flows.md` in `docs/`. Add `contracts/README.md`: change process, both owners review, regenerate clients.

Update:
- `frontend/package.json` script `gen:api`: `../docs/api/openapi.yaml` becomes `../contracts/openapi.yaml`.
- CI path filters: replace `docs/api/openapi.yaml` with `contracts/**` for frontend, add `contracts/**` to backend.
- Docstrings in `backend/app/ai/schemas/roadmap.py` and `backend/app/api/internal_tools.py`.
- `AGENTS.md` source-of-truth table, `docs/README.md`, and every spec or doc that links the old path (rule R5).
- [ ] `git grep -nE "docs/api/(openapi|roadmap|internal-tools)"` is empty outside `docs/evidence/` and `docs/adr/`.
- [ ] `npm run gen:api` produces no diff. `make check` green.

**T2.2 Split CI per service.** Split `ci.yml` into `backend.yml`, `frontend.yml`, `langflow.yml`, each with `on.pull_request.paths`. Keep `deploy.yml` and `branch-policy.yml`. Add one always-running `ci-ok` job (or workflow) that is the only required status check, so skipped workflows never block a merge. Update branch protection in GitHub settings.
- [ ] A PR touching only `frontend/` runs only frontend, `ci-ok`, and branch policy.
- [ ] A failing service workflow makes `ci-ok` fail.

### P3: Backend domain modules (one module per PR)

**T3.1 Add registries first (no module moved yet).**
- `app/db/registry.py`: import every `app.modules.<name>.models` with `pkgutil`, so Alembic and SQLAlchemy see all models. Alembic `env.py` imports the registry. `app/models/__init__.py` keeps working during the transition.
- `app/api/v1/router.py`: include routers from a sorted tuple of modules (rule R4).
- [ ] `alembic revision --autogenerate` on a migrated DB produces an empty migration (proves no model is lost). Delete that file, do not commit it.

**T3.2 to T3.7 Move one domain per PR**, least coupled first:

| Task | Module | From |
|---|---|---|
| T3.2 | `analytics` | `api/v1/analytics.py`, `services/analytics.py`, `models/analytics.py`, matching schema |
| T3.3 | `catalog` | `api/v1/catalog.py`, `services/catalog.py`, `services/link_checker.py`, `models/catalog.py`, matching schema |
| T3.4 | `profile` | `api/v1/profile.py`, `services/profile.py`, `models/profile.py`, matching schema |
| T3.5 | `accounts` | `api/v1/auth.py`, `services/auth.py`, `models/user.py`, matching schema |
| T3.6 | `roadmaps` | `api/v1/roadmaps.py`, `services/roadmap.py`, `models/roadmap.py`, matching schema |
| T3.7 | `conversations` | `api/v1/conversations.py`, `services/conversation.py`, `services/ai.py`, `models/conversation.py`, `models/ai.py`, matching schema |

`app/auth/` (hashing, JWT, RBAC) stays shared. Only the account endpoints and service move to `modules/accounts/`. Check `services/ai.py` and `models/ai.py` before T3.7: if other modules use them, move them to `app/ai/` instead.

For each module:
1. `git mv` files into `app/modules/<name>/` as `router.py`, `service.py`, `models.py`, `schemas.py` (extra files keep their name).
2. Fix imports. Add a re-export shim at the old path only if another module still imports it.
3. Move matching tests into `tests/modules/<name>/`.
4. No logic change.
- [ ] `make check` green. Coverage not lower than before.
- [ ] `alembic revision --autogenerate` still empty.

**T3.8 Split the conversation service.** *(Deferred — keep single file until it grows or causes conflicts.)* Separate PR, after T3.7. Split `modules/conversations/service.py` (366 lines) by concern, for example session lifecycle vs dialog turn handling. Behavior unchanged, tests unchanged except imports.
- [ ] No file in `modules/conversations/` above 250 lines.

**T3.9 Remove shims and old layer folders.** Delete `app/models/`, `app/services/`, `app/schemas/`, and the domain files in `api/v1/`. Update the repo map in `backend/AGENTS.md` and root `AGENTS.md`.
- [ ] `git grep -nE "app\.(models|services|schemas)" backend` is empty.

### P4: Frontend i18n split (parallel with P3)

**T4.1 Strings per feature.** Move each feature's keys from `src/lib/i18n/id.ts` into `src/features/<name>/i18n.id.ts`. Shared strings go to `src/lib/i18n/common.id.ts`. `src/lib/i18n/id.ts` only merges the files, one import per line, sorted (rule R4). Can be split into one PR per feature.
- [ ] Merged dictionary type is identical: typecheck passes, no key renamed.
- [ ] `npm test` and `npm run build` green.

### P5: Docs closeout

**T5.1** Update `docs/architecture/overview.md` repo map and `docs/engineering/coding-standards.md` (backend module rule from section 3).
**T5.2** Set ADR-0013 to `Diterima` if not done, and this plan to `Done`.
**T5.3** Tag `dev` as `post-restructure`, then release `dev` to `main` through the normal release flow.
- [ ] A fresh agent session following `AGENTS.md` finds every file it names.

---

## 7. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Alembic loses a model after a module move | Empty autogenerate check in T3.1 and every T3.x |
| Circular imports between modules | Module rule in section 3: import only another module's `service.py` |
| Skipped CI workflows block merges | Single required `ci-ok` check (T2.2) |
| Agents follow stale paths | Rule R5 grep check; `AGENTS.md` updated in the same PR |
| Open branches conflict with module moves | T0.2 first; move one module per PR, so each conflict stays small |

## 8. Rollback

Every task is one squash commit on `dev`. Roll back with `git revert <sha>` in a `fix/` branch. For a full rollback, compare against the `pre-restructure` tag.
