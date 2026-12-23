# Arabic party games

A small Jackbox-style site. One big screen opens a room and shows a 4-letter code and a QR code; everyone joins from their phone's browser. No app, no accounts, no server of our own.

The games:

- **من المندسّ؟** (find the imposter), 3 players or more. It can also be played on one phone, passed around.
- **أغلق الصندوق** (Shut the Box), 2 players or more. Everyone has a side of the box with the flaps 1 to 9: four sides for up to 4 players, then one side per player. Roll, shut any flaps that add up to the dice, and roll again until nothing fits; then the next player goes. Shut flaps stay shut, and the first to shut all nine wins.
- **ارسم وخمّن** (Draw and Guess), 2 players or more: everyone alone, or in teams from 4 players. Two people can play together (both pieces must reach the finish, in as few turns as possible) or against each other; when a word isn't guessed, both lose ground. Roll the die, move along a winding street with obstacles, and draw the secret word before the time is up, on a real board or on the phone. Only the drawer's phone gets the word. It can also be played without phones (see below).
- **فك الشيفرة** (crack the code), a word game for two teams, for 2 or 3 people against the board, or for two people together. Only the leaders join with their phones: they see the key and give one word and a number. Everyone else talks and taps on the big screen. The group can add its own words.
- **التقط المايك** (catch the mic), a singing race. A word appears on the big screen, the first to press the mic on their phone sings a song with that word, and the others vote. It runs by itself on timers. The host can change the word lists and take them to another computer in a file.
- **إيقاع الزيتون** (olive rhythm), a rhythm game for 2 to 10 players, or one player without a room. Olives appear on a tree to a tune; when the hand passes, the player whose tree it is picks them in the same rhythm with one button on their phone. A new tree is a new player, without a pause; everyone gets as many easy trees as hard ones. The credit line on the start screens must stay: the licence of the string sounds asks for it.
- **اسم، حيوان، نبات، جماد، بلاد** (the letters game). The big screen picks a letter, everyone types one word per category on their phone, then the group rejects wrong answers category by category. A unique answer is worth 20, a shared one 5, the others 10. It runs by itself on timers; the categories can be changed.
- **عامل حالو فاهم** (the faker), 3 to 8 players. Each round one player, the faker, does not get the question and has to answer as if they knew it: raise a hand, pick a number, point at someone, or write a word. Everyone says their answer out loud and votes; the big screen shows only the scores until the vote is over, then reveals the question, every answer and the votes. Three investigations per round; a faker who survives all three earns 3500 points. Only the innocents' phones get the question before the reveal, and only the faker's phone knows it is the faker. The big screen can be refreshed in the middle of a round.
- **الساحة** (the arena), 2 to 10 players. From 4 players each one has 2 or 3 tiles on a board, every tile with its own category. A randomly chosen challenger attacks a tile next to their land, and its owner duels them with a chess clock (30 s each by default): the clue is on the big screen, the player whose turn it is answers out loud, and a judge marks it on their phone (right: +0.5 s and the other player's turn; pass: −3 s and a new clue). Whoever runs out of time loses all their land and is out, but keeps judging and predicting. The others predict each duel's winner for 10 points, then answer every question on their own phones, with four choices and one try, for 5 points. Whoever had the most right in a duel (at least two) wins a tile of the lost land; a player who was out comes back into the game with it, at most twice per game. Questions start hard; the host can choose easy first. About 40% of the tiles are creative duels without a judge: write a funny answer (the crowd writes too), act or sell something, defend an opinion, or draw live on the big screen; then everyone else votes. The last one standing wins. With 2 or 3 players there is no board: duels until someone has won two. Only the judge's phone gets the answer; questions are CSV files in `games/arena/questions/` (see the README there); the photo category uses 40 free photos from Wikimedia Commons, saved in the site, credited in `images/CREDITS.md`.
- **مولّد الحارة** (the neighbourhood generator), 2 to 5 players, all on one team. The generator is overheating and its wires must be cut. Every number is on four wires; each phone shows only its own wires, sorted from low to high. On your turn name a number you hold and point at a teammate's wire that you think is the same: if so, both are cut; if not, the heat goes up and everyone sees what that wire was. Too much heat, or cutting a red wire, blows it up. Three levels, with more numbers and with yellow and red wires in uncertain places. Players may not hint at what they hold.
- **نشر الغسيل** (hanging out the laundry), 3 to 12 players. Funny fill-in-the-blank: everyone fills the gap in a sentence on their phone, the sentences are hung on a clothesline on the big screen one by one, without names, and everybody votes for the funniest (not their own). Three kinds of rounds take turns: one sentence for all; a sentence about somebody in the room; and the mix, where phones only ask for "an animal" or "a food" and the big screen builds sentences from two people's words. A vote is worth 100 points, the best sentence 100 more, a borrowed idea half, and the last round counts double. While a sentence is shown, phones have a 😂 button that sends laughter to the big screen. People can join in the middle.
- **من أول ثانية** (from the first second), 2 to 10 players. For now only in the menu of a browser that has opened the site with `?friends` at the end of the address (`friends: true` in `games/index.js`); hidden, not locked. Guess the song: the big screen plays its first second, then two, then three. Anyone who knows it buzzes on their phone, the first one says the answer out loud, and the DJ, whose phone shows the answer, judges: 3, 2 or 1 points. A wrong answer is out until the next clip. Then everybody guesses the year, for one more point (at most two years off). Everyone is the DJ equally often. The songs are the host's own: forwarded to a Telegram bot the host made (its key is typed on the big screen and kept in that browser only; never write one into this repository), or a folder on the host's computer, read where it is and never copied or uploaded. Names come from the files' tags and names; `games/songs/songs.csv` recognises famous songs (Arabic or Latin letters) and gives their year. The host can correct names, years and where a clip starts. Test mode plays made-up tunes until files are chosen.

## Test mode

`test.html` shows the big screen and 3 to 8 phones on one page, without a network. It works for every game, because each frame is the real page: only PeerJS is replaced, by `engine/localnet.js`. `test.html#mic` opens one game directly. The keys 1 to 8 press a phone's main button, the element with `data-main`. A game can add its own buttons there, through `test` in `games/index.js`: the letters game fills the phones with sample answers.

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

## Draw and Guess without phones

The backup for when the Wi-Fi fails: the "بلا هواتف" button on the game's card.

- **One screen:** the drawer holds a button (or the W key) to see the word while the others look away.
- **Two windows:** the laptop shows the drawer's window, the TV shows the game. Set Windows to *extend* the desktop (Windows key + P).

The space bar presses the main button. The computer keeps a copy of the site after the first visit, so this mode also opens without internet. Open it once at home before you go.

## Add words

Open `games/imposter/words.js`. Each line is a word and the hint the imposter gets:

```js
["فلافل", "مقلي"],
```

Add lines to a category, or add a whole new category in the same form. It appears in the settings by itself.

Draw and Guess has its words in `games/draw/words.js`, by category and level. They can also be changed on the big screen with the "الكلمات" button; those changes stay in that browser. The jokes, funny rules and awards are in `games/draw/fun.js`.

Words and hints are in Levantine Arabic; all other text is in Modern Standard Arabic, in `strings.js`.

A word is not repeated until its category has run out. The browser remembers this between visits.

### Pictures and explanations

"شو يعني؟" shows a short text, and often a picture, from `games/draw/hints.json`. That file ships with the game, so a round never waits for the internet. The pictures come from Arabic Wikipedia and Wikimedia Commons, and the author and licence are shown under each one. The "الصور" button lets the host look through them and hide any.

Words added in the editor are looked up on Arabic Wikipedia once, when the game is chosen, and then remembered. Without an article, the word's own hint is shown.

## Add a game

1. Make a folder `games/<id>/` with `host.js`, `player.js`, `style.css` and a picture, `art.svg`.
2. Add one entry to `games/index.js` and one line to `games/styles.css`.
3. Put its interface text in `strings.js`, including the `card` with its name, tagline and rules.

The game's theme is the `[data-theme="<id>"]` block at the top of its `style.css`. Copy one from another game and change the colours and background pattern. Fonts and sizes are shared: use `var(--display)` and the sizes `--t1` to `--t10` from the top of the main `style.css`. The engine puts it on the game's card, on the big screen when the game is chosen, and on every phone.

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
  onJoin(player),                // optional: lets people in while the game runs
  save(), restore(data, api),    // optional: plain JSON, so the game survives a refresh of the big screen
}
```

`player.js` runs on the phone and only draws what `viewFor` returned:

```js
export default {
  playerView(view, api),         // draw into api.root; api.send({...}) reaches onMessage
}
```

`api.now()` on the phone is the big screen's clock, for timers. If `onMessage` returns `false`, nothing is drawn or sent again.

On the host, `api` has `root`, `players()`, `refresh()` (call it after changing the state), `start()` (new round), `toLobby()`, `error(text)` and `joinInfo()` (the address, code and QR code).

Two rules:

- Put only what that player may know in `viewFor`. Anything in it can be read by a curious player.
- Build elements with `el()` from `engine/ui.js`, never with `innerHTML`.

A game can also have a version without a room: `local.js` with `runLocal(root, part)`, and `local` in `games/index.js`. Add `wide: true` if it is made for a big screen.

`onMessage` and `viewFor` are only called for players in the current round. Others see a "wait for the next round" screen.

## Files

| File | What it does |
|---|---|
| `index.html`, `host.html`, `play.html` | menu, big screen, phone |
| `engine/net.js` | connections (PeerJS / WebRTC) |
| `engine/lobby.js` | the big screen's lobby, players and messages |
| `engine/phone.js` | the phone's join form and reconnecting |
| `engine/home.js` | the menu |
| `engine/qr.js` | draws the QR code |
| `test.html`, `engine/test.js`, `engine/localnet.js` | test mode |
| `sw.js` | keeps a copy of the site for when the internet fails; list new files here |
| `engine/theme.js` | switching themes, game cards |
| `engine/ui.js` | shared helpers |
| `style.css` | shared styles and the lobby's theme |
| `games/<id>/style.css` | one game's theme and styles |
| `games/imposter/deck.js` | draws words without repeating |
| `games/imposter/local.js` | the one-phone mode |
| `games/shutbox/rules.js` | the rules: which flaps fit, turns, who sits at the box |
| `games/shutbox/parts.js` | the big box with a side per player, a player's own for the phone, the dice |
| `games/draw/rules.js` | Draw and Guess: turns, board and awards |
| `games/draw/board.js` | the winding street, and where its obstacles are |
| `games/draw/host.js`, `player.js`, `local.js` | its big screen, phone, and mode without phones |
| `games/draw/ink.js` | drawing, and sending it to the big screen |
| `games/draw/words.js`, `deck.js` | the words, and drawing them without repeating |
| `games/draw/fun.js` | jokes, funny rules and awards |
| `games/draw/hints.json`, `hints.js` | pictures and explanations |
| `games/cipher/rules.js` | فك الشيفرة: the key, turns, undo |
| `games/cipher/deck.js`, `words.js` | its words, the group's own words, checking a clue |
| `games/cipher/host.js`, `player.js`, `parts.js` | its big screen, phones, and what both draw |
| `games/mic/host.js`, `player.js` | التقط المايك: rules and big screen, phone |
| `games/mic/lists.js`, `words.js` | its word lists and their editor, the original words |
| `games/zaytoun/grove.js`, `samples.js` | إيقاع الزيتون: the tune, the sound and the rules of picking; the recorded instruments |
| `games/zaytoun/paint.js` | the pictures: the grove, the tree, the olives, the hand and the cart |
| `games/zaytoun/host.js`, `player.js` | turns, scores and the big screen; the phone, its clock and its own notes |
| `games/zaytoun/index.html` | the page for one player |
| `games/letters/host.js`, `player.js`, `content.js` | اسم، حيوان…: rules and big screen, phone, letters and categories |
| `games/fahem/host.js`, `player.js`, `prompts.js` | عامل حالو فاهم: rules and big screen, phone, the questions (25 per type) |
| `games/arena/host.js`, `player.js`, `layouts.js`, `questions.js` | الساحة: rules, clocks and big screen; phone; the boards for 4 to 10 players; the CSV reader |
| `games/arena/questions/` | الساحة's question files, one CSV per category, and how to add one |
| `games/wires/rules.js` | مولّد الحارة: the deal, the levels, turns, who may cut what |
| `games/wires/host.js`, `player.js`, `parts.js` | its big screen, phone, and the wires both draw |
| `games/laundry/host.js`, `player.js`, `parts.js` | نشر الغسيل: rules and big screen; phone; the sentence both draw |
| `games/laundry/lines.js` | its sentences, and the ideas for players who have none; the top of the file says how to add one |
| `games/songs/host.js`, `player.js`, `deck.js` | من أول ثانية: rules and big screen; phone; the player that cuts the clips |
| `games/songs/bank.js`, `files.js`, `telegram.js`, `names.js`, `library.js`, `practice.js` | its songs: what a song source must give; the host's files; the host's Telegram bot; what a song is called; the screen to choose and correct them; made-up tunes for test mode |

## Known limits

- The big screen's browser is the server, so that computer knows the secret word. It only shows it while someone holds the button, and only sends it to the drawer's phone. The same goes for the key in فك الشيفرة: it stays in that browser's memory, is never shown there before the end, and is only sent to the leaders' phones.
- If the host tab closes or the laptop sleeps, the game ends. After a refresh, the room and its players come back with the same code. التقط المايك, the letters game, عامل حالو فاهم, الساحة, مولّد الحارة and نشر الغسيل also keep their game; the other games return to the lobby.
- Some networks (work, school, hotels, some mobile operators) block direct connections between devices. The phone then says it could not reach the big screen; switching between Wi-Fi and mobile data often helps. A TURN relay server carries the messages in that case: set `RELAY_URL` in `engine/net.js` to the address from a free Metered account (Open Relay). Until it is set, there is no relay. Add `?relay` to the address of both pages to send everything through the relay, to test it.
- Rooms are found through the free public PeerJS server. If it is down, nobody can join, but a running game continues.
- The modes without a room work without internet, but only on a device that has opened the site before. Rooms always need the internet.
- Keeping the screen awake needs `https` or `localhost`, so it does not work over a plain `http://192.168…` address.

