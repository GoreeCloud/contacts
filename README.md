# GoreeCloud Contacts

Privacy-first Radicale CardDAV front ends for the family ecosystem: a React web app and native Kotlin / Jetpack Compose Android app. **0.1.0 development preview — not a production release.**

## Implemented

- Sign in to the existing Radicale HTTPS endpoint; list and create owned address books.
- Create, view, search, edit and explicitly confirm permanent deletion of contacts.
- Create, rename, edit membership and delete groups without deleting member contacts. Group cards use vCard 3 Apple-compatible extension properties; existing vCard 4 KIND/MEMBER groups can be edited. Radicale stores both as vCards, not ACLs.
- Explicit full-address-book vCard export on web and Android, using a fresh server snapshot; includes group records and private fields only after confirmation, with an unencrypted-file warning. Android uses the system document chooser.
- Directory tools: accent-insensitive search of names/organization/email, digit-normalized phone search (7–15 digits), name A–Z/Z–A and organization sorting, phone/email filters, and read-only possible-duplicate review. Private notes are excluded from search; no automatic merges.
- Bulk individual-contact import: up to 50 plain UTF-8 vCards per 4 MiB file, each limited to 512 KiB. Preview names and destination, fresh UID skip planning, deterministic create-only PUTs, sequential writes, stop on first failure, explicit confirmed-added/skipped/unconfirmed/not-attempted summary. Entire malformed or duplicate-UID file rejected before writes; no groups or atomic rollback.
- Privacy-controlled individual vCard export: name only by default, optionally email, phone and organization; fresh UID, no raw metadata, notes, dates, addresses, relationships or membership. User selects destination, no automatic transmission.
- Single-contact UTF-8 vCard 3/4 import with preview, explicit destination and confirmation. Raw properties are retained with CRLF normalization; file limit 512 KiB; existing UID checked from a fresh address book, deterministic resource name and conditional create prevent replacement. Group, multi-card, legacy encoded and malformed imports are rejected. Android uses the native document chooser.
- Multiple structured postal addresses (PO box, extended address, street, locality, region, postal code, country) and named relationships (parent, child, sibling, spouse, kin, friend, co-worker, emergency, contact). Supports common home/work ADR properties and vCard 4 RELATED text values; vCard 3 named relationships use a GoreeCloud extension. Advanced grouped, URI-valued or multi-component imported properties are retained, not modified by the simple editor. No reciprocal links, geocoding, or automatic disclosure.
- Contact profiles: nickname, job title, websites, full-date birthday and anniversary. vCard 4 date values use basic ISO format; vCard 3 anniversaries use a GoreeCloud extension when no existing anniversary property is present. Unchanged fields retain their original properties.
- Favorites and reversible Archive view: per-contact GoreeCloud vCard flags remain on the original Radicale resource, with UID and memberships unchanged. Active/group views hide archived contacts, but other CardDAV clients may display them. Archive is not Trash or a backup.
- Structured name editor on both clients: prefix, given, middle, family and suffix. Display name remains independent, with an explicit Use as display name action. Complex imported N properties remain read-only and intact.
- Preferred phone and email fields: standard v3 TYPE=PREF and v4 PREF=1, with native profile indicators and preferred-first directory summaries. Multiple equal-preference values are allowed; first matching value in card order is used within each field category, with phone before email. Unsupported imported parameters remain unchanged.
- Labeled phone and email fields on both clients: Mobile, Home, Work, Fax, Pager and Other for phone; Home, Work and Other for email. Individual edits retain unchanged source properties, and grouped, multi-type or otherwise unsupported fields are read-only and preserved. vCard 4 TEL URI values remain read-only; simple text-valued TEL and EMAIL are editable.
- Multiple phone/email fields, organization, notes, search and group filtering; refresh explicitly reads the server. ETag conditional changes reject stale writes/deletes.
- No external cloud, analytics, credentials in source, third-party API calls, device contacts access or automatic device contact uploads.
- GC UI source adoption: pinned upstream commit cc3e1042dcb13a1c821661ba232c734f230237b6, web tokens/components and native Material 3 Expressive adapter; MIT licenses retained. Existing Lagoon palette selected on both clients; visual/device acceptance pending.
- First-party Contacts identity: pinned central Brand Assets commit 76ad94bd496440f67bfee89282d04e64db8821da; exact SVG for header and favicon and source-derived Android vector/adaptive launcher icon. Refreshed responsive directory and editor, native action menu and avatar list, persistent editor action row. Founder visual approval and physical launcher acceptance pending.

