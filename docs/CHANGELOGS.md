# GoreeCloud Contacts — Changes

**Internal document revision:** rev.6  
**Last edited:** 2027-01-02T13:17:32+00:00

Contacts is a development preview. Nothing here is a production release. Dates are in UTC and are the days on which a change was merged.

## Not released

### January 2027

- **The web app works without a connection, and without an account.** The contacts live on the device, encrypted, and every change is saved there first and sent to GoreeCloud DAV later. Changes from two devices are put together; only the same detail changed twice is asked. It can be installed, and opens with nothing else running. The password is never kept. Version 0.1.30.
- **Contacts works with GoreeCloud DAV only.** Radicale is no longer supported, so the marks, linking, comparing and moving between two servers are gone. Contacts that were linked keep the line that says so, and no contact is changed. The server part reads its DAV from `GC_CONTACTS_DAV_UPSTREAM` alone and does not start with the old setting. New address books are made in DAV. Version 0.1.29.
- **New app icon, The card wheel:** a card file on a desk, turned to one person. It is in the web app, in the browser tab, at `/favicon.ico` and on Android, where it also has a themed version.
- **The mark for DAV shows DAV's current icon,** in yellow, instead of its earlier orange one. [53](https://github.com/GoreeCloud/contacts/pull/53).
- **Fixed: an address book with many photos did not open.** Both clients now read it in parts, and contacts that did not change are not sent again. [49](https://github.com/GoreeCloud/contacts/pull/49) for the web, [50](https://github.com/GoreeCloud/contacts/pull/50) for Android.
- **Safer moves between Radicale and GoreeCloud DAV.** The original goes to Trash only when every line of the copy arrived, also lines of other apps that Contacts does not show. [48](https://github.com/GoreeCloud/contacts/pull/48).
- The six documents that every GoreeCloud repository keeps.

### December 27, 2026

- **Radicale and GoreeCloud DAV in one list** in the web app: marks for each place, comparing, linking, copying, moving, choosing several, and where contacts are kept. One silent server no longer empties the list. [46](https://github.com/GoreeCloud/contacts/pull/46), [47](https://github.com/GoreeCloud/contacts/pull/47).

### December 24 to 26, 2026

- The Android app uses the shared GoreeCloud UI library. [44](https://github.com/GoreeCloud/contacts/pull/44).
- App launchers show the name Contacts. [45](https://github.com/GoreeCloud/contacts/pull/45).

### December 23, 2026

- **New design of the web app:** floating navigation, a lettered list, one person shown large, editing, imports, Trash, settings and sign-in. [32](https://github.com/GoreeCloud/contacts/pull/32), [33](https://github.com/GoreeCloud/contacts/pull/33).
- **Security:** no built-in server address on Android or on the web, and answers of a server that are unclear are refused. [28](https://github.com/GoreeCloud/contacts/pull/28), [30](https://github.com/GoreeCloud/contacts/pull/30), [31](https://github.com/GoreeCloud/contacts/pull/31).
- Contacts and address books saved under any file name open and save. [34](https://github.com/GoreeCloud/contacts/pull/34).
- A practice copy with invented people. [35](https://github.com/GoreeCloud/contacts/pull/35), with fixes for computers that keep new files private in [36](https://github.com/GoreeCloud/contacts/pull/36) and [37](https://github.com/GoreeCloud/contacts/pull/37).
- Simpler sign-in, clearer words, one preferred number, questions in the app's own style, and a page that stays in place while the list scrolls. [38](https://github.com/GoreeCloud/contacts/pull/38) to [43](https://github.com/GoreeCloud/contacts/pull/43).

### December 5, 2026

- The README links the license. [27](https://github.com/GoreeCloud/contacts/pull/27).

## Android development versions

| Version | Date | What changed |
| --- | --- | --- |
| 0.1.28 | January 1, 2027 | The new app icon with a themed version, and large address books are read in parts. [50](https://github.com/GoreeCloud/contacts/pull/50), [53](https://github.com/GoreeCloud/contacts/pull/53) |
| 0.1.27 | December 1, 2026 | Groups can be recovered from an encrypted backup. [24](https://github.com/GoreeCloud/contacts/pull/24) |
| 0.1.26 | December 1, 2026 | Missing contacts can be recovered from an encrypted backup. [23](https://github.com/GoreeCloud/contacts/pull/23) |
| 0.1.25 | December 1, 2026 | Encrypted backup of an address book. [22](https://github.com/GoreeCloud/contacts/pull/22) |
| 0.1.24 | December 1, 2026 | Group membership for several contacts. [20](https://github.com/GoreeCloud/contacts/pull/20), [21](https://github.com/GoreeCloud/contacts/pull/21) |
| 0.1.23 | December 1, 2026 | Restoring several contacts, and a draft that survives a change made elsewhere. [19](https://github.com/GoreeCloud/contacts/pull/19) |
| 0.1.22 | December 1, 2026 | Jumping to a letter, refreshing, and changes to several contacts. [18](https://github.com/GoreeCloud/contacts/pull/18) |
| 0.1.17 | December 1, 2026 | Trash that can be undone. [17](https://github.com/GoreeCloud/contacts/pull/17) |

Before that, from November 30 to December 1, 2026: import and export, search, profiles, favorites, archive, addresses, relationships, photos, labels, names, settings and the first design. [1](https://github.com/GoreeCloud/contacts/pull/1) to [16](https://github.com/GoreeCloud/contacts/pull/16).
