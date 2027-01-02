# GoreeCloud Contacts — Integrations

**Internal document revision:** rev.3  
**Last edited:** 2027-01-02T13:17:32+00:00

| System | What for | State |
| --- | --- | --- |
| GoreeCloud DAV | Keeps the contacts, over CardDAV | Works with a device password. The web app is tested with the real program and invented people. DAV is still in development |
| GoreeCloud Identity | Signing in to DAV | Not built in Contacts. Its record is in the source of Identity since [Identity 94](https://github.com/GoreeCloud/identity/pull/94), and not live |
| GoreeCloud UI | Look, components and icons | In use: 1.1.0 on the web, the shared 1.3.0 library on Android, both pinned |
| GoreeCloud Dialer | Shows who is calling, from the same address book | No direct connection. Both read the same server |
| GoreeShield | Privacy choices | Its rules are followed, such as the choice about screenshots. No connection while running |
| Wardveil | Security notes | Its rules are followed. No connection while running |
| GoreeCloud Mesh | Asking for contacts from other apps and assistants | Nothing built |
| Open Sync | Settings on every device, never contacts or passwords | Nothing built |

## Boundaries

- The web app's server talks only to the one GoreeCloud DAV that its owner sets. It stores no contacts and no passwords, and keeps no names in its logs.
- The password goes only to that DAV and is never kept. A redirect is refused.
- Contacts are kept on the device of the person who uses it, and nowhere else but in DAV.
- Contacts uses no analytics, no outside images and no other company's service.
- Versions before 0.1.29 wrote two lines: `X-GOREECLOUD-LINK` for the same person on two servers, and `X-GOREECLOUD-APART` for two people who only look alike. Contacts no longer uses them and keeps them like every line that it does not know.

## Other CardDAV servers and apps

The app follows the CardDAV standard, but works with GoreeCloud DAV only since 0.1.29. Radicale and Google may come later as optional syncing. Google, iCloud, Nextcloud, Exchange and contacts kept only on a phone are not supported.
