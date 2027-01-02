# GoreeCloud Contacts — Goals against other contact apps

**Internal document revision:** rev.3  
**Last edited:** 2027-01-02T13:17:32+00:00

These are goals. No comparison has been run yet, so this page claims no advantage over anyone.

| Compared with | What people miss there | Goal for Contacts | How it is measured | Today |
| --- | --- | --- | --- | --- |
| Phone makers' apps | People report contacts that vanished after a sync | An error, an empty answer or a missing contact never empties the list | Tests that leave contacts out, stop a server and delete while reading | Works in the web app, also when DAV suddenly says that everybody is gone. Android clears the list after a failed read |
| Fossify Contacts | [Custom dates](https://github.com/FossifyOrg/Contacts/issues/544) that may get lost | Lines that the app does not know survive every edit | 20 notations of phones and other apps saved and read back with the real DAV | Works with DAV |
| Apple Contacts | Needs an Apple account for its full use | The same photo and card everywhere, on a server of your own | A full-screen photo on a real phone, without a connection | Not built |
| Nextcloud Contacts | Needs a whole Nextcloud | A small web app for GoreeCloud DAV | Memory and start time of both, on the same computer | Not measured |

Reports by users are hints, not proof of a cause or of how often something happens. Nothing was copied from these products.
