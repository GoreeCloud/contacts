# Validation — 2026-11-30

- Web local tests: vCard preservation, group encoding/member deduplication and newline escaping, UTF-8 folding. React production build passed.
- Gateway unit scope checks: valid own-principal paths accepted; other principals, traversal, encoded traversal, excess segments and query strings rejected.
- VPS Mesh public Radicale 3.9.2 observed running; anonymous PROPFIND 401. Isolated same-image test with no network, production mounts or real credentials: address book creation, contact/group conditional PUT, addressbook-query REPORT, group membership preserved, update, stale conditional DELETE 412, separate account denied, group DELETE retained contact. This is protocol compatibility, not authenticated production CRUD or browser/device acceptance.
- Native Android UI uses actual GC UI Expressive source. Local build status and CI results must be evaluated independently.
- Legacy contacts/ Android Defaults snapshot at 414e407dc2002555e2dea840ef2af1291bf0a2cf is an offline Android Contacts Provider implementation; this new Radicale client intentionally does not migrate or alter it. The previous standalone repository was absent before recreation.
