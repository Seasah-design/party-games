# The host app (Android phones and Android TV)

One app for both. It shows the site itself, so games and texts change with the site and not with the app; guests keep joining in their browser.

- **On a TV or TV box** it opens on the big screen. The first phone to join controls it.
- **On a phone** it is upright. The first screen says what the app does and asks for a name; the host is then in the room at once (the app fills in what `engine/phone.js` remembers of a player) and sees their own player page, with a button that shows the QR code and sends the link. The big screen runs unseen. When a TV is connected as a second display (cable or wireless), the big screen goes there. With plain mirroring the TV shows the host's own page, so use the app on the TV itself instead.
- The secret game (`hunt/`) is a switch in the games window, not something of the app.
- The room stays open while the screen is off or another app is in front (`RoomService`), for at most 8 hours. Swiping the app away closes it.

| File | What it does |
|---|---|
| `MainActivity.java` | what is on this phone and on the TV |
| `Pages.java` | the two pages, the address of the site, the room's code |
| `Page.java` | one page: sound without a first press, never told that it is hidden, the layout on a TV |
| `RoomService.java` | keeps the phone awake for the room |

It opens the address in `Pages.java`: the secret game's Worker, which also holds a copy of the other games in `/party/` (see `hunt/party.js`).

The app relies on this in the site: `party/host` is the big screen, `party/play#CODE` a phone, and the big screen keeps its code in `sessionStorage` as `party-host`.

## Build

You need JDK 17 or newer, Gradle 8.13 or newer (8.x) and the Android SDK.

```
gradle assembleRelease
```

The app is in `app/build/outputs/apk/release/`. To sign it with the real key, put a `key.properties` here with `storeFile=` and `password=`. Never put the key in this repository. Android only installs an update that has the same key and a higher `versionCode` (`app/build.gradle`).

The letters are Cairo and Lalezar, both under the SIL Open Font License, the same as on the site.
