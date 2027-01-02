# Validation — 2026-11-30

- Web local tests: vCard preservation, group encoding/member deduplication and newline escaping, UTF-8 folding. React production build passed.
- Gateway unit scope checks: valid own-principal paths accepted; other principals, traversal, encoded traversal, excess segments and query strings rejected.
- VPS Mesh public Radicale 3.9.2 observed running; anonymous PROPFIND 401. Isolated same-image test with no network, production mounts or real credentials: address book creation, contact/group conditional PUT, addressbook-query REPORT, group membership preserved, update, stale conditional DELETE 412, separate account denied, group DELETE retained contact. This is protocol compatibility, not authenticated production CRUD or browser/device acceptance.
- Native Android UI uses actual GC UI Expressive source. Local build status and CI results must be evaluated independently.
- Legacy contacts/ Android Defaults snapshot at 414e407dc2002555e2dea840ef2af1291bf0a2cf is an offline Android Contacts Provider implementation; this new Radicale client intentionally does not migrate or alter it. The previous standalone repository was absent before recreation.

## Follow-up (2026-11-30)

- PR #1 merged at 1e20c8d after both checks passed; strict GitHub Actions web/android checks and administrator branch protection verified. Post-merge run 46517792874 passed both jobs.
- Initial debug APK (be27be9) installed on the connected OnePlus N200 (DE2117), package com.goreecloud.contacts.dav. Cold launch succeeded; accessibility tree contained product name, Username, Password and Connect. No credentials entered and no production contact access.
- Export feature branch: five web tests, React build, gateway unit scope test, five Android tests and debug APK assembly passed locally. Actual headless Chromium smoke passed sign-in against synthetic fixture, create/edit, group membership/filter, cancelled and accepted fresh vCard download, stale deletion rejection, confirmed deletion, sign-out and empty browser storage. The browser fixture is not a live Radicale or production gateway test.
- Full vCard export retains returned raw fields and group records, normalizes line endings, rejects incomplete/multi-card resources and duplicate paths. No full backup/restore claim. Import and Android document chooser end-to-end acceptance remain outstanding.

## Directory and import development checkpoint — 2026-11-30 CST

- Export PR #2 merged at 55c7ce7 after required web and Android checks passed. Chromium cleanup race fixed with bounded retry.
- Local feature checks: ten web unit tests, ten Android unit tests, React build, debug assembly, five gateway tests (unchanged), and real Chromium synthetic acceptance. Added import cancellation, explicit import, raw note preservation, duplicate UID refusal, accent/phone search, exclusion of private notes and possible-duplicate filtering.
- Import does not overwrite a contact, uses a fresh UID preflight plus deterministic SHA-256 resource name and If-None-Match. Server-side UID conflict behavior remains to be qualified against the isolated test instance. No bulk restore claim, no automatic merge or device contact access. Input is a single plain UTF-8 individual vCard with UID and FN; encoded legacy fields, groups, multi-card files and oversized files fail closed.
- Android native picker and authenticated production acceptance remain outstanding; physical OnePlus unavailable at this checkpoint. No production data changed.

## Profile and archive checkpoint

- Previous PR #4 post-merge web/Android CI succeeded at 45ac94f.
- Thirteen web and thirteen Android unit tests, five Python gateway tests, React build, Android debug assembly and Chromium synthetic profile/favorite/archive/restore workflow passed locally. Browser acceptance verifies persistence through synthetic CardDAV writes and reloads; archived contacts remain in the same collection.
- New fields are validated on edit. Existing unusual dates and unmodified structured properties are preserved. Favorite/archive are GoreeCloud-specific extensions, not standard CardDAV visibility controls. Archive preserves membership and is reversible; no automatic deletion, reminders or native address-book sync.
- Lagoon is selected from pinned GC UI on both clients. Physical phone remains disconnected. Production authenticated and native UI acceptance pending.

## Structured addresses and relationships checkpoint

- Previous PR #5 post-merge web/Android CI succeeded at e9fca68.
- Seventeen web and seventeen Android unit tests, five Python gateway tests, production web build, debug APK assembly and real Chromium synthetic address/relationship add, edit and removal tests passed. Existing unrelated and unsupported grouped properties, escaped comma/semicolon components and repeated identical address entries covered; existing address lists exceeding 40 entries survive unrelated edits.
- Isolated Radicale 3.9.2 accepted both vCard 3.0 and 4.0 fixtures, preserved escaped address components and named relationship properties, accepted conditional edit/removal, rejected stale revision (412) and retained grouped address and label metadata.
- Common seven-component ADR model based on RFC 2426 and RFC 6350; vCard 4 text RELATED uses TYPE and VALUE=text. More complex imported properties remain untouched; vCard 3 X-GOREECLOUD-RELATED is application-specific. No contact graph, reciprocal writes, maps, or permissions implied.
- Production authenticated acceptance and physical Android UI testing pending. No production data changed.

## Bulk import and minimal contact sharing checkpoint

