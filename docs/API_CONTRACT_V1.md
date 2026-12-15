# VELCLAW ↔ VelclawHost API Contract v1 (Design)

**Status:** Proposed; design-only. This document is not evidence that production implements the contract.
**Target integration:** `Velclaw/VELCLAW` Domain Engine / Hosting adapter ↔ `Velclaw/app-velclaw` (the repository currently resolving from the historical `zskbot/VelclawHost` reference).
**Compatibility baseline:** Existing deployment routes and payloads inspected in the two repositories. New fields and behaviors below are proposals unless explicitly marked as observed.

## 1. Goals and non-goals

This contract standardizes deployment creation/status retrieval, domain assignment hand-off, authentication, idempotency, and error handling.

In scope:
- API schema and lifecycle semantics for deployment integration.
- Domain ownership boundary between VELCLAW and VelclawHost.
- Retry-safe request semantics and conflict behavior.
- Service-to-service authentication requirements.
- Stable error envelope and error codes.

Out of scope:
- Runtime implementation, Docker worker changes, DNS CRUD, registrar operations, database migrations, secrets provisioning, production configuration, deployment or DNS changes.
- Declaring any hostname canonical. Repository documentation currently contains conflicting domain declarations; that decision must be resolved separately.

## 2. Systems and ownership

### VELCLAW Domain Engine — domain control-plane source of truth

Owns:
- Domain/subdomain ownership and verification evidence.
- Hostname allocation, tenant/project quota, reservation and release.
- DNS desired state and provider reconciliation for product-managed hostnames.
- Domain assignment lifecycle and audit trail.
- Authorization that a project may use a hostname.

It must not infer ownership from a caller-supplied hostname alone.

### VelclawHost — deployment and runtime source of truth

Owns:
- Deployment records, build/execution queue and runtime lifecycle.
- Build/runtime status, observed commit, logs and health state.
- Binding an already-authorized hostname to a deployment/runtime.
- Runtime isolation and resource enforcement.

It must not independently become the product-subdomain ownership or verification authority for hostnames managed by VELCLAW.

### Cloudflare

Acts as the DNS/edge provider adapter where configured. DNS mutations remain behind the Domain Engine/provider workflow and are not implied by a deployment create or domain bind request.

### Trust boundary

VELCLAW supplies a verified domain assignment reference. VelclawHost validates the reference through a trusted integration mechanism and binds only the exact hostname/deployment pair authorized by that reference. A plain `verified: true` field from an untrusted client is never sufficient.

## 3. Existing API surface observed in source

The following route declarations were found in `Velclaw/app-velclaw` during source inspection. Route presence does not prove live deployment, production configuration, or runtime readiness.

| Method | Path | Observed purpose |
|---|---|---|
| GET | `/api/v1/health` | Service health |
| GET | `/api/v1/capabilities` | Capability/configuration discovery |
| GET | `/api/v1/deployments` | List deployments |
| POST | `/api/v1/deployments` | Queue deployment |
| GET | `/api/v1/deployments/{id}` | Read deployment |
| POST | `/api/v1/deployments/{id}/execute` | Queue execution |
| POST | `/api/v1/deployments/{id}/runtime/plan` | Plan runtime provisioning |
| POST | `/api/v1/deployments/{id}/runtime/provision` | Provision runtime |
| GET | `/api/v1/deployments/{id}/runtime/logs` | Read runtime logs |
| POST | `/api/v1/deployments/{id}/runtime/stop` | Stop runtime |
| POST | `/api/v1/deployments/{id}/runtime/health` | Runtime health operation |
| POST | `/api/v1/deployments/{id}/domain/bind` | Bind hostname |
| GET/POST | `/api/v1/dns/records` | DNS record read/create |
| PATCH/DELETE | `/api/v1/dns/records/{id}` | DNS record update/delete |
| GET | `/api/v1/dns/config` | DNS provider configuration |
| GET | `/api/v1/registrar/config` | Registrar configuration |
| POST | `/api/v1/domains` | Create domain record |
| POST | `/api/v1/domains/{id}/verify` | Verify domain |
| DELETE | `/api/v1/domains/{id}` | Delete domain record |

