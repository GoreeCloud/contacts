# GoreeCloud Contacts — What works

**Internal document revision:** rev.4  
**Last edited:** 2027-01-02T13:17:32+00:00

Every feature is described in full in the [README](../README.md#implemented), and how each was tested is in [VALIDATION.md](VALIDATION.md). This page says what works where, and what was not tested.

**State:** development preview, web app 0.1.30, Android 0.1.29. No production release. Tests use invented people only.

| | Web app | Android |
| --- | --- | --- |
| Create, edit, search, favorites, archive, Trash | Yes | Yes |
| Groups, also for several contacts at once | Yes | Yes |
| Photos, up to 384 pixels and 96 KiB | Yes | Yes |
| Addresses, relationships, dates, labels, preferred numbers | Yes | Yes |
| Import and export as vCard, sharing chosen fields | Yes | Yes |
| Encrypted backup, and recovery of what is missing | Yes | Yes |
| Possible duplicates: shown, never merged by themselves | Yes | Yes |
| Large address books read in parts | Yes | Yes |
| All address books of one GoreeCloud DAV in one list | Yes | One address book at a time |
| Design approved on December 25, 2026 | The web app has its own | Not built yet |
| Works without a connection: look up, add, change, delete | Yes | No. It is next |
| Works without an account | Yes, on that device only | No |
| Syncs by itself, and puts changes from two devices together | Yes | No. It refuses a change that is out of date |
| Can be installed as an app | Yes, as a PWA | Yes |

## Platforms

| Platform | State |
| --- | --- |
| Web, Chromium | Tested automatically, from 320 to 1440 pixels wide |
| Web, Firefox and Safari | Not fully tested |
| Android 8 or newer | Builds. Unit tests pass. Tried on one real phone |
| iPhone, Linux, Windows, macOS, TV and watches | Nothing built |
| The web app's server | Linux, Python 3, or its container |

## Known limits

- The web app asks for the device password again after it was closed, until signing in with GoreeCloud Identity is built. The list opens without it.
- In a browser the key lies beside the contacts. It protects single files, not a copied browser profile or an unlocked device.
- A browser may delete what it keeps when it runs out of room or when a person clears its data. With an account everything that was sent is still in DAV.
- Not tested: a screen reader, larger text, a slow network, and real people's data.
- Signing in to DAV takes a device password. Signing in with GoreeCloud Identity is not built.
- A photo inside a vCard 4 contact can be removed, but not replaced or imported.
- A group stays in one address book. It is a list of people, not a permission.
- Other contact apps may still show people who are in Trash or Archive here.
