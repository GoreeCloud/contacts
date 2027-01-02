# GoreeCloud Contacts — Goals against other contact apps

**Internal document revision:** rev.1  
**Last edited:** 2027-01-02T00:31:02+00:00

These are goals. No comparison has been run yet, so this page claims no advantage over anyone.

| Compared with | What people miss there | Goal for Contacts | How it is measured | Today |
| --- | --- | --- | --- | --- |
| Google Contacts | Contacts of two accounts [cannot be merged](https://support.google.com/contacts/answer/7078226) | One person in two places is shown once, without merging or deleting | Link, change, and undo with two real servers | Works in the web app |
| Phone makers' apps | People report contacts that vanished after a sync | An error, an empty answer or a missing contact never empties the list | Tests that leave contacts out, stop a server and delete while reading | Works in the web app. Android clears the list after a failed read |
| Fossify Contacts | [Custom dates](https://github.com/FossifyOrg/Contacts/issues/544) that may get lost | Lines that the app does not know survive every edit and every move | 20 notations moved between two servers in both directions, and every damaged copy refused | Works with Radicale and DAV |
| Apple Contacts | Needs an Apple account for its full use | The same photo and card everywhere, on a server of your own | A full-screen photo on a real phone, without a connection | Not built |
| Nextcloud Contacts | Needs a whole Nextcloud | A small web app for any CardDAV server | Memory and start time of both, on the same computer | Not measured |

Reports by users are hints, not proof of a cause or of how often something happens. Nothing was copied from these products.