- Previous structured-details PR #6 post-merge web/Android CI passed at 77b5d63.
- Twenty-two web tests, twenty-two Android tests, five gateway tests, web production build, debug APK assembly, Chromium synthetic import and sharing workflows passed.
- Bulk import parses the entire bounded file before writing; repeated UIDs within the file and malformed/non-individual cards are rejected. Fresh destination UID checks skip existing contacts. Writes are serial create-only requests with deterministic resource paths and If-None-Match. On first failure, reports acknowledged writes, skipped UIDs, one unconfirmed request and unattempted records. No automatic retry or transactional rollback. A failed request may have reached the server. Prior isolated Radicale fixture verified duplicate UID conflict enforcement.
- Individual export uses saved contact data and a new vCard UID; default name only, optional email/phone/organization, excludes raw metadata and sensitive unrelated fields. Browser smoke verifies actual downloaded file; Android uses native document chooser, not automatic messaging. No production data changed or private records sent.
- Native device acceptance remains outstanding; phone disconnected.

## Identity and visual refresh checkpoint

- Previous PR #7 post-merge web/Android CI passed at 05fc90a.
- Central GoreeCloud/brand-assets PR #45 merged at 76ad94bd496440f67bfee89282d04e64db8821da after source identity, SVG validation, rights inventory and hosted checks passed. Contacts SVG SHA-256 b41cbaae13ec5139576961ca34bcd15b9793663ef82a573c6890febb30a22bd3; source is original geometric contact-book and person mark using verified GC UI Lagoon tokens. No image generation, external graphic source or new external trademark license. Founder visual review pending.
- Header/favicon uses exact central source bytes. Android vector/adaptive launcher derivative retains the three source paths and colors; manifest application icon and round icon explicitly reference packaged mipmap. Brand asset regression test checks the pin and resource references.
- Web: compact sign-in card, desktop workspace, responsive editor, separated transfer tools, directory summary, improved entry hierarchy, distinct primary action, fieldsets and dark/light tokens. Chromium synthetic functional and layout checks at 360/1280px passed, including icon resource load and light/dark Lagoon token switching. These are browser DOM/runtime checks, not founder visual acceptance.
- Native Android: branded header, sign-in card, compact address-book and actions menus, filter chips, elevated avatar rows, sectioned editor, fixed save/cancel row. Native debug build and 22 tests passed; packaged launcher and vectors verified with aapt/aapt2. Physical device display and interactions not verified (phone disconnected).
- Twenty-two web tests, twenty-two Android tests, five gateway tests and one asset parity test passed. Prior features retained in Chromium synthetic regression. No production data, deployment or credentials changed.

## Android capture privacy preference

- Previous visual-refresh PR #8 post-merge CI passed at 6ab437b.
- Native Actions > Privacy settings exposes Allow screenshots, on by default for authenticated sessions. Sign-in protected from the first frame and before sign-out, regardless of preference. Existing app dialogs follow the same policy. Only a device-local boolean is persisted in private SharedPreferences; no contact or credential persistence added.
- Three new policy tests cover default, signed-out override and both signed-in settings. Twenty-five Android unit tests, twenty-two web tests, five gateway tests, one brand integrity test and debug APK/production web builds passed locally.
- Real screenshot/recording behavior, dialog transitions and preference persistence across process restart require device acceptance. The phone is disconnected; no production data or service changes. FLAG_SECURE is an Android window-level control, not a guarantee against external cameras or all device configurations.

## Native directory and profile experience checkpoint

- Previous screenshot privacy PR #9 post-merge CI passed at 7a16a3f.
- Native-only UI update: alphabetic sections, persistent directory scroll across profile navigation, explicit filter/sort menu, contextual empty state, floating add action, GC UI four-destination floating navigation, compact top bar, read-only contact/group profile with direct ETag-conditional favorite/archive actions, explicit edit and share, group membership browsing, one-field-per-value editor, discard confirmation and stable save/cancel. Existing Radicale operations and screenshot policy retained.
- Communication actions open a user-chosen dialer (ACTION_DIAL) or message/email composer (ACTION_SENDTO); no direct call/send permission. Only explicitly chosen phone/email passed, constrained to simple validated values. Unrecognized values remain visible but have no action. No links auto-fetched. New unit tests cover section/initials/summary and unsafe dial/email targets.
- Icon provenance: original GC UI glyphs from verified canonical commit cf24d61ebb95ba09cab4c60376c07facec28e245, assets/gc-icons.svg SHA-256 0c256312383a804b2a1b83ccbb7adc62604eb6c26ee9daf9b51c8556a832c891; path/circle geometry converted to Android vectors with canonical round 1.8 strokes and theme tint. Existing android/gc-ui-compose/LICENSE exactly matches the source MIT license. No new brand mark or purple default.
- Local twenty-eight Android, twenty-two web, five gateway and one brand asset test, production web/native build and Chromium synthetic full regression passed. Physical phone disconnected; authenticated native UI, real dialer/chooser, capture and founder visual acceptance remain outstanding. Web UI unchanged in this pass.

## Screenshot-driven native polish
- Founder screenshots identified low-contrast status icons, raw address-book name, oversized outlined controls and an overly long editor.
- Theme-aware system-bar appearance, display-only short book labels (original href unchanged), icon-led menus, softer search/fields, compact top Save, collapsed optional sections and explicit empty/loading/retry states. Existing contact fields, capture policy and CardDAV behavior retained.
- Additional unit test covers display labels and optional-field detection. Android build and tests, web tests and gateway/asset regression passed locally. Device visual acceptance pending. No production data accessed or changed.