- Native contact experience: alphabetically sectioned directory with search, floating add action, shared GC UI four-destination navigation, dedicated read-only contact/group profiles, explicit edit, per-number dial/message and per-address email compose via a device chooser, one-field-per-value editor, unsaved-change confirmation, favorite/archive/share actions. No automatic call or transmission.
- Android screenshot-driven polish: theme-aware system bars, compact address-book selector with full source names in its menu, icon-led actions, distinct loading/error/empty states, direct empty-state create/import, labeled floating action, compact editor with expandable optional sections and top Save.
- Native Android contact photos: explicit system photo picker, JPEG/PNG/WebP selection up to 12 MiB and bounded dimensions; resize to 384px longest side and encode JPEG at most 96 KiB. Saved within the existing CardDAV vCard; no remote photo downloads, persistent URI grants or new permissions. Bounded embedded vCard 3.0 JPEG/PNG PHOTO properties may be imported on both clients; both clients now render and edit compatible embedded photos. Selected-field sharing excludes photos. vCard 4.0 photo replacement/import is blocked because the current Radicale/vobject stack truncates data URIs; photo removal is permitted. Existing unsupported photos remain opaque.
- Web contact photos: local JPEG/PNG picker with pre-decode bounds, local preview and resize to 384px/96 KiB JPEG, explicit save/remove, opaque unsupported photos retained, no remote fetch. Gateway CSP permits self/blob image sources only.
- Dedicated web Settings: session-only theme, sort, directory photo/detail visibility, address-book refresh, duplicate review and export. No persistent browser storage.
- Dedicated native Settings gear: account and address-book refresh/create, system/light/dark appearance, default sort, photo and list-detail visibility, duplicate review, import/export, GoreeShield capture controls, about and confirmed sign-out. Only local non-sensitive UI preferences persist.
- Android screenshot privacy: Settings > GoreeShield privacy > Allow screenshots (on by default after successful sign-in); switching off blocks screenshots and screen recording in app windows. Sign-in always protected. Only the local boolean preference is retained. Android/device policies can independently restrict capture.

## Layout

- web/ — React/Vite app, source-only UI components and vCard/CardDAV tests.
- server/ — fixed-destination same-origin Python gateway to https://radicale.goreecloud.com; loopback-only by default. Does not store user records.
- android/ — native Compose, direct TLS CardDAV via OkHttp, separate package com.goreecloud.contacts.dav to avoid overwriting the legacy Android Defaults contacts app.
- tests/ — gateway regression checks; docs/ — architecture and validation.

## Build and run

Web: from web/, run npm ci --ignore-scripts, npm test, npm run build. From root run python3 -m unittest discover -s tests, then python3 server/serve.py. Local URL http://127.0.0.1:8787; use only from an authorized local development device. Public production access requires a reviewed HTTPS reverse proxy (no TLS termination bypass) with rate limits, resource budgets, backup and security acceptance. Do not expose the Python development server directly.

Android: JDK 17 or 21, Gradle 9.4.1, Android SDK 37.1, AGP 9.2.0; from android/, gradle :app:testDebugUnitTest :app:assembleDebug. Debug output app/build/outputs/apk/debug/app-debug.apk.

Browser acceptance: after building web/dist, run CHROMIUM_BIN=/path/to/chromium node tests/browser-smoke.mjs from the repository root. Uses synthetic in-memory CardDAV responses only, a disposable browser profile and temporary download directory. No release signing credentials in source.

## Security and data fidelity

Only TLS to the fixed Radicale origin; redirects rejected, usernames and resource paths constrained, no persistent passwords, no browser storage or service worker, no Android backups, sign-in screen captures blocked, signed-in capture allowed by default and controlled by a device-local GoreeShield privacy preference. The gateway requires same-origin custom header and verifies the authenticated username matches the requested principal; Radicale enforces authentication and ACLs. Never put real credentials into a fixture or source. Other device accounts and all production data remain untouched.

Existing properties outside edited fields are preserved logically, not byte-for-byte. Editing email/phone values replaces those properties and may remove their labels/types; changing FN does not rewrite structured N. Encoded path names, some imported vCard variants, arbitrary UID group members and advanced vCard metadata need additional interoperability tests. Groups are not sharing permissions. Deleting a contact may leave a dangling group reference; no automatic cascading writes. No Trash, offline editing, OS contacts sync, group vCard import, CSV export or automatic conflict merge yet. Refresh on ambiguous network outcomes; do not retry writes blindly.

MIPS: GC UI adopted from pinned source; Radicale remains data authority (Mesh); privacy design follows GoreeShield and security boundaries follow Wardveil. Central Identity SSO, runtime MIPS policy integrations, production deployment, browser/device acceptance, complete recovery tests and release signing remain outstanding. Do not enter production credentials until the deployed HTTPS front end has been qualified.