## Timing in إيقاع الزيتون

A phone asks for the big screen's clock and sends when the finger came down, so a slow network does not change the score. Before the first song everybody taps along to 12 drum beats: the middle value is that player's delay (TV sound, phone and hand together), and it is taken off every tap. Uneven tapping is ignored; that player gets the others' value. When the note of a pick would sound more than 90 ms after the finger (`TOO_LATE` in `host.js`), the player's own phone plays it instead of the big screen. The setting "صوت القطف" forces one or the other.

## Test log

| Date | Host | Phones | Result |
|---|---|---|---|
| 2026-12-20 | Chromium, Windows | 5 simulated phones on the same computer, public PeerJS server | Works: full round, late joiner, reload, reconnect, kick, leave |
| 2026-12-20 | Chromium, Windows | 3 simulated phones, Shut the Box | (old rules) Works: full game, reload, dropout and skip |
| 2026-12-22 | Chromium, Windows | 2 to 10 simulated phones, Shut the Box with a side per player | Works: full games, shut flaps still shut on the next turn, 5 to 10 sides, a player leaving on their turn, forged taps refused, big screen refreshed while the dice roll, the winner's tune and confetti on the big screen |
| 2026-12-20 | Chromium, Windows | 4 to 5 simulated phones, Draw and Guess | Works: teams 2v2 and 2v3, solo, late joiner, drawing on the phone (25 to 50 ms), reconnect while drawing, awards, two windows, no internet |
| 2026-12-20 | Chromium, Windows | 2 to 3 simulated phones, فك الشيفرة | Works: all three modes won and lost, undo, reload, a leader leaving and being replaced, own words; a viewer's phone never received the key |
| 2026-12-20 | Chromium, Windows | 2 to 4 simulated phones, التقط المايك | Works: early press, votes, ties, lock-out, late joiner, pause, word files; refresh of a phone and of the big screen; test mode without a network |
| 2026-12-22 | Chromium, Linux | no phones, إيقاع الزيتون for one player | Works: «شاهد أولًا» and a run played on the beat both end with 52 picked, pause, back to the menu; fits 1280×720, 1920×1080 and 360×640 |
| 2026-12-22 | Chromium, Linux | 3, 5 and 10 simulated phones, إيقاع الزيتون | Works: full games, on-beat phones score 100% with 20 or 80 ms of added delay, random tapping 19 to 31%, an idle phone 0%, ties, pause, a phone reloaded or gone in the middle of the song. Not yet tested: real phones, a real TV, how it sounds |
| 2026-12-21 | Chromium, Windows | 3 simulated phones, the letters game | Works: early finish, rejections, scores, pause, late joiner, refresh of a phone and of the big screen |
| 2026-12-21 | Chromium, Windows | 3 to 8 simulated phones, عامل حالو فاهم | Works: all four types, caught, survived, ties, no votes, skip by majority, forged messages refused; the faker's phone never received the question before the reveal; refresh of a phone and of the big screen; fits 1280×720 and 1920×1080 |
| 2026-12-21 | Chromium, Windows | 2, 3 and 10 simulated phones, and 2 real phones over PeerJS, الساحة | Works: full games on the board and in duels, land changes hands, predictions scored, forged judge taps and picks refused, only the judge's phone got the answer; big-screen refresh resumes the duel paused with the clocks kept; fits 1280×720 and phones at 360×640 |
| 2026-12-22 | Chromium, Linux | 2 to 5 simulated phones in test mode, مولّد الحارة | Works: full games on all levels, won, overheated and red wire cut, a player leaving, a lost connection skipped, forged messages refused, no phone received a wire it may not know; fits 1280×720 and phones at 360×640. Refreshing the big screen was not tested in a browser |
| 2026-12-22 | Chromium, Windows | 3 simulated phones, the olive game with its new pictures | Works: a full game, 52 of 52 on-beat taps counted, no errors; a frame takes about 13 ms (15 ms before). Not tried on a real TV or phone |
| 2026-12-22 | Chromium, Windows | 3 simulated phones in all ten games, 8 in Shut the Box, shared fonts and sizes, plum menu, olive game with evening pictures | Works: nothing cut off and no errors on the screens reached; the olive game played through to its results, a frame takes about 10 ms. Not tried on a real TV or phone |
| 2026-12-23 | Chromium, Linux | 3, 5, 6 and 10 simulated phones in test mode, نشر الغسيل | Works: full games with all three kinds of rounds, answers of the greatest length, borrowed ideas, a draft kept through a pause and sent when the time is up, a round with one answer, forged messages refused; fits 1280×720 and phones at 360×640. People joining while the others write and while they vote. Refreshing the big screen and 11 or 12 players were not tested in a browser |
| | Laptop | iPhone Safari, Wi-Fi | not tested yet |
| | Laptop | Android Chrome, mobile data | not tested yet |