## Bounded native contact photos
- Prior screenshot-driven PR #11 post-merge CI passed at 451a8e3.
- System picker and bounded re-encoding; directory/profile/editor photo rendering on Android, with initials fallback. Explicit remove or replace; untouched remote or unsupported PHOTO properties preserved. No network lookup or image-generation service. Existing CardDAV conditional save and selected-field sharing rules retained.
- Unit coverage for bounded PHOTO property parsing, v3 encoding, v4 replacement/import rejection, untouched preservation, replacement, removal, import and selective export. Both clients accept only recognized bounded encoded PHOTO exceptions to the legacy encoding rejection.
- Native picker/bitmap decoder behavior and authenticated physical device UI still require acceptance. Web photo rendering/editing is not implemented.
- Isolated Radicale 3.9.2 passed v3 embedded PNG storage/readback/removal and stale 412. vCard 4.0 data-URI PHOTO is truncated at the comma by vobject; confirmed via its isolated serialize/parse round trip. Therefore v4 photo replacement and photo-bearing imports are rejected on both applicable clients; no silent conversion or unsupported server workaround.

## Native Settings
- Visible gear in the signed-in directory header; legacy privacy menu opens the same Settings screen. Theme/default sort/photo/list detail choices are private local preferences; account, book and contact data are not persisted. Sign-in capture policy remains authoritative.
- Account refresh/create, duplicate review, single/bulk import and address-book export invoke existing CardDAV flows and confirmation gates; explicit sign-out confirmation. Settings options do not claim unsupported sync or backup capabilities.
- Local unit tests and debug build passed. Physical Settings screen and preference persistence acceptance pending.

## Web photo and Settings parity
- Native Settings #13 post-merge CI 46573685862 passed at 28d234d.
- Browser accepts only bounded JPEG/PNG selection; preflights dimensions before decode, re-encodes to a 384px/96 KiB JPEG, retains photo changes in the draft until conditional save. Blob preview URLs revoked on change/unmount, never load a remote URI. Existing vCard 4.0 photo replacement/import remains blocked. CSP narrowly adds img-src self/blob (no data or remote image hosts).
- Web Settings includes session-only theme, sort, directory photo/detail visibility, refresh, duplicate review and export; sign-out resets preferences. No browser storage added.
- 25 web unit tests, six gateway/asset tests, web build and real Chromium synthetic acceptance passed, including actual PNG file selection, preview/cancel with no write, saved avatar, explicit remove, photo exclusion from selective sharing, settings theme and directory toggles, sign-out and empty storage. First browser run rejected malformed synthetic PNG CRC; fixture corrected, no decoder restriction relaxed. No real contacts or production deployment. Android source unchanged in this pass.

## Labeled phone and email fields
- Previous PR #14 post-merge CI 46574714873 passed at ef02c03.
- Both clients expose standard TYPE labels on individual fields, preserving untouched source lines. Source occurrence references prevent duplication; complex grouped/multi-type/URI-valued imported entries are read-only, and encoder rejects omission or alteration of those entries in the labeled editing path. Native profile shows simple labels. vCard 4 new phone fields use VALUE=text; existing URI-valued phones are retained without modification. Existing selective sharing still produces only chosen values, not raw metadata.
- Local 39 Android, 29 web and six gateway/asset tests, both builds and Chromium synthetic regression passed, including actual label selection, second phone creation and retention of existing features. Isolated Radicale 3.9.2 round trip on v3 and v4 passed label changes, grouped companion properties, ETag updates and stale 412. No production data. Physical device acceptance remains pending.

## Structured names and preferred contact fields
- Previous PR #15 merged protected main 4eb4d53; post-merge CI 46575822091 passed.
- Explicit five-component N editor on both platforms, separate FN/display name and optional display-name generation. Untouched N preserved, ambiguous multi-value/repeated/parameterized N read-only. Standard v3 TYPE=PREF and v4 PREF=1 on simple labeled fields; no forced uniqueness or silent rewriting of unsupported imported properties. Preferred directory summary chooses first preferred phone, then ordinary phone, then preferred email, then ordinary email. No automatic communications.
- 42 Android, 32 web, six gateway/asset tests, native APK and web build, full Chromium synthetic regression including structured name and preferred email selection passed. Isolated Radicale 3.9.2 v3/v4 structured name and preferred flag round trips, removal, custom display name, note and stale ETag protection passed.
- Physical UI/device acceptance and production deployment remain pending; no family records or production services changed.

## Recoverable Trash and release identification
- PR #16 protected main 1cc42226b68bd7be6e49d2152380a00c307449a1 post-merge CI 46577106702 passed.
- Both clients store X-GOREECLOUD-TRASHED:TRUE on the original vCard, preserve original href, UID, archive/favorite state, other fields and group references. Excluded from active/archive/favorites/group directory and duplicate review; restore via ETag-conditional update. Permanent deletion requires explicit confirmation from Trash; group deletion remains permanent and group references can remain after permanent contact deletion. No automatic purge. Other CardDAV clients may display these cards; this is app-level recoverability, not a backup or access restriction.
- Android Settings has a visible labeled button and recovery entry, build/version 17/0.1.17 shown using BuildConfig; web version updated. All previous development APKs used code 1.
- Local 44 Android, 34 web, six gateway/asset tests, both builds, Chromium synthetic move/restore/group retention/stale conflict/canceled and confirmed deletion passed. Isolated Radicale 3.9.2 v3/v4 marker storage/removal, original UID/note/archive, stale delete rejection and explicit permanent deletion passed. Physical phone acceptance pending. No production contact data changed.