The runtime worker separately exposes `GET /health`, `GET /v1/capabilities`, `POST /v1/deployments`, `GET /v1/runtimes/{deploymentId}` and `DELETE /v1/runtimes/{deploymentId}`.

## 4. Deployment contract

### 4.1 Create deployment

**Existing route:** `POST /api/v1/deployments`

**Current observed request fields:** `projectName`, `repoUrl`, `branch`, optional `commitSha`, optional `customDomain`.

**Current observed behavior:** Bearer token or Auth.js session authentication; successful queue response uses HTTP 202 and a `{ status: "queued", deployment: ... }` shape.

**Proposed v1 request:**

```json
{
  "projectName": "example-app",
  "repoUrl": "https://github.com/acme/example-app",
  "branch": "main",
  "commitSha": "0123456789abcdef0123456789abcdef01234567",
  "customDomain": null,
  "metadata": {
    "source": "velclaw-domain-engine",
    "projectId": "project_123"
  }
}
```

Rules:
- `repoUrl` must be a canonical HTTPS GitHub repository URL accepted by the configured source policy.
- `branch` is required; `commitSha`, when supplied, pins the requested source revision.
- Never include environment secret values in request metadata or logs. Secret injection requires a separate, scoped secret-reference contract, not this v1 request.
- `customDomain` is optional legacy compatibility only. New integrations should create the deployment first and then use the verified domain-assignment binding flow.
- The caller identity/tenant is derived from the authenticated principal, not trusted from an arbitrary `userId` body field.

**Proposed 202 response:**

```json
{
  "status": "queued",
  "deployment": {
    "id": "dep_123",
    "projectName": "example-app",
    "repoUrl": "https://github.com/acme/example-app",
    "branch": "main",
    "commitSha": "0123456789abcdef0123456789abcdef01234567",
    "observedCommit": null,
    "status": "queued",
    "createdAt": "2026-12-16T00:00:00Z"
  },
  "requestId": "req_123"
}
```

### 4.2 Read deployment

**Route:** `GET /api/v1/deployments/{id}`

Returns the deployment owned by the authenticated tenant, including `commitSha` (the requested/pinned commit for backward compatibility), `observedCommit` (the commit actually checked out/built), and lifecycle status. Do not rename or remove `commitSha` in v1: the existing VELCLAW adapter response type reads that field. Cross-tenant identifiers must return the same not-found response as unknown identifiers to avoid resource enumeration.

Canonical deployment statuses:
- `queued`
- `building`
- `waiting_approval`
- `ready`
- `failed`
- `stopped`

The adapter currently models the first five values. `stopped` is proposed for explicit terminal state representation; it must not be assumed implemented until accepted and tested.

### 4.3 Execution and runtime

Existing execute/runtime routes remain VelclawHost-owned. They must be authorized against the deployment's tenant and project. A queued execution is not equivalent to a successful build or healthy runtime. Capability discovery must distinguish control-plane-only mode from an executor capable of building and running workloads.

## 5. Domain assignment and binding contract

### 5.1 Domain Engine assignment record

VELCLAW creates and maintains an assignment with at least:
- `domainAssignmentId`
- `tenantId` and `projectId`
- `hostname` (normalized lowercase IDNA hostname)
- `verificationStatus` and verification evidence reference
- `dnsStatus`
- `assignmentStatus` (`pending`, `verified`, `bound`, `released`)
- `createdAt`, `updatedAt`, `expiresAt` where applicable

### 5.2 Bind hostname to deployment

**Existing route:** `POST /api/v1/deployments/{id}/domain/bind`

**Proposed request:**

```json
{
  "hostname": "project.example.invalid",
  "domainAssignmentId": "assignment_123",
  "verifiedBy": "velclaw-domain-engine"
}
```

The hostname is illustrative and not a canonical Velclaw domain.

