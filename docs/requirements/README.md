# Requirements

- `requirements.json`: every requirement ID from the official workbook (104 mandatory, 11 bonus), generated
  from `Technical Requirements.xlsx`. The workbook stays authoritative; regenerate this file if it changes.
  It is the list of valid IDs for branch names, PR descriptions and Swagger summaries.
- `traceability.md`: requirement ID -> endpoint(s) -> owner -> Jira key -> status for all 115 IDs. Update your row in the PR that implements it. CI fails if an ID is missing, duplicated or unknown.

Per-requirement endpoint, schema, rule and error detail: [specification.md](specification.md).