## Contact copy and non-destructive combine
- PR #17 protected main 49ade42781194d8f9ca7835834263520ca1f728c post-merge CI 46578441616 passed.
- Explicit saved-record preview and confirmation; fresh source and target revisions checked, conditional target update or create-only new contact. Source stays unchanged; copy is restricted to name, organization and simple labeled phone/email, excluding private metadata; combine adds missing supported methods without transferring preferred status or modifying existing target details. No cross-record transaction; a source may change after the fresh check. No automatic deletion, group changes or full-record merge. Version 0.1.18/code18.
- Local 47 Android, 37 web and six gateway/asset tests, both builds, and Chromium synthetic copy preview/cancellation, copy creation, combination and unchanged source passed. Native UI and real Radicale transfer acceptance remain pending; no production records accessed or modified.

### Session directory read status (0.1.19 candidate)

Unit tests cover status transitions, timestamp retention for same-book failure, and reset on book change/sign-out. Synthetic Chromium acceptance exercises a failed REPORT, no stale directory entries, and successful retry without changing server cards. No background sync or persistent contact cache. Physical handset acceptance remains pending.

### Cross-address-book contact copy

Destination is selected explicitly and revalidated against fresh owned-book discovery before the conditional create. Source UID and revision are rechecked; copies use a fresh UID and omit private metadata. Unit and synthetic browser cases cover missing destinations and successful independent copies. No source deletion or cross-account transfer.

### Directory navigation and density (0.1.20 candidate)

Section index tests cover accent normalization, non-Latin letters, numeric buckets, reverse order, empty results and organization sorting. Chromium acceptance exercises jump focus and compact preference with minimum row height. No contact content or credential persistence added. Android physical handset acceptance remains pending.

Local 0.1.20 candidate verification: 50 Android unit tests, 40 web unit tests, six gateway tests, full synthetic Chromium acceptance (including section jump and density), web build and Android debug assembly passed. No production CardDAV data was used. GitHub publication and physical handset acceptance remain pending.

### Foreground automatic refresh (0.1.21 candidate)

Opt-in, session-only and read-only; only after a successful directory read, minimum 60-second interval, paused during editing and failures. Android uses activity resume/pause state; web requires visible focused document. In-flight reads may finish after focus loss. No background service or cached contacts. Unit tests cover due-time and failure gates.

### Bulk contact management (0.1.22 candidate)

Bounded active-contact selection, explicit preview, fresh whole-selection revision check, conditional writes, no-op skip and stop-on-first-failure counts. Selection pauses automatic refresh. No deletion or cross-book writes. Unit tests cover stale and ineligible selections, preservation and partial outcomes.

Local 0.1.22 candidate verification: 53 Android unit tests, 43 web unit tests, six gateway tests, full synthetic Chromium acceptance (including canceled selection, stale revision rejection before writes, partial failure, repeated favorite and archive), web build and Android debug assembly passed. Physical handset acceptance and GitHub publication pending.

### Restoration and conflict recovery (0.1.23 candidate)

Action-specific bulk restoration preserves prior archive state. Edit HTTP 412 retains the draft and disables saving; fresh same-identity server version can be explicitly loaded, discarding the draft. No unconditional overwrite.

Local 0.1.23 candidate verification: 54 Android, 44 web and six gateway tests passed; synthetic Chromium acceptance including bulk unarchive, Trash restoration and HTTP 412 draft retention/reload; web compilation and Android debug assembly passed. Physical device and live-service acceptance pending.

### 0.1.24 candidate

Bulk group membership uses a single conditional group write after preflighting the chosen group and selected same-book contacts. Group members with custom parameters, non-UUID URIs, duplicate or mixed member properties are not normalized. Authenticated snapshot envelope foundations use AES-256-GCM with randomized 16-byte salt and 12-byte nonce, PBKDF2-HMAC-SHA-256/600,000 iterations, authenticated version header, and bounded payloads. Codec only: no persistent storage or offline authentication/restore UI is enabled. Synthetic tests only.

Local 0.1.24 candidate verification: 57 Android, 47 web and six gateway tests passed; full synthetic Chromium acceptance including stale-group rejection, group add/remove and unchanged contact resource revisions; web compilation, Android debug assembly and authenticated envelope rejection tests passed. Cross-client ciphertext interoperability, offline persistence/authentication, and handset/live-service acceptance pending.

### December 1, 2026 — cross-client envelope interoperability

Actual compiled Kotlin/JVM seal → Web Crypto open and Web Crypto seal → Kotlin/JVM open succeeded with both ASCII and Unicode passphrases and synthetic Unicode contact bytes. Added cross-generated ciphertext regression vectors to both existing unit test suites. No real data or authentication credentials used. Android device-provider acceptance remains pending.

Local regression: 58 Android unit tests, 48 web unit tests, six gateway tests, full synthetic Chromium acceptance, web production compilation and Android debug build passed. Compose staging qualification is separate.


## 0.1.27 guarded group recovery candidate (2026-12-01)

