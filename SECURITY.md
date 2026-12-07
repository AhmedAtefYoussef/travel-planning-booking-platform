# Security policy

This is a university project (GIU Software Project I, Winter 2026). It runs with Stripe **test mode** only and holds no real payment data.

## Reporting a vulnerability

Please report suspected vulnerabilities privately through GitHub: **Security → Report a vulnerability** on this repository. Do not open a public issue. Include the affected endpoint or page, the steps to reproduce, and the impact you expect. The team leader acknowledges reports within a few days.

## What is in place

- Cookie-only sessions (httpOnly, SameSite, Secure in production); no tokens in browser storage (ACC-19).
- Server-side validation and authorization on every route (GEN-13); stub authentication is refused in production and on requests forwarded by a proxy.
- CI: gitleaks, CodeQL (security-extended), dependency review, `npm audit`, actions pinned to commit SHAs, Dependabot version and security updates.
