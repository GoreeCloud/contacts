# Contacts web deployment readiness

Candidate only; no production deployment or network changes.

The approved public user-facing service target is proposed as
`https://contacts.goreecloud.com`. GoreeCloud DAV remains at its own HTTPS
origin with its own device passwords and permissions. Never change its
authentication or introduce an anonymous bypass to deploy Contacts.

## Qualified local gateway

The standard-library server binds to 127.0.0.1 only, with 16 concurrent workers,
a 16-request queue, bounded socket read time, 64 KiB XML and 1 MiB vCard request
limits, 16 MiB response limit, and 25-second TLS upstream timeout. It restricts
methods to the corresponding principal, address-book or .vcf path, denies
cross-site browser requests, disallows duplicate security headers and conflicting
preconditions, refuses upstream redirects and avoids emitting credentials, paths
or arbitrary upstream response headers. Static paths are allowlisted. No
production readiness is implied by these checks.

```sh
cd web
npm ci --ignore-scripts
npm test
npm run build
cd ..
python3 -m unittest discover -s tests -v
python3 server/serve.py
```

The gateway HTTP tests bind ephemeral loopback ports and substitute a synthetic
upstream transport. They do not authenticate to production or change contacts.

## Production gates

1. Confirm the exact protected commit and successful CI, dependency provenance,
   asset integrity, sufficient host capacity and release rollback.
2. Prefer a qualified GoreeCloud Containers instance; otherwise use a reviewed
   Docker-compatible isolated deployment. The existing VPS Caddy runs in a
   container: **its loopback is not host loopback**. Do not configure a route
   to host 127.0.0.1:8787 from that container or publish the backend port publicly.
   Validate a private network path and listener with no host port publication.
3. Qualify reverse-proxy timeouts, connection/rate limits, brute-force behavior
   with GoreeCloud DAV's authentication controls, TLS, origin policy, request-size
   limits, security headers, browser no-cache behavior and privacy-preserving
   health checks. Current bounded Python development server needs additional
   production load, timeout, and recovery qualification.
4. Review candidate Caddy route and DNS changes, preserve current configuration,
   validate syntax, stage isolated smoke tests and verify rollback. Never alter
   the unrelated live Caddy, GoreeCloud DAV or Radicale service as part of a source-only test.
5. Before public authenticated testing, obtain approval for the disposable
   synthetic account and collection, verify scope, use short-lived credentials
   privately, exercise both clients, confirm account isolation, and clean up
   only the authorized synthetic records. Do not use family contacts for test
   mutations. Verify from a non-VPN client.
6. Record exact deployment, health, backup/restore, known limitations and rollback
   evidence in the authorized records. Do not label a CI artifact production.

The 1 MiB vCard gateway budget deliberately limits extremely large imported
cards/photos; unsupported records fail explicitly. Existing CardDAV path
limitations remain. Central Identity SSO and runtime MIPS integration remain
separate gates.

## Isolated Compose candidate — December 1, 2026

Pinned Docker Official Image digests, reproducible locked npm dependencies with lifecycle scripts disabled, non-root runtime, read-only filesystem, dropped capabilities, resource bounds, static-only health check, and a dedicated project network. The server remains loopback-bound by default; only explicit container mode listens on the container interface. Compose publishes no ports, mounts no host data, attaches no existing ingress network, and uses no production credentials. The staging network allows outbound HTTPS for the fixed Radicale origin, but acceptance uses only unauthenticated static/denied-request checks. Do not attach to Caddy or change DNS until the separate production gates are met.

Validate the rendered configuration with `docker compose -p goreecloud-contacts-qa config`, then build and start with `docker compose -p goreecloud-contacts-qa up -d --build`. Use `docker compose -p goreecloud-contacts-qa ps` and inspect the service's health, user, capabilities and published ports. Roll back this isolated project with `docker compose -p goreecloud-contacts-qa down` only; do not remove unrelated images, volumes or networks.
