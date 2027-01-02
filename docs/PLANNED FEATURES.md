# GoreeCloud Contacts — What is planned

**Internal document revision:** rev.2  
**Last edited:** 2027-01-02T12:36:54+00:00

Nothing on this page works yet. An order is not a promise of a date.

| What | Why it waits | Done when |
| --- | --- | --- |
| The approved Android screens | Built after the ones of GoreeCloud Dialer, which share their colors | They match the approved drawings on a real phone and pass the Android tests |
| Working without a connection, and syncing with DAV | Next. Its drawings wait for approval | With the connection off everything works; afterwards nothing is lost, doubled or overwritten in silence |
| Signing in to DAV with GoreeCloud Identity | Contacts needs a permanent address first. The reviewed record is in the source of Identity since [Identity 94](https://github.com/GoreeCloud/identity/pull/94) | A person signs in once, Contacts makes its own DAV password, and no token reaches the browser |
| Installing the web app, and opening it without a connection | The offline page and the update message need approved drawings | It was installed on a phone and a computer, opened offline, updated and signed out |
| Photos in full quality, up to 700 KiB | GoreeCloud Dialer has to read in parts too | A new photo is sharp in full screen, and lists stay fast |
| An encrypted offline list on Android | [25](https://github.com/GoreeCloud/contacts/pull/25) is open | It opens without a connection, and leaves nothing behind after signing out |
| A setup guide, tips, a profile page and widgets | Partly not drawn | They match approved drawings |
| Slowing down repeated wrong passwords | Needed before real use | A test shows that guessing is slowed and the owner is not locked out |

Later ideas: a history of changes for each contact with undo, private contacts behind their own lock, reminders to stay in touch, and apps for iPhone, Linux, Windows and macOS. None of them has started.
