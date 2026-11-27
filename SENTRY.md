# Sentry Observability Runbook

Error reporting and performance tracing for Caluno. Shared configuration lives in
`packages/observability` (`@repo/observability`) and is consumed by both apps.

## What runs where

- **Sentry SaaS, EU-hosted** (data residency: EU). One organization, two projects:
  - `caluno-frontend` — Next.js app (`apps/frontend`), via `@sentry/nextjs`
  - `caluno-backend` — NestJS API (`apps/backend`), via `@sentry/nestjs`
- **Environments**: `development`, `staging`, `release`, `production` (resolved
  in `packages/observability/src/environments.ts`; explicit env var wins,
  otherwise derived from `NODE_ENV`).
- **Sentry Relay** (`packages/infra/modules/environment/sentry_relay.tf`), one
  per environment on Scaleway, in managed mode. Every SDK sends to the Relay,
  which applies the PII rules and only then forwards to Sentry. See
  [Personal data](#personal-data).
- Browser events go to `/sentry-tunnel` (`apps/frontend/src/app/sentry-tunnel`),
  a route handler that forwards only the envelope body to the server-side DSN
  host. This gets past ad blockers, and it keeps the visitor's IP away from
  Relay: Relay always passes the caller's IP on to Sentry
  (`X-Forwarded-For` and the envelope's `forwarded_for`), so the caller must be
  our server, never the browser.
- Frontend → backend distributed tracing: `sentry-trace`/`baggage` headers are
  attached to requests matching `TRACE_PROPAGATION_TARGETS`
  (`packages/observability/src/trace.ts`).

## Local testing

The SDK is **fully disabled without a DSN** (`enabled: Boolean(dsn)` in
`buildBaseOptions`), so local dev is Sentry-free by default.

To test end-to-end:

1. Create a personal test project in Sentry (or reuse a sandbox) and copy its DSN.
2. Frontend: set `NEXT_PUBLIC_SENTRY_DSN` in `apps/frontend/.env.local`.
   Backend: set `SENTRY_DSN` in `apps/backend/.env`.
3. Trigger a test error:
   - Frontend: add a temporary button that throws on click.
   - Backend: add a temporary `throw new Error(...)` in a resolver.
4. Confirm the event appears in the test project, then **remove the test code**
   and unset the DSN before committing.

## How releases work

- The release name is the git SHA: `${{ github.sha }}`.
- The release is **created during the Docker build**: `sentry-cli` uploads source
  maps inside the image build (BuildKit secret `sentry_auth_token`, mounted from
  the `SENTRY_AUTH_TOKEN` Actions secret), and the source maps are deleted from
  the image afterwards — they never ship to production.
- After the images are built, the `sentry-finalize-release` job in
  `cd-staging.yml` / `cd-production.yml` runs `sentry-cli releases set-commits
  --auto` (associates commits, enables suspect commits) and `sentry-cli releases
  finalize`. The job is `continue-on-error: true` — release bookkeeping must not
  fail the deploy pipeline.
- `SENTRY_RELEASE` is **baked into the runner images** (`ENV SENTRY_RELEASE`
  from the CI build arg), so runtime events carry the release tag matching the
  image SHA — no extra deployment wiring needed.

## Environment variables

| Variable                                | Where set                                                                              | Public vs secret                                               |
| --------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `NEXT_PUBLIC_SENTRY_DSN`                | GitHub Actions variable (build arg); local `.env.local` for testing                    | **Public by design** — ships in the client bundle              |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT`        | GitHub Actions build arg (staging/production)                                          | Public                                                         |
| `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | Optional, local `.env.local` / CI                                                      | Public                                                         |
| `NEXT_PUBLIC_SENTRY_REPLAY_ENABLED`     | Optional, local `.env.local` / runtime env                                             | Public                                                         |
| `SENTRY_DSN`                            | Runtime env (backend; frontend server runtime, falls back to `NEXT_PUBLIC_SENTRY_DSN`) | Server-side only (not secret, but never exposed to the client) |
| `SENTRY_ENVIRONMENT`                    | Runtime env                                                                            | Server-side only                                               |
| `SENTRY_RELEASE`                        | CI build arg + runtime env                                                             | Not secret                                                     |
| `SENTRY_TRACES_SAMPLE_RATE`             | Optional, runtime env                                                                  | Server-side only                                               |
| `SENTRY_ORG`                            | GitHub Actions variable                                                                | Not secret                                                     |
| `SENTRY_PROJECT_FRONTEND`               | GitHub Actions variable                                                                | Not secret                                                     |
| `SENTRY_PROJECT_BACKEND`                | GitHub Actions variable                                                                | Not secret                                                     |
| `SENTRY_AUTH_TOKEN`                     | GitHub Actions **secret** — org:ci for source maps, releases and release finalization  | **Secret** — never commit, never set locally                   |
| `SENTRY_PII_TOKEN`                      | GitHub Actions **secret** — project:read/write + org:read for the scrubbing sync/check | **Secret** — never commit, never set locally                   |

## Sampling knobs

All sampling logic lives in `@repo/observability`
(`packages/observability/src/sampling.ts`):

- Per-environment default trace sample rates: development `1.0`, staging `0.5`,
  production `0.1`.
- `*_TRACES_SAMPLE_RATE` (`NEXT_PUBLIC_…` for the browser, plain for server
  runtimes) overrides the default; must be a number in `0..1`, invalid values are
  ignored.
- Health-check and noise transactions (`/api/health`, `healthz`, `readiness`,
  `favicon.ico`) are always dropped (sample rate `0`).
- Browser noise (ResizeObserver loops, aborted fetches, extension errors) is
  dropped via `ignoreErrors` (`src/ignore-errors.ts`); expected GraphQL error
  codes (`FORBIDDEN`, `NOT_FOUND`, …) are filtered out and never create issues.

## Alert triage flow

1. New issue in **production** → check the **release** and **environment** tags
   first (is it new in this release? staging-only noise?).
2. Read the stack trace — source maps are uploaded per release, so traces are
   mapped to original TypeScript.
3. Open the **trace view** to correlate frontend spans with the backend
   transaction (distributed tracing via the propagated headers).
4. Assign per the issue **ownership rules** configured in Sentry.

## Adding context in new code

- **Backend**: inject `ObservabilityService` (from `shared/observability`) —
  never import `@sentry/nestjs` directly in domain code. Available:
  `setUser({ id })`, `captureException(error)`, `startSpan(...)`,
  `withIsolationScope(...)`.
- **Frontend**: `Sentry.setUser({ id })` from `@sentry/nextjs`.
- **User context is the id only — never email or name.** `sendDefaultPii` is
  `false` and `beforeSend` scrubs auth/cookie headers. Error events keep
  `{ id }`; the Relay hashes it. Transaction events drop the user object
  entirely, because Relay copies `user.id` into the transaction item header
  before PII processing. Transaction-level user correlation is therefore lost;
  error events keep the hashed id.
- **The id is pseudonymous personal data, not anonymous data.** A raw user id
  is a unique identifier we can link to a person, so it must not be sent to
  Sentry; the hash keeps events correlatable without exposing the raw value.
  Raw ids in `extra`, contexts, tags and span attributes are filtered/hashed;
  do not treat the hash as anonymization. Environments without the Relay are
  not PII-compliant for `setUser`; require the Relay in staging, release and
  production.

## Personal data

Error reports must not carry volunteers' personal data to Sentry. Three layers:

Implementation, coverage matrix and known limitations:
[`packages/infra/sentry/README.md`](packages/infra/sentry/README.md).

1. **SDK** (`packages/observability/src/options.ts`, `scrub.ts`): no user info,
   cookies, bodies, query data or GraphQL variables; auth and forwarding headers
   filtered; query strings, fragments and share-link tokens redacted from
   request, breadcrumb, message, exception, context, extra, tag, transaction and
   span strings; emails and IPv4 addresses replaced in string fields; raw ids
   in arbitrary context/extra data filtered; user reduced to the id. The SDK
   runs with `traceLifecycle: 'static'` so `beforeSendTransaction` actually
   runs (streamed spans bypass it and put span names in the envelope header).
   The tunnel also scrubs the envelope's `trace.transaction` and drops
   `forwarded_for`/`remote_addr`.
2. **Tunnel**: the browser never talks to Relay or Sentry directly, so its IP
   stays with us (see above).
3. **Relay** applies `packages/infra/sentry/relay-pii-config.json` plus
   Sentry's default scrubbers and "Prevent storing IP addresses" before
   forwarding: IP addresses and user email/name removed, error-event `user.id`
   and span user ids hashed, emails, IPs, card numbers, IBANs, bearer tokens and
   the known share-link path tokens replaced in the selected fields and strings.
   Managed Relays fetch these rules from the Sentry project settings, so the
   JSON file only takes effect once synced:

   ```bash
   SENTRY_PII_TOKEN=… SENTRY_ORG=… bun packages/infra/sentry/sync-scrubbing.ts --check
   SENTRY_PII_TOKEN=… SENTRY_ORG=… bun packages/infra/sentry/sync-scrubbing.ts
   ```

   `SENTRY_PII_TOKEN` needs `project:read` (for `--check`), `project:write` (for
   the update) and `org:read`. The `SENTRY_AUTH_TOKEN` org token (`org:ci`) is
   for source maps and releases only; it cannot read or write project settings.
   Run the write after every change to the JSON file, and never edit those
   settings in the Sentry UI. The deploy `plan` job runs `--check` with
   `SENTRY_PII_TOKEN` and fails the deploy on drift; the write can be run with
   the **Sync Sentry scrubbing settings** workflow or the command above.

   Relay `SpanV2.name` is not PII-selectable (the schema marks it non-PII), so
   never build span or transaction names from URLs, emails or user ids; the
   SDK redacts what it can, but the name is also copied into the envelope
   `trace.transaction`. The `caluno-path-token` rule covers the form/share
   URL patterns (`/orgs/…/forms/<token>`, `/f/<token>`).

Session Replay recordings are only scrubbed by Relay when Sentry enables
recording scrubbing for the org; keep replay off.

Verification: `bun packages/infra/sentry/verify-relay.ts` runs the pinned Relay
against a fake Sentry with post-SDK fixtures (Docker required);
`bun test packages/observability/src` covers the SDK and tunnel.

### Enabling the Relay for an environment

Repeat this for every deployed environment, including `release`. Each
environment needs its own credentials pair, public key, `sentry_relay_hostname`
and CNAME; never reuse them. The Sentry projects are shared, so one
`sync-scrubbing` run covers staging, release and production; the `environment`
tag distinguishes the events.

1. Generate credentials for this environment:
   `docker run --rm ghcr.io/getsentry/relay:26.11.0 credentials generate --stdout`.
2. Store the JSON output in Scaleway Secret Manager as
   `caluno-<env>-sentry-relay-credentials`.
3. In Sentry, **Settings → Relay**: add the `public_key` from step 1.
4. Sync the scrubbing settings (above).
5. Set `sentry_relay_hostname` (e.g. `staging.relay.caluno.org`) for the
   environment in `packages/infra/terraform.tfvars` and run the first deploy.
   Then create a DNS CNAME from it to the Relay container's endpoint
   (`terraform output environments` → `relay_url`, with the `https://` scheme
   removed). Terraform now requires **both** `sentry_dsn_backend` and
   `sentry_dsn_frontend` when the Relay is enabled; otherwise one app would keep
   sending to Sentry directly. Both DSNs handed to the containers then point at
   the Relay; the browser bundle's `NEXT_PUBLIC_SENTRY_DSN` stays unchanged,
   because the tunnel forwards to the server-side DSN host.

The Relay only reports ready once it has authenticated with Sentry. The deploy
`apply` job checks `https://<sentry_relay_hostname>/api/relay/healthcheck/ready/`
after the apply and **warns** (it does not fail the deploy) if the Relay is not
reachable through the public hostname, covering a missing Sentry registration,
CNAME or TLS cert. On the first Relay deploy this warning is expected: the
container's `relay_url` is only known after the apply. The DSNs are switched in
that same apply, so Sentry events are dropped until the CNAME/TLS is live. Create
the CNAME from `relay_url` (scheme removed), wait for
`curl -fsS https://<host>/api/relay/healthcheck/ready/`, and verify events;
subsequent deploys should be clean. If a one-time reporting gap is unacceptable,
apply just the Relay resources first (`-target`) and create the CNAME before the
full apply.

## Manual Sentry-side setup checklist

Not config-as-code — done once in the Sentry UI:

- [ ] Create the Sentry organization with **EU data residency**.
- [ ] Create the two projects: `caluno-frontend` (Next.js), `caluno-backend`
      (NestJS/Node).
- [ ] Alert rules: new issue in `production`; error-rate spike.
- [ ] Per-app dashboards: error rate, p95, throughput, crash-free rate; plus a
      shared release-health view.
- [ ] Issue ownership rules (path-based code owners).
- [ ] Link the **GitHub repository integration** — required for
      `set-commits --auto` to resolve commits. Keep it limited to repository
      access; do not enable “Sync Sentry Status to GitHub” or “Add GitHub
      Project” because work is tracked in Jira.
- [ ] Create the GitHub Actions **secret** `SENTRY_AUTH_TOKEN` for the org
      `org:ci` token (source maps, release creation/finalization). If the org
      uses environment protection, create it as an environment secret for
      `staging` and `production` too.
- [ ] Create the GitHub Actions **secret** `SENTRY_PII_TOKEN` with Project
      **Read & Write** and Organization **Read** (no Release/Issue/Team/Member/
      Alerts). This is the token used by the scrubbing sync and the deploy
      `--check`; a personal token works, but an organization-owned internal
      integration token is preferred for CI continuity.
- [ ] Create the GitHub Actions **variables** `SENTRY_ORG`,
      `SENTRY_PROJECT_FRONTEND`, `SENTRY_PROJECT_BACKEND`,
      `NEXT_PUBLIC_SENTRY_DSN`.

## Session Replay

Off by default. Set `NEXT_PUBLIC_SENTRY_REPLAY_ENABLED=true` to enable; the
integration is configured with `maskAllText`, `maskAllInputs`, and
`blockAllMedia`, so no user content is captured. Sample rates: 10% of sessions,
100% of sessions with an error (only sampled when replay is enabled).
