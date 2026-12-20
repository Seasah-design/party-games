# Arabic party games

A small Jackbox-style site. One big screen opens a room and shows a 4-letter code; everyone joins from their phone's browser. No app, no accounts, no server of our own.

The games:

- **من المندسّ؟** (find the imposter), 3 players or more. It can also be played on one phone, passed around.
- **أغلق الصندوق** (Shut the Box), 2 players or more. Roll two dice on your turn, then shut their total or the number on each die. The first to shut 1 to 9 wins.

## Run it on your computer

You need Python 3.

```
python serve.py
```

Open <http://localhost:8000>. To try it alone, open the host page in one window and join from <http://p1.localhost:8000>, <http://p2.localhost:8000> and <http://p3.localhost:8000>. Each address counts as a different phone.

Real phones on the same Wi-Fi can use `http://<your computer's IP address>:8000`. Open the host page at that address too, so the big screen shows an address the phones can reach.

`python3 -m http.server` works as well on Mac and Linux. On some Windows computers it sends `.js` files with the wrong type and the page stays empty; `serve.py` fixes that.

## Put it on GitHub Pages

1. Sign in to [github.com](https://github.com), click **+** (top right), then **New repository**.
2. Give it a short name, such as `party-games`. The name becomes part of the address people type. Choose **Public** and click **Create repository**.
3. On the next page, click **uploading an existing file**.
4. Open this folder on your computer, select everything inside it (not the folder itself) and drag it into the browser. Wait for the upload, then click **Commit changes**.
5. Go to **Settings**, then **Pages**. Under **Branch** choose `main` and `/ (root)`, and click **Save**.
6. After a minute or two, the same page shows your address: `https://<your name>.github.io/party-games/`.

To change something later, upload the changed file again the same way. It can take up to 10 minutes before everyone sees the new version.

## Add words

Open `games/imposter/words.js`. Each line is a word and the hint the imposter gets:

```js
["فلافل", "مقلي"],
```

Add lines to a category, or add a whole new category in the same form. It appears in the settings by itself. Words and hints are in Levantine Arabic; all other text is in Modern Standard Arabic, in `strings.js`.

A word is not repeated until its category has run out. The browser remembers this between visits.

## Add a game

1. Make a folder `games/<id>/` with `host.js`, `player.js`, `style.css` and a picture, `art.svg`.
2. Add one entry to `games/index.js` and one line to `games/styles.css`.
3. Put its interface text in `strings.js`, including the `card` with its name, tagline and rules.

The game's theme is the `[data-theme="<id>"]` block at the top of its `style.css`. Copy one from another game and change the colours, heading font and background pattern. The engine puts it on the game's card, on the big screen when the game is chosen, and on every phone.

The engine handles rooms, joining, names, reconnecting and sending. A game only has rules and drawing.

`host.js` runs on the big screen and holds the whole game:

```js
export default {
  id: "mygame",
  minPlayers: 3,
  settings: {},                  // passed to onStart
  settingsView(settings, api),   // optional: elements for the lobby
  state: null,                   // the game's own state

  onStart(players, settings),    // [{id, name}]; return a text to refuse to start
  onMessage(playerId, msg),      // from a phone: check everything in it!
  viewFor(playerId),             // what this phone may see right now (plain JSON)
  hostView(state, api),          // draw into api.root; runs after every change
}
```

`player.js` runs on the phone and only draws what `viewFor` returned:

```js
export default {
  playerView(view, api),         // draw into api.root; api.send({...}) reaches onMessage
}
```

On the host, `api` has `root`, `players()`, `refresh()` (call it after changing the state), `start()` (new round), `toLobby()` and `error(text)`.

Two rules:

- Put only what that player may know in `viewFor`. Anything in it can be read by a curious player.
- Build elements with `el()` from `engine/ui.js`, never with `innerHTML`.

`onMessage` and `viewFor` are only called for players in the current round. Others see a "wait for the next round" screen.

## Files

| File | What it does |
|---|---|
| `index.html`, `host.html`, `play.html` | menu, big screen, phone |
| `engine/net.js` | connections (PeerJS / WebRTC) |
| `engine/lobby.js` | the big screen's lobby, players and messages |
| `engine/phone.js` | the phone's join form and reconnecting |
| `engine/home.js` | the menu |
| `engine/theme.js` | switching themes, game cards |
| `engine/ui.js` | shared helpers |
| `style.css` | shared styles and the lobby's theme |
| `games/<id>/style.css` | one game's theme and styles |
| `games/imposter/deck.js` | draws words without repeating |
| `games/imposter/local.js` | the one-phone mode |
| `games/shutbox/parts.js` | dice and boxes, for both screens |

## Known limits

- If the host tab closes or the laptop sleeps, the game ends.
- Some networks (work, school, hotels, some mobile operators) block direct connections between devices. The phone then says it could not reach the big screen; switching between Wi-Fi and mobile data often helps. The usual cure is a TURN relay server, which this version does not have. The place to add one is marked in `engine/net.js`.
- Rooms are found through the free public PeerJS server. If it is down, nobody can join, but a running game continues.
- The one-phone mode needs the internet to open the page, but not to play.
- Keeping the screen awake needs `https` or `localhost`, so it does not work over a plain `http://192.168…` address.

## Test log

| Date | Host | Phones | Result |
|---|---|---|---|
| 2026-12-20 | Chromium, Windows | 5 simulated phones on the same computer, public PeerJS server | Works: full round, late joiner, reload, reconnect, kick, leave |
| 2026-12-20 | Chromium, Windows | 3 simulated phones, Shut the Box | Works: full game, reload, dropout and skip |
| | Laptop | iPhone Safari, Wi-Fi | not tested yet |
| | Laptop | Android Chrome, mobile data | not tested yet |
