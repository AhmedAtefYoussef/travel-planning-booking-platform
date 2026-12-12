# Contributing

This guide is the team's working agreement for brief section 10 (Git and GitHub workflow) and section 11 (AI usage). The team leader checks the rules below in review; there is no automated pipeline. The Definition of Done and the [review checklist](docs/process/review-checklist.md) are checked in review. The team leader (@AhmedAtefYoussef) is the only reviewer and the only person who merges.

## Branches

| Branch | Purpose |
|---|---|
| `main` | Stable milestone releases only. Receives merges from `develop` (or `release/*`, `hotfix/*`). |
| `develop` | Integration branch. Every feature PR targets it. |
| `feature/<REQ-ID>-<desc>` | New work for one requirement, e.g. `feature/FLT-11-flight-search` |
| `fix/<REQ-ID>-<desc>` | Bug fix, e.g. `fix/FLT-22-seat-hold-race-condition` |
| `refactor/<desc>`, `docs/<desc>`, `chore/<desc>`, `test/<desc>` | Supporting work |

`<REQ-ID>` must be an ID from the official workbook (see `docs/requirements/requirements.json`, e.g. `ACC-07a`, `GEN-01-B`) or the Jira key (`TRVL-132`) for setup tasks.

```bash
git checkout develop && git pull origin develop
git checkout -b feature/FLT-11-flight-search
# ...work, commit...
git push -u origin feature/FLT-11-flight-search
```

Sync with `develop` often (`git pull --rebase origin develop`). Resolve conflicts carefully and never drop a teammate's work.

**Never rewrite history someone else depends on.**
- Rebase and force-push (`--force-with-lease`, never plain `--force`) only on your own branch, and only while no one else has built on it.
- Do not force-push a teammate's branch, a branch another PR is stacked on, `develop` or `main`. To update one of those, merge `develop` into it (`git merge origin/develop`) and push normally.
- Before pushing a conflict resolution, check that every one of the teammate's changes is still there (`git diff origin/develop...HEAD`).
- A PR merges only when every required check is green. If a check is wrong, fix the check in its own PR; do not merge past it.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/) with a module scope, plus the requirement ID at the end:

```
feat(flights): add round-trip search [FLT-12]
fix(hotel-bookings): prevent double booking of a room night [HTL-18]
docs(api): document booking endpoints
```

The allowed scopes are listed in `commitlint.config.cjs`. The husky `commit-msg` hook rejects vague messages such as `update` or `fix` before they reach GitHub, and the `pre-commit` hook formats and lints the files you staged.

## Pull requests

1. Open the PR into `develop` and fill in every section of the template: Summary, Jira key, requirement IDs, `AI-assisted: yes/no`, Swagger test steps, and the checklist. Use a Conventional Commit title and cite the requirement IDs (for example `feat(flights): add round-trip search [FLT-12]`).
2. Before pushing, run `npm run check:repo` at the repository root (guard rails, AI log format, traceability matrix) and the checks in the README: in `backend/` `npm run verify`; in `frontend/` `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Update the requirement's row in `docs/requirements/traceability.md`, and `docs/api/openapi.json` with `npm run openapi:export` after an endpoint or DTO change.
3. Request a review from the team leader (@AhmedAtefYoussef). They are the only reviewer and the only person who merges. **Do not press Merge yourself.** Check your own diff against [docs/process/review-checklist.md](docs/process/review-checklist.md) first.
4. Keep PRs small: one requirement per PR, opened early, branched from the latest `develop`. Merge `develop` into your branch regularly and keep every other member's work when resolving conflicts.
5. Never commit `.env` files or secrets; add a prompt entry to `AI_PROMPTS.txt` whenever AI materially helped.
