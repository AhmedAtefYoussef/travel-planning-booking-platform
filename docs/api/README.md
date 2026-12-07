# API documentation

The live contract is Swagger UI at `http://localhost:3000/api/docs` (brief section 7.1: the backend is
evaluated through Swagger).

| File | What it is |
|---|---|
| [demo-script.md](demo-script.md) | The Swagger call order per role (Administrator, Airline moderator, Hotel moderator, Traveller) with bodies and expected statuses. Start here for the Milestone 1 demo. |
| [openapi.json](openapi.json) | The exported OpenAPI 3 document, for reading without running the API. |
| [conventions.md](conventions.md) | Rules every module follows: errors, validation, pagination, authentication, Swagger. |

`openapi.json` is the committed contract, and the frontend generates its typed API client from it (`npm run api:types`).
Refresh it with `npm run openapi:export` (in `backend/`) in the same PR that changes an endpoint or DTO: the
`openapi-contract` CI job generates the document from the code (`npm run openapi:generate`), checks it
(`npm run openapi:check`) and **fails when this file differs from it**, listing the operations that changed. The
generated document is also published as the `openapi` workflow artifact.