Preconditions:
1. Deployment exists and belongs to the authenticated tenant.
2. Domain assignment exists, belongs to the same tenant/project, is verified and not expired/released.
3. Normalized hostname in the assignment exactly matches the request.
4. Runtime is in a bindable state and the deployment is eligible for custom-domain routing.
5. The assignment has not been bound to a conflicting deployment.

VelclawHost returns the binding result and its observed routing state. It does not create or change DNS records as a side effect of this endpoint.

**Proposed response:**

```json
{
  "binding": {
    "id": "binding_123",
    "deploymentId": "dep_123",
    "domainAssignmentId": "assignment_123",
    "hostname": "project.example.invalid",
    "status": "bound",
    "createdAt": "2026-12-16T00:00:00Z"
  }
}
```

**Selected v1 trust mechanism: server-to-server assignment lookup.** VelclawHost calls a private VELCLAW Domain Engine endpoint, proposed as `GET /internal/v1/domain-assignments/{domainAssignmentId}`, using a dedicated service credential with the `domain-assignments:read` scope. The lookup must return tenantId, projectId, normalized hostname, verificationStatus, assignmentStatus and expiresAt. VelclawHost compares every field to the authenticated deployment and bind request; only `verificationStatus=verified`, `assignmentStatus=verified` and a non-expired assignment are eligible. This lookup endpoint is a proposed addition and is not claimed to exist today. The `verifiedBy` field is removed from the bind request: a caller-controlled label is not proof of verification.

## 6. Idempotency and retry semantics

For every mutating integration request, support an `Idempotency-Key` header. The existing VELCLAW adapter does not currently send this header; it becomes mandatory only after the adapter and VelclawHost are upgraded together. During rollout, the server may accept requests without the header behind an explicitly documented compatibility window, then enforce it for v1 clients. Minimum scope is authenticated tenant + HTTP method + normalized route + key.

Requirements:
- Key is opaque, 16–128 characters; clients generate a high-entropy value and reuse it only for retries of the same logical operation.
- Persist key, request fingerprint, operation/resource ID, response status/body and expiry atomically with operation acceptance.
- Same key + same request fingerprint returns the original accepted result without enqueuing a duplicate job.
- Same key + different fingerprint returns HTTP 409 with `IDEMPOTENCY_KEY_REUSED`.
- Concurrent requests with the same key must converge on one operation.
- Retain records for at least 24 hours; retention may be longer. Document the actual configured period.
- A timeout after request acceptance is retried with the same key. A new key represents a new logical operation.
- Idempotency does not replace domain uniqueness constraints or deployment authorization.

For domain binding, additionally enforce uniqueness for an active `domainAssignmentId` binding and reject a hostname already bound to another active deployment unless an explicit reassignment workflow has released the previous binding.

## 7. Authentication and authorization

### 7.1 Service-to-service

- Require TLS and `Authorization: Bearer <token>` for VELCLAW-to-VelclawHost calls.
- Tokens must be stored only in server-side secret configuration; never expose them to browser clients, logs, OpenAPI examples or Git.
- Use a dedicated service identity, short-lived credentials where supported, rotation and revocation. The existing VELCLAW adapter already sends a Bearer token from `VELCLAWHOST_API_TOKEN`; v1 formalizes this as a service credential, but token issuance, validation and rotation remain implementation work.
- Authorize by explicit scopes: `deployments:write`, `deployments:read`, `runtime:operate`, and `domains:bind`; the separate Domain Engine lookup credential needs `domain-assignments:read`.
- Resolve tenant/project identity from the validated service principal or an explicit server-side service-to-tenant mapping. The adapter must not send arbitrary `userId` or `tenantId` fields as proof of identity.
- Bind each credential to tenant/project boundaries where feasible. Reject missing or insufficient scopes with 401/403.
- The current source accepts Bearer token or Auth.js session authentication. Session authentication is for interactive users; automated integration should use a dedicated service credential and must not reuse a human browser session.

### 7.2 Resource authorization