- Review one group at a time, only after its member UIDs resolve uniquely to active individual contacts in the selected address book with strong revisions. Revalidate the same member identities, raw records and revisions before a deterministic-path conditional create; never mutate member contacts or existing group records. Verify group identity/name/membership by a fresh read; conflicts or uncertain outcomes require fresh preview.
- Separate strict parser permits ordinary vCard 3.0 legacy or vCard 4.0 standard group records (64 KiB, 50 members) and basic unparameterized metadata. Unknown properties, mixed group formats, nested or duplicate members, missing/ambiguous/inactive members and weak revisions are blocked. Group recovery is not a transaction across resources; another client can change a member after preflight.
- VPS Mesh isolated Radicale 3.9.2 container (existing image SHA-256 8e10141778141cc53eacfa77101e37f6476ef9b90e87e74069588e62a01f68df), nonroot, read-only root filesystem, tmpfs only, no external network or host ports, synthetic account/collection: both formats returned create 201/read 200, exact UID/name/member reference retained, same-path conditional create rejected with 412, same-UID different-path create rejected with 409; original member bytes and ETag unchanged. Container removed after test. Production data untouched. First isolated launch using the wrong interpreter path failed; corrected to the image's /app/bin/python entrypoint.
- Hosted browser acceptance and handset testing remain separate release gates.


## Web: people first (2026-12-22)

- New web layout from the design in GoreeCloud/USML `examples/screens/contacts.usml`: floating navigation, lettered list, one person or group shown large and read-only. Editing, imports, settings and sign-in keep their structure and lose their boxes; they are the next change. Android is unchanged.
- Opening a row now shows the person first; Edit is a second step. Contacts in Trash still open straight to Restore or Delete permanently.
- A read after saving, or by Refresh, keeps the current list on screen with its controls disabled until the server answers. A failed read still clears it.
- `tel:`, `sms:`, `mailto:` and `http(s):` links are built only from plain values and tested against extra headers, extra recipients, dial codes, other schemes and embedded passwords. Anything else is shown as text. Nothing is opened, sent or fetched by itself.
- Favorite and archive from the person view use the same `If-Match` write as the editor. Tested: only that one property changes, no other card changes, and a card changed elsewhere is refused.
- GC UI web tokens and components moved from cc3e1042 to v1.1.0. The gateway's content policy is unchanged and the page runs under it without a warning.
- Checks: 69 web unit tests, 6 gateway and brand tests, and the full Chromium run, all with invented contacts. The run now finds controls by accessible name and only when visible, opens a menu before using it, and also covers the person view, links, focus on phone pages, arrow keys, Escape, and widths from 320 to 1600.
- Not checked: a real phone, a screen reader, Safari and Firefox, and the founder's visual acceptance. The browser's own Back button was not handled here; the next part handles it.

## Web: the remaining screens (2026-12-22)

