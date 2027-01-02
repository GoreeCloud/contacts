# GoreeCloud Contacts

**Internal document revision:** rev.7  
**Last edited:** 2027-01-02T02:03:07+00:00

Privacy-first contacts for the family ecosystem, kept in Radicale, in GoreeCloud DAV or in both at once: a React web app and native Kotlin / Jetpack Compose Android app. **0.1.28 development preview — not a production release.**

![The web app on a computer: one list from two places, letter tabs, and one person shown large with a mark for each place. All people are invented.](docs/images/web-desktop.png)

![The web app on a phone, in light and dark. All people are invented.](docs/images/web-phone.png)

![Comparing what the two places say about one person. Nothing changes until it is saved.](docs/images/web-compare.png)

![A new contact. The place is visible before saving.](docs/images/web-edit.png)

![Settings: where contacts are kept.](docs/images/web-settings.png)

![Signing in, comparing, a new contact and the two places on a phone.](docs/images/web-phone-tasks.png)

## Implemented

- **Two places at once (web app).** Radicale and GoreeCloud DAV are read side by side into one list. A mark shows where each person is kept: a square for DAV, a circle for Radicale, and the place is also said to screen readers. The list can show one place, both, or only the people in both. One place alone works too and then shows no marks. The Android app still uses one server.
  - The same person in both places is shown once, only after you link the two. The app suggests pairs that look alike and never links by itself. A link is one private line in both cards, and it can be undone. Nothing is merged.
  - A change to a linked person is saved in both places. If one place refuses, the app names it, repeats nothing, and shows the difference. Compare lists what differs and changes only what you choose.
  - New contacts go to Radicale unless you choose DAV or both. The place is visible before you save.
  - Copying links the two. Moving saves in the other place, reads it back, and only then uses Trash in the old one.
  - If one server doesn't answer, its people stay in the list as last read and can't be changed. The other place keeps working. Address books that are shared for reading only can't be changed.
  - Each password goes only to its own server. DAV takes a password made for this app, not the one of your account. Signing in to DAV with GoreeCloud Identity is not built yet.
