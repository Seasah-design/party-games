# The host app (Android phones and Android TV)

One app for both. It shows the site itself, so games and texts change with the site and not with the app; guests keep joining in their browser.

- **On a TV or TV box** it opens on the big screen. The first phone to join controls it.
- **On a phone** it is the big screen, held sideways. The button "هاتفي" goes to the host's own player page, so the host can play on the same phone. When a TV is connected as a second display (cable or wireless), the big screen moves to the TV and the phone keeps the player page. With plain mirroring the TV shows whatever the phone shows, so the host's own page would be visible to everyone.
- The room stays open while the screen is off or another app is in front (`RoomService`), for at most 8 hours. Swiping the app away closes it.

| File | What it does |
|---|---|
| `MainActivity.java` | what is on this phone and on the TV |
| `Pages.java` | the two pages, the address of the site, the room's code |
| `Page.java` | one page: sound without a first press, never told that it is hidden, the layout on a TV |
| `RoomService.java` | keeps the phone awake for the room |

It opens `/try/` (the version with the leader's phone). When that folder is gone it opens the site itself.

The app relies on three things in the site: the big screen is `host.html`, a phone is `play.html#CODE`, and the big screen keeps its code in `sessionStorage` as `party-host`.

## Build

You need JDK 17 or newer, Gradle 8.13 or newer (8.x) and the Android SDK.

```
gradle assembleRelease
```

The app is in `app/build/outputs/apk/release/`. To sign it with the real key, put a `key.properties` here with `storeFile=` and `password=`. Never put the key in this repository. Android only installs an update that has the same key and a higher `versionCode` (`app/build.gradle`).