- Editing, both imports, Trash, managing several contacts, settings and sign-in follow the same design. The editor moved to `web/src/editor.jsx` and the other screens to `web/src/panels.jsx`; reads and writes stay in `main.jsx` and did not change.
- Unsaved drafts: Cancel, Back, Sign out, closing or reloading the page ask first. Before, a draft was dropped without a question.
- Back closes one screen at a time. The history entry holds only a marker, never a contact, and the address does not change. After closing a screen with its own button, one extra press of Back can do nothing.
- Imports and Trash show every field as plain text without links. A bulk import with nothing new can no longer be confirmed.
- Birthday and anniversary use the browser's calendar for full dates. A partial or unusual imported date stays editable as text.
- About links to GitHub open only when pressed, in a new tab, without a referrer.
- The sign-in and account code is unchanged on purpose, so the open server-choice changes (#30 and #31) can still be merged. Those parts are restyled from the stylesheet.
- Checks: 69 web unit tests, 6 gateway and brand tests and the full Chromium run, all with invented contacts. New in the run: the draft guard, Back on phone and computer, Save in reach at the end of a long form, read-only Trash, and every task screen at five widths with targets of at least 44 pixels.
- Not checked: a real phone, a screen reader, Safari and Firefox, and the founder's visual acceptance.

## Server choice and snapshot checks against a real Radicale (2026-12-22)

- Pull requests 28, 30 and 31 were brought up to date with the new web design. The server field now accepts an address without `https://`, still refuses `http://`, and says in plain words when the server is not the one this web app is set up for. After an error the form keeps the server and username, not the password.
- Full chain on one test machine, with invented accounts and contacts: Chromium over TLS, the gateway, TLS, and Radicale 3.9.5 (development source, owner-only rights, vobject 1.0.0). Passed: wrong server and wrong password refused, creating a book, contacts with accents and line breaks, favorite, group, an edit made by another client in between (refused, their version kept), bulk import, Trash, restore, permanent delete, encrypted backup, recovery of a deleted contact, and sign-out with nothing left in browser storage. Only the web app's own address was contacted.
- 1,000 contacts on the same setup: shown in 0.24 seconds; the slowest search keystroke took 75 milliseconds.
- **Known problem, also on `main` before this change:** a contact that another app saved under a file name with a space, `@` or another encoded character stops the whole address book from opening, with "Unsafe or unsupported CardDAV path". Nothing is changed or lost. The path rules in the web app, the gateway and Android all need a careful extension before real use.
- Not checked: the owner's own Radicale server, a real phone, Safari and Firefox.

## Contacts under any file name (2026-12-22)

- Fixes the known problem above. Before, one contact or address book whose name held a space, `@`, an accent or another encoded character, or a contact without the `.vcf` ending, stopped the whole address book from opening.
- One rule in three places: `web/src/address.js`, `server/serve.py` and `DavAddress.kt`. Each name is decoded once, checked, and written again in one form, so two spellings of one contact count as the same one in the duplicate check. `web/src/address-vectors.txt` holds the shared examples, and the tests of all three read it.
- Still refused: a way up or into another folder, encoded slashes, control characters, broken text, names over 255 bytes, names that a second decoding would change, other servers and other users. The gateway accepts only the final form. One refused name still stops the whole read on purpose, because a list with a silent gap could lead to a wrong import, export or bulk change. The message now says that nothing was loaded or changed.
- User names keep their strict rule. A user name with `@` is still not supported.
- Radicale 3.9.5 (development source) over TLS with invented contacts: a book named "My friends" with seven contacts under unusual names. All seven were shown, marked as favorite and edited in place, and one was deleted without touching the others. The same setup could not open that book before.
- Checks: 79 web unit tests, 10 gateway and brand tests, the full Chromium run with an odd name, and the Android tests in hosted CI, which also check that the network library sends exactly the checked address.

## Practice copy (2026-12-22)

- `practice/practice.py` starts, stops and removes a copy of Contacts with its own Radicale and invented people. This is stage 1 of the deployment plan. It has not been started on any of the owner's computers.
- The gateway has a local mode for it, `GC_CONTACTS_LOCAL_ONLY=1`. Only then does it accept a plain `http` address, only `http://localhost` with a port, and it answers to no other name, so another website can't point its own address at it. Without that setting nothing changes: a secure address is still required.
- The gateway can't see from inside a container who can reach its port. That part is Compose's: the port is bound to `127.0.0.1`, and a test keeps it that way. Radicale sits on a network without a way in or out.
- Address books are now sorted by name. Radicale lists them in no fixed order, so a different book could open first each time.
- Checks here: 80 web unit tests, 19 gateway, brand and practice tests, the full Chromium run, and the local mode in Chromium at two sizes with Radicale 3.9.5 (development source) as a plain program.
- Hosted CI runs `tests/practice_check.py` with the real containers: 18 invented entries present, wrong password and wrong name refused, memory limits, read-only file systems, no root user, not reachable at the machine's network address, no way out for Radicale, changes kept over stop and start, and no container, volume, network, image or file left after remove.

## Practice copy on a real computer (2026-12-23)

- **Problem:** the first start on the home server failed on December 22 with `can't open file '/app/server/serve.py': Permission denied`, and removed itself again. That computer keeps new files private to their owner (umask 0077), the build copied those permissions, and the gateway runs as another user in the container. The pictures and styles of the web app would have failed next. Hosted CI has other defaults and could not see it.
- **Workaround used then:** make the source files in that one copy readable.
- **First fix, not enough (pull request 36):** `COPY --chmod=0644` for the gateway. Docker 29.1.3 on the home server gave the new folder `/app/server` that mode too, so the gateway's user could not enter it. GitHub's machines did not do that, and the check in the build ran as root and looked at read permission only. A fresh start on the home server showed it.
- **Fix:** the build makes everything in `/app` readable with a separate step, and then checks it as the user that runs the gateway: every folder can be entered and every file read. If not, the build stops and names them. The CI check now takes away all shared permissions from the source before it builds, and loads every file that the page names.
- The home server has no desktop, so nobody can open a browser on it. `start` and `status` now show the SSH command that opens the same address on another device.

## First use on a real phone (2026-12-23)

The founder opened the practice copy in Firefox on Android, through SSH. Lists, a contact, the editor, Archived, Trash and managing worked. Found and fixed:

- **The bar with People, Favorites, Groups and Settings was missing.** It was `position: fixed` at the bottom of the window, where Firefox puts its address bar. The page itself is `100dvh` high and measured the visible part correctly, as the centered sign-in screen shows. The bar is now held by the page. The Chromium run checks that it stays inside a page that is shorter than the window. Firefox itself is not available there, so the phone is the final check.
- **Archived, Trash and a group had no way back** without that bar. They now have a back arrow on a phone, and the browser's Back returns to the list first.
- **The sign-in asked for a server name that can only have one value.** The gateway now names its server at `/server.json`, and the app shows it. The app still sends it with every request and the gateway still compares it. If the gateway does not name one, the app asks as before. Anyone who can open the page can read this server name.
- **A lost connection showed the browser's own technical words.** It now says what happened and what to do, and does not call a change failed when that is unknown.
- `practice.py update` builds a newer version and keeps the contacts and the password.

## The page stays in place (2026-12-23)

With the bar visible, the phone showed the whole page moved up: title and search cut off, and a gap under the bar. The hidden "Favorite" label of a contact far down the list was not held by the list, so it stuck out below the window and made the page itself scroll, in every browser and size. Each pane now holds its own hidden labels, and the page clips at its edge. The Chromium run adds 26 favorites and checks on a phone and a wide window that only the list scrolls. It fails with the styles from before.

## Groups and settings on the phone (2026-12-23)

The phone then showed a saved contact with a photo, a new group with four members, and the dark theme, all correct, and the title, search and bar stayed in place. Changed after that:

- People to choose from in a group were in the order of their files. They are now in order of name. The Chromium run checks this and fails without it.
- On Groups, the round button started a contact. It now starts a group.
- Settings and the menu use plainer words, such as "Keep the list up to date" and "Import several contacts". What they do did not change.

## One preferred number, and backup passphrases (2026-12-23)

On the phone, a contact was edited, six people joined a group, and an encrypted backup was made. Two things were fixed after that:

- **Two phone numbers could both be preferred.** Choosing one now takes it from the others. A contact that already has two keeps them until one is chosen, and fields that the app keeps as they came are not changed.
- **Firefox offered to save the backup passphrase as this website's password.** It does that when a filled password box leaves the page. The boxes for backup and recovery are now emptied first. The Chromium run checks that they are empty. Whether Firefox still asks can only be seen on the phone.

## Recovery and Trash in plain words (2026-12-23)

On the phone, a backup was opened again with everyone recognized, and a contact went to Trash and came back. The pictures show no offer to save the recovery passphrase. Changed after that:

- The recovery screen lists people by name, says "Nobody is missing" when that is so, and shows the restore button and its limits only when they matter.
- Results, questions and the most likely import errors no longer use words such as vCard, UID, CardDAV or Radicale. A change that was interrupted is still never called failed. What the app does did not change.

## Questions in the app's own style (2026-12-23)

The browser's own question boxes are replaced by the dialog of GoreeCloud UI: moving to Trash, deleting for good, deleting a group, discarding changes, signing out with unsaved changes, and exporting.

- The safe answer comes first and has the focus. Escape, the browser's Back and a click beside the box mean no, and the focus returns to where it was. The Chromium run checks each of these, and that nothing was changed after a no.
- Export asks before it reads the address book. It used to read it first.
- Automatic updates of the list wait while a question is open.
- One box stays the browser's: when the page itself is closed with unsaved changes, browsers allow only their own.

## The shared GoreeCloud UI library on Android (2026-12-24)

The Android app uses the released GoreeCloud UI 1.3.0 library instead of a copy of older source. The app's own code did not change.

- All 72 Android unit tests pass, and a build with a wrong library checksum is refused.
- Tested on a OnePlus Nord N200 (DE2117) with Android 17, using two test copies of the app, invented people and a temporary server. The old and new versions were compared on Contacts, Favorites, Groups, Archive, a contact, its editor and Settings. Contacts, a contact and Settings were also compared in dark mode.
- Texts and controls are the same. The slimmer bottom bar shows a little more of the list. Headings are bolder, and the background is neutral instead of bluish. No crash was recorded.
- Not tested: saving changes, tablets, larger text, TalkBack, and an update over the installed app.

## Two contacts servers at the same time, the foundation (2026-12-27)

The gateway and the logic for one list from two servers. The screens do not use it yet, and without `GC_CONTACTS_DAV_UPSTREAM` the app works as before.

- `tests/two_servers_check.py`, with the real engines and invented people, on the home server: signing in to both at once, each password refused by the other server, the link line and a line of another app kept by both, a change based on an old version refused, a read-only and a shared address book of DAV refused for writing, DAV stopped while Radicale is read and changed, and DAV back with everything. No password in the logs of Contacts and DAV.
- Measured there with 250 people on each server: 0.21 seconds to read DAV and 0.18 seconds to read Radicale, on the same computer. A real network is slower.
- Radicale was the engine in DAV's own test tools, version 3.9.4 without web pages, run as a plain Radicale. The published image was not used in this check.
- Every gateway test also runs with two servers. New ones: only the named server is contacted, ten wrong names reach none, a silent server does not stop the other, and wrong settings do not start.
- Not tested: the screens, a phone, and whether an iPhone or another contacts app keeps the link line.

## Two places in the web app (2026-12-27)

The screens for Radicale and GoreeCloud DAV together, built from the drawings that the founder approved on 2026-12-27.

- 96 web unit tests and 34 Python tests pass. The marks are the approved files, checked by checksum.
- `tests/two-places-smoke.mjs`, in a real Chromium with two pretend servers and invented people: each password goes only to its own server, one list with marks, filters, a search in both cards, a hidden address book, comparing and saving, an edit carried to the other card, a failure in one place named, a new contact in Radicale, DAV or both, linking, keeping apart, undoing a link, copying, moving, choosing several, a group inside one address book, a read-only address book, a silent server, the phone sheet with the browser's Back, and signing out of one place and of all. Eight widths have no hidden sideways content and no target under 44 px.
- The test was checked too. It failed, as it should, with each of four faults put in on purpose: moving without reading back, an edit that overwrites the other card, people of a silent server left changeable, and a password sent to the wrong server.
- `tests/browser-smoke.mjs` still passes with one server. It changed where the approved design changed: a failed read now keeps the list, says when it was read and blocks changes, where it used to empty the list. Settings now has pages, and groups have their own page.
- `tests/two_servers_check.py` also checks that both real engines say which address books can be changed.
- Different from the drawings: signing in to DAV asks for a user name and a device password. The button for GoreeCloud Identity needs Contacts registered there first.
- Not tested: real people's data, a real phone, Firefox and Safari, a screen reader, and two servers over a real network.

## A copy counts only when every line arrived (2026-12-29, checked again 2027-01-01)

Before the original goes to Trash, the app reads the copy again and compares every line, including lines of other apps that it does not show, lines that occur twice, and the link. Lines may be folded differently and stand in another order. Anything else keeps the original as it is.

- Unit tests refuse a lost line, a changed value, a changed type and a missing link.
- `tests/two_servers_check.py` moves 20 kinds of contacts between the real Radicale 3.9.4 and the real DAV, in both directions: notations of iPhones, own labels, notes with commas and escapes, unknown lines, old and new photos, vCard 3 and 4. All 40 copies are accepted. All 268 damaged copies, each with one line lost or changed, are refused. With the comparison used before, the same check fails.
- Both servers write a contact in their own notation when it is first stored, and after that they agree. A contact that another server stored in a different notation could be refused. Then nothing is lost, and the original stays.
- Not tested: an iPhone itself, and servers other than these two.

## Large address books are read in parts (2027-01-01)

One answer may hold at most 16 MiB. Both servers always send whole contacts, photos included, even when asked for less. An address book with many photos could therefore not be opened at all. Measured with photos of 96 KiB, 100 people are 12.5 MiB. With photos of 500 KiB they are 65 MiB, and the gateway refused the answer.

- The web app now reads the versions and sizes first, about 20 KiB for 100 people. Then it reads only new and changed contacts, in parts of at most 6 MiB. The limits of the gateway stay as they are. What was read is kept in memory until sign-out, as before.
- A contact that is deleted in between starts the list again. One that the server leaves out without a word is treated as a fault, so that nobody seems deleted.
- `tests/two_servers_check.py` sends the app's own requests to the real Radicale and DAV, with 36 photos of 500 KiB beside 290 other people: refused in one answer, complete in 4 parts, and every photo unchanged.
- The unit tests were checked with six faults put in on purpose, and each was found. In Chromium, a refresh without changes sends no contact again.
- The Android app reads in the same way, in `BookReader.kt`. Its unit tests cover the same cases and check that its requests are the ones of the web app, which the real servers answered.
- Not tested: a slow network, a phone, and the Android app with a real server.

## New app icon (2027-01-01)

The founder chose The card wheel and approved all of its versions on January 1, 2027. The files are exact copies from Brand Assets.

- `tests/test_brand_assets.py` checks each copy by checksum, that every Android drawing has the same 21 shapes in the same colors and order, and that the page, the browser tab and the launcher use them.
- The gateway answers `/favicon.ico` without signing in, because password managers look there. Every other address outside its two folders is still refused.
- In Chromium the page names both tab icons, and all three files load. The pictures in the README were taken again from the real app, with invented people.
- Drawn again at 512 pixels, Android's layers match the approved drawings exactly, and a round icon cuts nothing.
- The mark for DAV is DAV's approved yellow version, checked by checksum. The founder chose it on January 1, 2027 from pictures of the real list, in light and dark, beside the white version, which got lost on a light page.
- Not tested: a real launcher, a real phone, and fetching the icon with a password manager.

## GoreeCloud DAV only (2027-01-02)

- 90 web tests, 28 Python tests, and two tests in a real Chromium, one of them new: three address books of one DAV in one list, one of them read only, one hidden, saving in a chosen book, a group inside one book, a silent DAV, and eight widths.
- With the real GoreeCloud DAV and invented people: 20 notations of phones and other apps come back complete, a change that is based on an old version is refused, a stopped DAV is named, and 306 people with 36 large photos arrive in parts.
- The gateway refuses every server name but its own DAV, and does not start with the old setting `GC_CONTACTS_UPSTREAM`.
- The five pictures in the README were taken again from the real app.
- Not tested: a real phone signing in to DAV, other browsers, a screen reader, and real contacts.

## Working without a connection (2027-01-02)

The founder approved the drawings on January 2, 2027. All people are invented.

- `web/src/sync.test.js` gives three pretend devices random work, 70 steps in each of 60 runs, while the connection breaks before or after a change was made, and devices restart in between. In the end all devices and the server have the same, nobody is doubled, and nobody is lost who was not deleted. A second test only adds to one contact from two devices, 40 runs, and every addition is still there.
- `web/src/merge.test.js` puts 3,000 random pairs of changes together. What both kept stays, what one removed is gone, what one added is there, and the result does not depend on who comes first.
- A server that suddenly says everybody is gone, an answer that makes no sense, an answer that got lost, a full storage and two tabs at the same time change nothing that should stay.
- `tests/offline-smoke.mjs` runs in a real Chromium. The whole web server is switched off, then Contacts is closed and opened: the app and the people are there. It reads the browser's storage and finds no name, no number and no readable key. It adds, changes and deletes offline, restarts, syncs, answers a contact that was changed twice, breaks a transfer in the middle, lets DAV refuse one contact, uses two tabs, signs out with unsent changes, signs in without a connection, uses a device where nothing may be kept, and takes a new version of the app. Seven widths, with targets of at least 44 pixels.
- `tests/devices.mjs`, started by `tests/dav_check.py`, lets two devices do the same through the gateway with the real GoreeCloud DAV.
- Measured in Chromium with 1,500 people, 300 of them with a photo: about 2 seconds for the first sync, about 1 second to open again.
- Not tested: Firefox and Safari, a real phone, a screen reader, a slow network, a browser that deletes its storage by itself, and real contacts.
