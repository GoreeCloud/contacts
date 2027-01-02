# GoreeCloud Contacts — Integrations

**Internal document revision:** rev.1  
**Last edited:** 2027-01-02T00:31:02+00:00

| System | What for | State |
| --- | --- | --- |
| Radicale 3.9.4 | Keeps the contacts, over CardDAV | Works. Tested with the real server and invented people |
| GoreeCloud DAV | Keeps contacts beside Radicale, or instead of it later | Works in the web app with a device password. DAV is still in development |
| GoreeCloud Identity | Signing in to DAV | Not built. A record for it is proposed in [Identity 94](https://github.com/GoreeCloud/identity/pull/94) |
| GoreeCloud UI | Look, components and icons | In use: 1.1.0 on the web, the shared 1.3.0 library on Android, both pinned |
| GoreeCloud Dialer | Shows who is calling, from the same address book | No direct connection. Both read the same server |
| GoreeShield | Privacy choices | Its rules are followed, such as the choice about screenshots. No connection while running |
| Wardveil | Security notes | Its rules are followed. No connection while running |
| GoreeCloud Mesh | Asking for contacts from other apps and assistants | Nothing built |
| Open Sync | Settings on every device, never contacts or passwords | Nothing built |

## Boundaries

- The web app's server talks only to the one or two contacts servers that its owner sets. It stores no contacts and no passwords, and keeps no names in its logs.
- Each password goes only to its own server. A redirect is refused.
- Contacts uses no analytics, no outside images and no other company's service.
- Two lines mark contacts for every GoreeCloud app that reads them: `X-GOREECLOUD-LINK` for the same person in two places, and `X-GOREECLOUD-APART` for two people who only look alike. Other apps ignore them. Whether an iPhone keeps them is not tested.

## Other CardDAV servers and apps

The app follows the CardDAV standard, but only Radicale and GoreeCloud DAV were tested. Google, iCloud, Nextcloud, Exchange and contacts kept only on a phone are not supported.