Every deployment, runtime, log and domain-binding lookup/mutation must enforce tenant ownership server-side. Do not rely on client-provided `userId`, `tenantId` or project IDs without checking them against the authenticated principal.

### 7.3 Secret handling

Redact Authorization headers, cookies, tokens, environment values and sensitive repository credentials from errors, logs, traces and audit payloads. Return secret names/references only, never secret values.

## 8. Standard error model

All v1 errors should use this envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is invalid.",
    "requestId": "req_123",
    "details": [
      { "field": "branch", "issue": "required" }
    ],
    "retryable": false
  }
}
```

Stable codes and suggested HTTP statuses:

| HTTP | Code | Meaning | Retry |
|---:|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid body, path or header | No |
| 401 | `UNAUTHENTICATED` | Missing/invalid credentials | No, refresh credentials |
| 403 | `FORBIDDEN` | Authenticated but scope/policy denied | No |
| 404 | `NOT_FOUND` | Resource absent or outside tenant scope | No |
| 409 | `CONFLICT` | Invalid lifecycle transition or binding conflict | No, reconcile state |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Same key with different request fingerprint | No |
| 422 | `DOMAIN_NOT_VERIFIED` | Assignment is not verified/eligible | No, verify first |
| 429 | `RATE_LIMITED` | Request quota exceeded | Yes, honor Retry-After |
| 500 | `INTERNAL_ERROR` | Unexpected server failure | Conditional |
| 502 | `PROVIDER_ERROR` | Upstream provider failed | Conditional |
| 503 | `SERVICE_UNAVAILABLE` | Temporarily unavailable | Yes, backoff |
| 504 | `UPSTREAM_TIMEOUT` | Upstream operation timed out | Conditional; retry with same key |

Never return stack traces, filesystem paths, SQL details, provider credentials or raw upstream bodies to clients. Include `Retry-After` for 429 and suitable transient 503 responses. Every response should carry or expose a correlation `requestId`.

## 9. Compatibility gaps to close before implementation

1. The VELCLAW adapter sends `commitSha` in deployment requests and reads `deployment.commitSha` in responses. Preserve `commitSha` as the v1 request/response field; add `observedCommit` for the actual runtime revision. Do not rename it to `requestedCommit` in v1.
2. The adapter does not currently send `Idempotency-Key`; it must generate and reuse a key per logical create/execute/bind operation before the server can enforce the header.
3. The adapter does not forward the common interface's `userId` or `env`. Derive identity from the service credential; design a separate secret-reference mechanism and never forward secret values.
4. The adapter currently expects `payload.deployment` and throws a generic Error for non-2xx responses. It should later parse the standard error envelope and preserve status/code/requestId.
5. The observed API has deployment create/read routes but the production base URL, token scopes and live behavior have not been verified in this design task.
6. The control plane can fall back to file/in-memory state and queue modes; production configuration must prove durable persistence before reliability claims.
7. The runtime worker keeps runtime/port bookkeeping in memory; restart recovery and orphan-container reconciliation require a separate implementation design.
8. Existing domain endpoints and direct DNS CRUD overlap with VELCLAW's intended Domain Engine ownership. Product-managed subdomains must have one source of truth.
9. Existing domain documentation conflicts on canonical hostnames. This PR deliberately does not resolve that product/domain decision.

## 10. Acceptance criteria for this design

- [ ] API request/response schemas are reviewed and versioned.
- [ ] Domain ownership and hosting/runtime boundaries are accepted by both repositories.
- [ ] Idempotency persistence, concurrency and retention semantics are agreed.
- [ ] Service token scopes, tenant authorization and rotation ownership are agreed.
- [ ] Error envelope and stable codes are agreed.
- [ ] Existing-route compatibility and all implementation gaps are assigned.
- [ ] A later implementation PR includes contract tests and does not claim production readiness without live evidence.

## 11. Change boundary

This PR adds design documentation only. It does not modify application code, runtime worker, database schema/migrations, provider configuration, secrets, DNS, registrar records, hosting resources or production deployments. No endpoint is called by this document and no live service is certified by it.