- Android sign-in requires the operator’s explicitly entered HTTPS CardDAV origin and own credentials; list and create owned address books. No Android owner-hosted default. The web sign-in shows the one server that its gateway is set up for, and asks for a username and password only.
- Create, view, search and edit contacts. Recoverable Trash uses an X-GOREECLOUD-TRASHED marker on the same vCard and preserves prior archive/favorite state and group references. Restore from Trash or explicitly confirm permanent deletion there. No automatic purge; other CardDAV clients may still display trashed records. Full-book exports include Trash. Group deletion remains explicitly confirmed and permanent.
- Create, rename, edit membership and delete groups without deleting member contacts. Group cards use vCard 3 Apple-compatible extension properties; existing vCard 4 KIND/MEMBER groups can be edited. Radicale stores both as vCards, not ACLs.
- Explicit full-address-book vCard export on web and Android, using a fresh server snapshot; includes group records and private fields only after confirmation, with an unencrypted-file warning. Android uses the system document chooser.
- Explicit contact duplication and combine preview: create a new UID in an explicitly selected owned address book (including another book), with saved name, organization and supported phone/email fields only; or add missing supported methods to another active contact in the same address book. Normalized duplicate methods are skipped, complex imported methods are left untouched, both original records remain after combining, and existing target preferences are preserved. Fresh source and target revisions checked before conditional write; no cross-record atomic transaction or automatic deletion.
- Session-only directory read status in both clients: last successful read time, visible failure/retry state, direct Android refresh button; after a failed read Android clears the list, and the web app keeps the last one, says when it was read and blocks changes to it. Status resets on sign-out and address book change. No background synchronization or persistent contact cache.
- Accessible directory navigation: jump to an available letter in the currently filtered name-sorted list; accents and non-Latin names are supported, organization sorting disables the jump control. Optional compact directory layout retains minimum touch targets and respects existing photo/detail preferences. Android stores only the density preference locally; web density is session-only.
- Opt-in automatic directory refresh in both clients: at most once per 60 seconds after a successful read while the app is foregrounded and the directory is idle. Pauses during edits, settings, imports, search and errors; resumes after a successful manual read. Session-only, off by default, no background service or persistent credential/contact cache. An already-started read may complete after focus is lost.
- Both clients read large address books in parts and load unchanged contacts only once per sign-in, so many photos can't stop the list from opening.
- Bulk contact management: select up to 25 active contacts from the current filtered view, preview and confirm favorite/unfavorite/archive changes. All selected revisions are checked before any write; conditional writes skip unchanged records, stop on first failure and report confirmed/skipped/unconfirmed/not-attempted counts. No permanent deletion or automatic merge.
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
- GC UI source adoption: web tokens/components pinned to v1.1.0 (62ba36999a7adde2636e69a6492d129012029a38), Android uses the shared [GoreeCloud UI 1.3.0](https://github.com/GoreeCloud/gc-ui/releases/tag/v1.3.0) library, pinned by checksum; web icons from GC UI and the Keyline set it ships (`web/public/assets/keyline-LICENSE.txt`); MIT licenses retained. Existing Lagoon palette selected on both clients; visual/device acceptance pending.
- First-party Contacts identity: the approved icon, The card wheel, from Brand Assets commit 729ccdcdf3212ea327921098df51a6b1b0062f51: the exact files for the page, the browser tab, `/favicon.ico` and Android's launcher, which also has a themed icon. Inside the Android app the same shapes are drawn with their tile. Refreshed responsive directory and editor, native action menu and avatar list, persistent editor action row. Founder visual approval and physical launcher acceptance pending.

- Address books and contacts that other apps saved under names with spaces, `@`, accents or without `.vcf` open and save on both clients. Every address is rewritten to one form and checked by the same rule in the web app, the gateway and Android; names that could point somewhere else are refused.
- Web contact experience: floating navigation (a rail on a computer, a bar on a phone), a list in lettered parts, and one person or group shown large and read-only, with an explicit Edit. Call, message and email open your own apps, only from plain values and only when pressed. Copy buttons, one-tap favorite and archive with the same revision guard as the editor, arrow keys in the list. Light, dark, high-contrast and reduced-transparency displays. Address-book tools are in the More menu and sorting is beside the search field.
- Web editing, imports, Trash, managing and settings share one layout: the main action stays at the top, imports and Trash show the whole contact before you decide, and settings are grouped with an About part (version, help, reports, source and licenses). An unsaved draft is never dropped without asking. The browser's Back button closes one screen at a time.
- Native contact experience: alphabetically sectioned directory with search, floating add action, shared GC UI four-destination navigation, dedicated read-only contact/group profiles, explicit edit, per-number dial/message and per-address email compose via a device chooser, one-field-per-value editor, unsaved-change confirmation, favorite/archive/share actions. No automatic call or transmission.
- Android screenshot-driven polish: theme-aware system bars, compact address-book selector with full source names in its menu, icon-led actions, distinct loading/error/empty states, direct empty-state create/import, labeled floating action, compact editor with expandable optional sections and top Save.
- Native Android contact photos: explicit system photo picker, JPEG/PNG/WebP selection up to 12 MiB and bounded dimensions; resize to 384px longest side and encode JPEG at most 96 KiB. Saved within the existing CardDAV vCard; no remote photo downloads, persistent URI grants or new permissions. Bounded embedded vCard 3.0 JPEG/PNG PHOTO properties may be imported on both clients; both clients now render and edit compatible embedded photos. Selected-field sharing excludes photos. vCard 4.0 photo replacement/import is blocked because the current Radicale/vobject stack truncates data URIs; photo removal is permitted. Existing unsupported photos remain opaque.
- Web contact photos: local JPEG/PNG picker with pre-decode bounds, local preview and resize to 384px/96 KiB JPEG, explicit save/remove, opaque unsupported photos retained, no remote fetch. Gateway CSP permits self/blob image sources only.
- Dedicated web Settings with pages: where contacts are kept, look, same person twice, backup and files, privacy, AI, help. Everything is session-only. No persistent browser storage.
- Dedicated native Settings gear: account and address-book refresh/create, system/light/dark appearance, default sort, photo and list-detail visibility, duplicate review, import/export, GoreeShield capture controls, about and confirmed sign-out. Only local non-sensitive UI preferences persist.
- Android screenshot privacy: Settings > GoreeShield privacy > Allow screenshots (on by default after successful sign-in); switching off blocks screenshots and screen recording in app windows. Sign-in always protected. Only the local boolean preference is retained. Android/device policies can independently restrict capture.

## Try it at home

A practice copy with invented people and its own throwaway Radicale, on a Linux computer with Docker:

```sh
python3 practice/practice.py start     # sets it up and shows how to sign in
python3 practice/practice.py stop      # keeps your changes
python3 practice/practice.py update    # builds the version in this folder, keeps your changes and the password
python3 practice/practice.py remove    # removes it with everything in it
```

It opens at `http://localhost:8787`, on that computer only. If the computer has no screen, or to use your phone, `start` also shows the SSH command that opens the same address on another device you already use to reach it. It never contacts another Radicale, changes no network setting and doesn't start by itself. Setting it up needs about 1.2 GB of free memory for a few minutes. After that each of its two containers may use at most 128 MB.

## Layout

- web/ — React/Vite app, source-only UI components and vCard/CardDAV tests.
- server/ — fixed-destination same-origin Python gateway to the operator's explicitly configured HTTPS CardDAV origin, and to GoreeCloud DAV beside it when `GC_CONTACTS_DAV_UPSTREAM` names one; loopback-only by default. Does not store user records.
- android/ — native Compose, direct TLS CardDAV via OkHttp, separate package com.goreecloud.contacts.dav to avoid overwriting the legacy Android Defaults contacts app.
- practice/ — the practice copy: one command, its two containers and the invented people.
- tests/ — gateway regression checks; docs/ — [changes](docs/CHANGELOGS.md), [what works](docs/IMPLEMENTED%20FEATURES.md), [what is planned](docs/PLANNED%20FEATURES.md), [roadmap](docs/ROADMAP.md), [goals](docs/COMPETITIVE-OBJECTIVES.md), [integrations](docs/INTEGRATIONS.md) and [validation](docs/VALIDATION.md).

## Build and run

Web: from web/, run npm ci --ignore-scripts, npm test, npm run build. From root run python3 -m unittest discover -s tests, then configure GC_CONTACTS_UPSTREAM and GC_CONTACTS_PUBLIC_ORIGIN as your own HTTPS DNS origins (optional port, no paths or userinfo) before python3 server/serve.py or Docker Compose. Both are mandatory. The browser-selected upstream must exactly match the gateway's configured origin. Local HTTP development requests with an Origin header require a qualified HTTPS development proxy; no permissive origin fallback. Local URL http://127.0.0.1:8787; use only from an authorized local development device. Public production access requires a reviewed HTTPS reverse proxy (no TLS termination bypass) with rate limits, resource budgets, backup and security acceptance. Do not expose the Python development server directly.

Android: JDK 17 or 21, Gradle 9.4.1, Android SDK 37.1, AGP 9.2.0; from android/, gradle :app:testDebugUnitTest :app:assembleDebug. Debug output app/build/outputs/apk/debug/app-debug.apk.

Browser acceptance: after building web/dist, run CHROMIUM_BIN=/path/to/chromium node tests/browser-smoke.mjs (one server) and node tests/two-places-smoke.mjs (Radicale and DAV together) from the repository root. Uses synthetic in-memory CardDAV responses only, a disposable browser profile and temporary download directory. No release signing credentials in source.

## Security and data fidelity

Only TLS to the one or two fixed contacts servers, and each password only to its own server; redirects rejected, usernames and resource paths constrained, no persistent passwords, no browser storage or service worker, no Android backups, sign-in screen captures blocked, signed-in capture allowed by default and controlled by a device-local GoreeShield privacy preference. The gateway requires same-origin custom header and verifies the authenticated username matches the requested principal; Radicale enforces authentication and ACLs. Never put real credentials into a fixture or source. Other device accounts and all production data remain untouched.

Existing properties outside edited fields are preserved logically, not byte-for-byte. Editing email/phone values replaces those properties and may remove their labels/types; changing FN does not rewrite structured N. Encoded path names, some imported vCard variants, arbitrary UID group members and advanced vCard metadata need additional interoperability tests. Groups are not sharing permissions. Deleting a contact may leave a dangling group reference; no automatic cascading writes. No offline editing, OS contacts sync, group vCard import, CSV export or automatic conflict merge yet. Refresh on ambiguous network outcomes; do not retry writes blindly.

MIPS: GC UI adopted from pinned source; Radicale remains data authority (Mesh); privacy design follows GoreeShield and security boundaries follow Wardveil. Central Identity SSO, runtime MIPS policy integrations, production deployment, browser/device acceptance, complete recovery tests and release signing remain outstanding. Do not enter production credentials until the deployed HTTPS front end has been qualified.

- Bulk management also supports archived contacts and Trash restoration, with action-specific selections and original archive state preserved. Edit revision conflicts retain the draft in memory and offer explicit server-version review and reload; no forced overwrite or automatic merge.

- Bulk add/remove group membership for up to 25 active same-book contacts. Preview and fresh revision checks cover the target group and each selected contact; one conditional group write, no contact writes. Noncanonical or ambiguous member properties are rejected rather than normalized.

**Encrypted backup:** Android Actions/Settings and web Settings offer an explicit passphrase-confirmed, fresh full-address-book export to `.gccbackup` using the interoperable authenticated envelope. No automatic storage; recovery supports missing individual contacts only; keep the unique passphrase separately. Plain vCard export remains available.

**Encrypted recovery:** Settings can unlock a .gccbackup locally and preview missing supported individual contacts, existing UID matches, and excluded groups/unsupported records. Confirm only reviewed missing contacts, up to 50/4 MiB, with fresh UID recheck and conditional creates. Preview maximum 500 records/16 MiB plaintext. No overwrites, automatic writes or full address-book restore guarantee. Simple groups can be restored separately after all member contacts are active in the selected book.

**Guarded group recovery:** A separate per-group preview supports ordinary vCard 3 legacy and vCard 4 standard group records (64 KiB, at most 50 members). Existing UIDs, missing/inactive/ambiguous members, weak revisions and unsupported group metadata are blocked. Each group requires explicit confirmation, fresh member revision validation, a conditional create, and readback of UID/name/membership. No member contact is written. Member records can still change after preflight; this is not a multi-resource transaction. Reopen the backup after individual recovery or conflicts.

## License

GoreeCloud-owned source is covered by the [MIT license](LICENSE). Retain separately applicable upstream UI and dependency terms; no additional artwork or trademark rights are granted.
