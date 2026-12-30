# Arabic party games

A small Jackbox-style site. One big screen opens a room and shows a 4-letter code and a QR code; everyone joins from their phone's browser. No app, no accounts, no server of our own.

The games:

- **من المندسّ؟** (find the imposter), 3 players or more. It can also be played on one phone, passed around.
- **أغلق الصندوق** (Shut the Box), 2 players or more. Everyone has a side of the box with the flaps 1 to 9: four sides for up to 4 players, then one side per player. Roll, shut any flaps that add up to the dice, and roll again until nothing fits; then the next player goes. Shut flaps stay shut, and the first to shut all nine wins.
- **ارسم وخمّن** (Draw and Guess), 2 players or more: everyone alone, or in teams from 4 players. Two people can play together (both pieces must reach the finish, in as few turns as possible) or against each other; when a word isn't guessed, both lose ground. Roll the die, move along a snail, from inside its shell to its head, with obstacles on the way, and draw the secret word before the time is up, on a real board or on the phone. Only the drawer's phone gets the word. It can also be played without phones (see below).
- **فك الشيفرة** (crack the code), a word game for two teams, best from 6 players, for 2 to 5 people on one team against the board, or for two people together. Everyone joins with a phone and picks a team. The leaders see the key and give one word and a number; their team votes on the phones. Everyone chooses as many cards at once as the number in the clue, no more. A card opens 3 seconds after the whole team agrees on it, or 10 seconds after more than half do; the other votes stay, so agreed cards open one after the other. A wrong card ends the turn, and so does finding as many as the number. Ending the turn earlier is a vote too, with one button. The big screen only shows the board and the votes. A bar in the team's colour says on every screen whose turn it is and what to do now, dots count the guesses, every opened card says right or wrong and who gets the point, and when a turn ends every screen says why. A team with a phone that lost its connection gets 10 seconds instead of 3. The group can add its own words.
- **التقط المايك** (catch the mic), a singing race. A word appears on the big screen, the first to press the mic on their phone sings a song with that word, and the others vote. It runs by itself on timers. Whoever presses before the mic opens is told so in red, on their phone and by name on the big screen, and can press again shortly after it opens. A song that someone else already started may not be used: when half of the voters press the cheating button, the singer loses the mic and it opens again for the others. For a relaxed singing night, set the singing time to "بلا وقت": the singer sings as long as they like and presses the mic again when done, and only then do the votes decide. Then there are two scores: the points for words, which decide the winner, and the singing time, with its own title at the end for whoever sang the longest. A song shorter than the minimum in the settings (10 seconds by default) counts for neither. It can also be played in 2 to 4 teams, picked on the phones: the points belong to the team, only the other teams vote, and a wrong song puts the whole team out of that word. When several word lists are chosen, they take turns, so each gets the same share. The host can change the word lists and take them to another computer in a file.
- **اسم، حيوان، نبات، جماد، بلاد** (the letters game). The big screen picks a letter, everyone types one word per category on their phone, then the group rejects wrong answers category by category. A unique answer is worth 20, a shared one 5, the others 10. It runs by itself on timers; the categories can be changed.
- **عامل حالو فاهم** (the faker), 3 to 8 players. Everyone answers a question on their phone (pick a number from 0 to 10, type a bigger number, or write a word), but one player, the faker, gets a slightly different one, and nobody is told, not even the faker. When all have answered, the big screen shows the group's question and every answer; the faker's phone tells them now. Everyone defends their answer, then votes. Then the faker and their question are shown. Every question has a new faker, picked at random; three questions per round. A caught faker earns 1000 points for everyone who voted for them, an uncaught one 1000 for themselves. The big screen can be refreshed in the middle of a round.
- **الساحة** (the arena), 2 to 10 players. On their phones players choose 3 categories each, one at a time in turns, and may mark theirs before their turn, so that nobody waits; a category can be taken only once (with 8 players or more a second time, once all are taken). These become their land, 3 tiles on a board. After a short explanation and a practice question, players take turns attacking a tile next to their land. A duel is 3 questions from that tile's category, from easy to hard. If the attacker wins, that tile is theirs; otherwise it stays with its owner. A tie gets up to three deciding questions; after that nothing changes. The captured tile turns over on the big screen, and a bar shows how much of the board everyone owns. Everybody answers every question on their phone, with four choices; players without land keep answering for the title of most right answers. The game goes on until one player owns the whole board. The host can set a limit of 1 to 3 turns for everyone instead; then the biggest land wins, then the most right answers; the end screen says why, with everyone's land. A setting, off at first, adds a final after 1 to 3 turns: everyone names their strongest category, again in turns and each only once, the biggest land first; then the player with the smallest land attacks anyone they like in that player's category, and the winner takes all the land of the loser, until one player owns the whole board. A final duel is a speed round: each of the two has 30 seconds that run only on their turn; a right answer passes the turn, a wrong one or a pass brings another question while the time runs on, and most right answers win. A tie gets up to three extra times of 10 seconds each; after that the defender wins. Nobody has to touch the big screen: a question takes 25 seconds (or 45, or 15), less when everyone has answered. The answer shows who chose what. After it there is time to talk: the game goes on when everyone has pressed "next" on their phone, or after 3 minutes. The host can pause it at any moment. Questions are CSV files in `games/arena/questions/` (see the README there), many with a short explanation of the answer; the photo and dish questions use 78 free photos from Wikimedia Commons, saved in the site, credited in `images/CREDITS.md`.
- **مولّد الحارة** (the neighbourhood generator), 2 to 5 players, all on one team. The generator is overheating and its wires must be cut. Every number is on four wires; each phone shows only its own wires, sorted from low to high. On your turn name a number you hold and point at a teammate's wire that you think is the same: if so, both are cut; if not, the heat goes up and everyone sees what that wire was. Too much heat, or cutting a red wire, blows it up. Three levels, with more numbers and with yellow and red wires in uncertain places. Players may not hint at what they hold.
- **نشر الغسيل** (hanging out the laundry), 3 to 12 players. A short, strange question appears, everyone writes the funniest answer they can on their phone, and the answers are hung on a clothesline on the big screen one by one, without names. Then everybody votes for the funniest (not their own). Every third question is about somebody in the room. The phone also offers three ready answers, for whoever has no idea. One vote is one point, nothing else counts. The result shows who wrote each answer and who voted for it, and stays until everyone pressed "next" on their phone (at most a minute). While an answer is shown, phones have a 😂 button that sends laughter to the big screen. People can join in the middle.
- **مكتوب عالجبين** (written on the forehead), 2 players or more. The guesser holds their own phone on the forehead, the others see the word and explain it or act it out. Nodding means right, looking up asks for another word; the phone's own sensor notices (`tilt.js`), and on a phone without one, or by choice, there are two big buttons. Two teams from 4 players, sorted on the phones, or everyone alone. Each turn the guesser picks one of three categories or the mix, plays 60 seconds, and can then correct a word. The big screen shows the clock and the points, never the word: the guesser can see that screen. It can also be played with one phone for 2 to 4 teams, without a room.
- **مع التيّار** (with the current), 4 to 20 players. A question appears, and everyone writes on their phone what they think most of the others will write. The biggest group that wrote the same gets a fish each; a tie gives nothing. If exactly one person is alone with their answer (or wrote nothing), they get the slipper, and keep it until someone else is the only one alone. The first with 8 fish (or 5, or 10) wins, but not with the slipper; if several get there together, the target goes up by one. Answers are compared without ال, hamza, ة and small typing mistakes (`games/tayar/rules.js`); the leader can put two answers together on their phone, or split them. A question ends when everyone has answered, the results when everyone pressed "next". The phone shows the question, all answers and the scores as well, so nobody has to see the big screen. The questions are in `games/tayar/questions.js`.
- **حكي الجيران** (what the neighbours say), 2 players or more in two teams, picked on the phones. A question has 4 to 8 answers behind closed shutters, the best known worth most. One player of each team answers first, both at the same time, and the better answer wins the board for the team; nobody has to be fast, only the same answer from both goes to whoever sent it first. That team then answers one after another. A right answer opens its window, a wrong one or no answer breaks a flower pot. After three broken pots the other team has one try to steal all the points. 3, 5 or 7 questions; the last one counts double, and a tie gets one more. Answers are typed and checked by the game: small typing mistakes, other words for the same thing and whole sentences count (`games/jiran/rules.js`). When a question is over, the leader can still accept a refused answer on their phone. The questions, with the other words that count, are in `games/jiran/questions.js`. For 18 questions the order comes from a published survey, named on the screen when all answers are open; for the others it is our own guess.
- **من أول ثانية** (from the first second), 2 to 10 players. For now only in the menu of a browser that has opened the site with `?friends` at the end of the address (`friends: true` in `games/index.js`); hidden, not locked. Guess the song: the big screen plays its first second, then two, then three. Anyone who knows it buzzes on their phone, the first one says the answer out loud, and the DJ, whose phone shows the answer, judges: 3, 2 or 1 points. A wrong answer is out until the next clip. Then everybody guesses the year, for one more point (at most two years off). Everyone is the DJ equally often. The songs are the host's own: forwarded to a Telegram bot the host made (its key is typed on the big screen and kept in that browser only; never write one into this repository), or a folder on the host's computer, read where it is and never copied or uploaded. Names come from the files' tags and names; `games/songs/songs.csv` recognises famous songs (Arabic or Latin letters) and gives their year. The host can correct names, years and where a clip starts. Test mode plays made-up tunes until files are chosen.

## Starting by itself

After choosing a game, the host picks how many players will join (`minPlayers` to `maxPlayers` of the game). When that many phones are connected, a 5-second countdown starts the game; the host can stop it, and it starts over while someone changes the settings. If somebody drops out first, it waits again. The start button still works at any time, for when someone doesn't come. In فك الشيفرة the leaders then take their seats, and the game begins when all seats are taken.

## From one game to the next

When a game ends, its result stays for 10 seconds (20 in من المندسّ؟, where a caught imposter may still guess the word). Then the wheel comes by itself: every phone shows it too, and one player's gets the button to spin it, in turns, and if they don't within 15 seconds the next one may; after that it turns by itself. The rules of the game it chose are shown for 15 seconds, and it starts with the settings it had. Whoever spun can start at once or skip it. The leader can wait, spin, open the settings, or go to the list of games.

Only games that fit the number of players are on the wheel. Games that were played or skipped come off. When nothing is left the skipped ones come back, and after those everything. من أول ثانية is never on it, because its songs have to be chosen first.

The ranking of the evening counts every game the same: 3 points for the first, 2 for the second, 1 for the third, nothing for the last. Everyone in a team gets the team's points. In من المندسّ؟ each innocent gets 1 when the imposter is caught, and an imposter who escapes gets 2. When everyone plays together there are no points, and none for a game that was stopped. Points belong to a phone, so they survive a lost connection. They are kept in the big screen's browser until the leader ends the evening, or 6 hours pass without a game.

## Continue or start new

A refresh of the big screen goes on by itself. When its page was closed (or the browser or computer stopped) and is opened again within 6 hours, it asks: continue, or start new. The question can be answered on the big screen or on the leader's phone. The room is already open again with its old code, so phones that are still trying come back by themselves; the others scan the code and are the same players as before.

"Continue" brings back the players, the points and the game, and the running round of every game that has `save()` and `restore()`. "Start new" wipes the points and lets go of everybody who isn't connected. After closing the room with the exit button only the points can be continued. A second tab never gets the question while the first one still has its room.

## Accounts for hosts

Built, but switched off, so nobody sees it. Guests never need an account. The host signs in on their own phone, with a fingerprint, face or screen lock (a passkey) or with Google; the big screen shows a QR code and the phone lets it in, because a TV has neither a keyboard nor a fingerprint reader, and Google refuses to sign in inside the Android app. An account can't do anything yet: it has a `plan`, which is `free`, for the day something costs money.

It runs in the Cloudflare Worker of the secret game (`hunt/src/accounts.js`), without another service. To switch it on, in `hunt/wrangler.jsonc`: set `ACCOUNTS` to `on`, and for Google also `GOOGLE_CLIENT_ID`. That is a public number, made in the Google Cloud console for a "Web application" with the Worker's address as the authorized JavaScript origin. Google's client secret is not needed; never put it here. Passkeys belong to one web address: after moving to another domain, hosts have to add theirs again, so choose the domain first.

## The leader's phone

On a computer or TV the site opens a room at once, with the QR code and the games. On a phone the same address is the join form. (The first page is still at `index.html#menu`.)

The first to join is the leader. The big screen keeps showing the games, the settings and the game itself, but its buttons move to the leader's phone: choosing a game from a list, settings, start, pause, skip, end, removing players. During a game they are behind the "👑 تحكّم" button. If the leader leaves, or is gone for about 30 seconds, the next who joined leads; the leader can also hand it over.

Some things stay on the computer: editing word lists, hiding pictures, the songs' folder and bot, full screen, and the versions without phones. Browsers allow no sound and no full screen until someone presses something on the page itself, so the big screen asks for that once: any key gives both, a click beside it only sound. There is also a full screen button while the page does not fill the screen. A phone as the big screen stays the way it is held, also in full screen. Held upright it has its own layout, where every page fits 360x640 without scrolling (`@media (max-width: 599px) and (orientation: portrait)` in `style.css` and in each game's own).

## Players in another place

Whoever can't see the big screen ticks that when joining, or presses "لا ترى الشاشة الكبيرة؟" later: on the waiting page, behind "؟" during a game, and for the leader under 👑. The others hear them in a voice call; the site itself sends no sound. The big screen marks them as far away, and their phone then shows what they need, in games that can do that (`far: true` in `games/index.js`): ارسم وخمّن, مع التيّار and حكي الجيران. In the other games it says that a video call is needed.

In ارسم وخمّن such a phone shows the board and the drawing while it is made. The player types a guess, or speaks it with the microphone of the phone's own keyboard, and the game checks it: a right one ends the turn at once, a wrong one is shown on the big screen and to whoever draws. Only those who may guess in this turn get the field, and the word itself never goes to their phone before the turn is over. While someone is far away, the drawing is always made on a phone or on the big screen, not on a real board.

**Their face on the big screen** (being tried: only in a room opened with `host.html?faces`). Someone far away can press "أظهر وجهي على شاشتهم". Their face then stands in a small circle in the top row of the big screen, and is big for 5 seconds when it is their turn, and at the end of a game. Pressing the own face at the top of the phone switches it off; so does leaving the page. There is no sound, and nothing is recorded or saved. The video goes straight to the big screen; where the network doesn't allow that, small still pictures go over the game's own line (also through the relay), two each second. `play.html?stills` forces those, for testing. A game says whose turn it is in `spot(state)`: a list of player ids, only what everybody may know.

For a game: `api.players()` says who is `far`. `api.live(id, data)` on the big screen sends something small to one phone at once, without a new view; `player.js` receives it in `live(data, api)`.

## Test mode

`test.html` shows the big screen and 3 to 8 phones on one page, without a network. It works for every game, because each frame is the real page: only PeerJS is replaced, by `engine/localnet.js`. `test.html#mic` opens one game directly. The keys 1 to 8 press a phone's main button, the element with `data-main`. A game can add its own buttons there, through `test` in `games/index.js`: the letters game fills the phones with sample answers.

### One real phone and bots

`host.html?bots#forehead` opens a room as usual; when the first phone has joined, three players made by the computer join too. `host.html?bots` opens the menu of games. They can play every game except من أول ثانية: they take their turns, answer and vote, mostly at random, so the results mean nothing. A game teaches them in its `bot.js`: what their phone shows goes in, `[wait in ms, message]`, a list of these, or `null` comes out. Such a room counts no points for the evening, and a refresh starts a new room.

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

- **One screen:** the drawer presses a button (or holds the W key) to see the word while the others look away, and presses again to hide it.
- **Two windows:** the laptop shows the drawer's window, the TV shows the game. Set Windows to *extend* the desktop (Windows key + P).

The space bar presses the main button. The computer keeps a copy of the site after the first visit, so this mode also opens without internet. Open it once at home before you go.

## Add words

Open `games/imposter/words.js`. Each line is a word and the hint the imposter gets:

```js
["فلافل", "مقلي"],
```

Add lines to a category, or add a whole new category in the same form. It appears in the settings by itself.

Draw and Guess has its words in `games/draw/words.js`, by category and level. They can also be changed on the big screen with the "الكلمات" button; those changes stay in that browser. The jokes, funny rules and awards are in `games/draw/fun.js`.

Words and hints are in Levantine Arabic. All other text is in `strings.js`, in light Modern Standard Arabic: short sentences, the way people talk, never translated word for word. Use «أنتم» on the big screen and «أنت» on a phone.

A word is not repeated until its category has run out. The browser remembers this between visits.

### Pictures and explanations

"شو يعني؟" shows a short text, and often a picture, from `games/draw/hints.json`. That file ships with the game, so a round never waits for the internet. The pictures come from Arabic Wikipedia and Wikimedia Commons, and the author and licence are shown under each one. The "الصور" button lets the host look through them and hide any.

Words added in the editor are looked up on Arabic Wikipedia once, when the game is chosen, and then remembered. Without an article, the word's own hint is shown.

## Add a game

1. Make a folder `games/<id>/` with `host.js`, `player.js`, `style.css` and a picture, `art.svg`.
2. Add one entry to `games/index.js` and one line to `games/styles.css`.
3. Put its interface text in `strings.js`, including the `card` with its name, tagline, rules and `steps`: three or four `[emoji, sentence]` pairs that explain the game to someone who has never played it. The steps stand on the big screen before the start, on every phone while it waits, and behind the "؟" button during the game (the leader finds them under 👑).

   Phone pages fit a 360x640 screen without scrolling. `main` is as high as what is left below the top row, so a page can fill it.

The game's theme is the `[data-theme="<id>"]` block at the top of its `style.css`. Copy one from another game and change the colours and background pattern. Fonts and sizes are shared: use `var(--display)` and the sizes `--t1` to `--t10` from the top of the main `style.css`. The engine puts it on the game's card, on the big screen when the game is chosen, and on every phone.

The engine handles rooms, joining, names, reconnecting and sending. A game only has rules and drawing.

`host.js` runs on the big screen and holds the whole game:

```js
export default {
  id: "mygame",
  minPlayers: 3,
  maxPlayers: 8,                 // optional, for the "how many players" buttons; onStart must still check
  settings: {},                  // passed to onStart
  settingsView(settings, api),   // optional: elements for the lobby
  state: null,                   // the game's own state

  onStart(players, settings),    // [{id, name}]; return a text to refuse to start
  onMessage(playerId, msg),      // from a phone: check everything in it!
  viewFor(playerId),             // what this phone may see right now (plain JSON)
  hostView(state, api),          // draw into api.root; runs after every change
  onJoin(player),                // optional: lets people in while the game runs
  result(),                      // null until the game is over, then {id: of this round, sides: [{ids, score}]}, see below
  fit(count),                    // optional: before the wheel starts it, make the settings fit this many players
  stop(),                        // optional: clean up when the game leaves the screen, finished or not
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

On the host, `api` has `root`, `players()`, `refresh()` (call it after changing the state), `start()` (new round), `toLobby()`, `error(text)` and `joinInfo()` (the address, code and QR code). Each of `players()` is `{id, name, online, left, leader}`.

`result()` is for the wheel and the ranking of the evening. A side is one player or a team, and the highest `score` is the best. Without `sides` nobody gets points; `give: {player id: points}` instead gives them directly. `stay` is how many seconds the result is shown. When the leader stops a game early, `result(true)` gives the points so far, or `null` where there are none. A game without `result()` never leads to the wheel by itself. To put a game on the wheel, add `wheel` in `games/index.js`.

Two rules:

- Put only what that player may know in `viewFor`. Anything in it can be read by a curious player.
- Build elements with `el()` from `engine/ui.js`, never with `innerHTML`.

A game can also have a version without a room: `local.js` with `runLocal(root, part)`, and `local` in `games/index.js`. Add `wide: true` if it is made for a big screen.

`onMessage` and `viewFor` are only called for players in the current round. Others see a "wait for the next round" screen.

### Leaving a game

The engine does this for every game. During a game the exit button, on the big screen and on the leader's phone, offers another game (same room, players and points) or leaving; so does the 👑 button. When everyone has left, the big screen goes back to the games by itself. If all phones are only offline, it waits ten minutes.

### Buttons on the leader's phone

You don't have to do anything for this. `engine/remote.js` finds every button, list, checkbox and text field that a game draws on the big screen or in its settings, and shows it on the leader's phone; `style.css` hides the buttons on the big screen while someone leads. To make it work well:

- Give an icon button an `aria-label`: the phone shows that text.
- Use `button.go` for the one that moves the game on. It is always visible on the leader's phone; the others are behind the 👑 button.
- A button that is also something to read, such as a player's name in a team, gets the class `chip`: it stays visible on the big screen.
- Put `data-tv` on what needs the computer (`el("button", { "data-tv": true, ... })`), or on a box around it. It then stays on the big screen only.
- Never show a secret in a button's text on the big screen. The leader is a player too.

## Files

| File | What it does |
|---|---|
| `index.html`, `host.html`, `play.html` | menu, big screen, phone |
| `engine/net.js` | connections (PeerJS / WebRTC, or the relay) |
| `engine/lobby.js` | the big screen's lobby, players and messages |
| `engine/remote.js` | the big screen's half of the leader's controls |
| `engine/lead.js` | the leader's phone's half |
| `engine/evening.js` | points across the games, and what is on the wheel; only counting |
| `engine/account.js` | the host's account on the big screen, hidden while accounts are off |
| `engine/wheel.js` | how the wheel, the ranking and the winners look |
| `engine/night.js` | light or dark mode, dark until someone chooses; the phones follow the big screen. Dark colours: `.night[data-theme="..."]` below each theme, with `--glow` for what lies behind its pattern |
| `engine/faces.js` | the faces of players far away: the phone's camera, and the circles on the big screen |
| `engine/full.js` | full screen, and a phone as the big screen |
| `engine/phone.js` | the phone's join form and reconnecting |
| `engine/home.js` | the menu |
| `engine/qr.js` | draws the QR code |
| `engine/share.js` | the share button: the room's link and QR code for other devices |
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
| `games/draw/board.js` | the snail, and where its obstacles are |
| `games/draw/host.js`, `player.js`, `local.js` | its big screen, phone, and mode without phones |
| `games/draw/far.js` | the phone of someone who can't see the big screen |
| `games/draw/ink.js` | drawing, and sending it to the big screen |
| `games/draw/words.js`, `deck.js` | the words, and drawing them without repeating |
| `games/draw/fun.js` | jokes, funny rules and awards |
| `games/draw/hints.json`, `hints.js` | pictures and explanations |
| `games/cipher/rules.js` | فك الشيفرة: the key, turns, undo |
| `games/cipher/deck.js`, `words.js` | its words, the group's own words, checking a clue |
| `games/cipher/host.js`, `player.js`, `parts.js` | its big screen, phones, and what both draw |
| `games/mic/host.js`, `player.js` | التقط المايك: rules and big screen, phone |
| `games/mic/lists.js`, `words.js` | its word lists and their editor, the original words |
| `games/letters/host.js`, `player.js`, `content.js` | اسم، حيوان…: rules and big screen, phone, letters and categories |
| `games/fahem/host.js`, `player.js`, `prompts.js` | عامل حالو فاهم: rules and big screen, phone, the questions (25 per type) |
| `games/arena/host.js`, `player.js`, `layouts.js`, `questions.js` | الساحة: rules, clocks and big screen; phone; the boards for 4 to 10 players; the CSV reader |
| `games/arena/questions/` | الساحة's question files, one CSV per category, and how to add one |
| `games/wires/rules.js` | مولّد الحارة: the deal, the levels, turns, who may cut what |
| `games/wires/host.js`, `player.js`, `parts.js` | its big screen, phone, and the wires both draw |
| `games/laundry/host.js`, `player.js` | نشر الغسيل: rules and big screen; phone |
| `games/laundry/questions.js` | its questions, each with some answers for players who have no idea and for bots |
| `games/forehead/host.js`, `player.js`, `local.js` | مكتوب عالجبين: rules and big screen, phone, one phone for all |
| `games/forehead/parts.js`, `tilt.js` | the phone on the forehead; noticing a nod |
| `games/forehead/words.js`, `deck.js` | its words, and dealing them without repeating |
| `games/jiran/host.js`, `player.js`, `rules.js`, `questions.js` | حكي الجيران: the course of the game and big screen; phone; which answer someone meant; the questions |
| `games/songs/host.js`, `player.js`, `deck.js` | من أول ثانية: rules and big screen; phone; the player that cuts the clips |
| `games/songs/bank.js`, `files.js`, `telegram.js`, `names.js`, `library.js`, `practice.js` | its songs: what a song source must give; the host's files; the host's Telegram bot; what a song is called; the screen to choose and correct them; made-up tunes for test mode |

## Known limits

- The big screen's browser is the server, so that computer knows the secret word. It only shows it after someone presses the button, and only sends it to the drawer's phone. The same goes for the key in فك الشيفرة: it stays in that browser's memory, is never shown there before the end, and is only sent to the leaders' phones.
- While the host tab is closed or the laptop sleeps, the game stands still; see "Continue or start new". After a refresh, the room and its players come back with the same code. التقط المايك, the letters game, عامل حالو فاهم, الساحة, مولّد الحارة, حكي الجيران and نشر الغسيل also keep their game; the other games return to the lobby.
- Some networks (work, school, hotels, some mobile operators) block direct connections between devices. So does some home Wi-Fi, for some phones only. Such a phone sends its messages through a relay instead, a small Cloudflare Worker (`hunt/src/relay.js`, its address is `RELAY_URL` in `engine/net.js`). It needs no key and is used only when there is no direct connection after 3 seconds. If the relay is down or its free daily limit is used up, only those phones are affected: they say they could not reach the big screen. Add `?relay` to a phone's address (`play.html?relay`) to force it through the relay, to test it.
- Rooms are found through the free public PeerJS server. If it is down, nobody can join, but a running game continues.
- The modes without a room work without internet, but only on a device that has opened the site before. Rooms always need the internet.
- Keeping the screen awake needs `https` or `localhost`, so it does not work over a plain `http://192.168…` address.

## Test log

| Date | Host | Phones | Result |
|---|---|---|---|
| 2026-12-20 | Chromium, Windows | 5 simulated phones on the same computer, public PeerJS server | Works: full round, late joiner, reload, reconnect, kick, leave |
| 2026-12-20 | Chromium, Windows | 3 simulated phones, Shut the Box | (old rules) Works: full game, reload, dropout and skip |
| 2026-12-22 | Chromium, Windows | 2 to 10 simulated phones, Shut the Box with a side per player | Works: full games, shut flaps still shut on the next turn, 5 to 10 sides, a player leaving on their turn, forged taps refused, big screen refreshed while the dice roll, the winner's tune and confetti on the big screen |
| 2026-12-20 | Chromium, Windows | 4 to 5 simulated phones, Draw and Guess | Works: teams 2v2 and 2v3, solo, late joiner, drawing on the phone (25 to 50 ms), reconnect while drawing, awards, two windows, no internet |
| 2026-12-20 | Chromium, Windows | 2 to 3 simulated phones, فك الشيفرة | Works: all three modes won and lost, undo, reload, a leader leaving and being replaced, own words; a viewer's phone never received the key |
| 2026-12-24 | Chromium, Linux | 3 to 8 simulated phones, فك الشيفرة with voting | Works: choosing teams, split votes, changing a vote, everyone agreeing, confirming with most of the team, voting to stop, the black word, joining late, a new game, all three modes; not yet on real phones |
| 2026-12-29 | Chromium, Linux | 4 to 8 simulated phones, فك الشيفرة, why a turn ended | Works: every reason in all three modes, a phone lost during a vote, light and dark, phones at 360x640; 3000 random games against the rules, no turn ended too early or too late |
| 2026-12-20 | Chromium, Windows | 2 to 4 simulated phones, التقط المايك | Works: early press, votes, ties, lock-out, late joiner, pause, word files; refresh of a phone and of the big screen; test mode without a network |
| 2026-12-21 | Chromium, Windows | 3 simulated phones, the letters game | Works: early finish, rejections, scores, pause, late joiner, refresh of a phone and of the big screen |
| 2026-12-21 | Chromium, Windows | 3 to 8 simulated phones, عامل حالو فاهم | Works: all four types, caught, survived, ties, no votes, skip by majority, forged messages refused; the faker's phone never received the question before the reveal; refresh of a phone and of the big screen; fits 1280×720 and 1920×1080 |
| 2026-12-21 | Chromium, Windows | 2, 3 and 10 simulated phones, and 2 real phones over PeerJS, الساحة | Works: full games on the board and in duels, land changes hands, predictions scored, forged judge taps and picks refused, only the judge's phone got the answer; big-screen refresh resumes the duel paused with the clocks kept; fits 1280×720 and phones at 360×640 |
| 2026-12-22 | Chromium, Linux | 2 to 5 simulated phones in test mode, مولّد الحارة | Works: full games on all levels, won, overheated and red wire cut, a player leaving, a lost connection skipped, forged messages refused, no phone received a wire it may not know; fits 1280×720 and phones at 360×640. Refreshing the big screen was not tested in a browser |
| 2026-12-22 | Chromium, Windows | 3 simulated phones in all ten games, 8 in Shut the Box, shared fonts and sizes, plum menu, olive game with evening pictures | Works: nothing cut off and no errors on the screens reached; the olive game played through to its results, a frame takes about 10 ms. Not tried on a real TV or phone |
| 2026-12-29 | Chromium, Linux | 3, 4, 7 and 10 simulated phones, and one phone with bots, نشر الغسيل | Works: full games, the longest answers, ready answers, the result with authors and voters, the wheel afterwards; fits 1280×720 and phones at 360×640. Refreshing the big screen, 11 or 12 players and real phones were not tested |
| 2026-12-26 | Chromium, Linux | 6 and 12 simulated phones, the wheel and the ranking | Works: a game's end leading to the wheel, spinning, skipping, a turn passing on, the wheel turning and the next game starting by themselves, the end of the evening, points from every game's end; not yet on real phones |
| 2026-12-27 | Chromium, Linux | 3, 4 and 7 simulated phones in test mode, and one phone without a room, مكتوب عالجبين | Works: teams and alone, buttons, made-up tilt sensor values, correcting a word, guesser's phone reloaded mid-turn, ending early; fits 1280×720 and phones at 360×640. Real phone sensors, and refreshing the big screen, not tested |
| 2026-12-28 | Chromium, Linux | 2, 4 and 6 simulated phones, حكي الجيران | Works: full games with bots, both first answers wrong, an answer already open, stealing, accepting a refused answer, joining late, refresh of a phone and of the big screen while picking teams, a new leader, no closed answer sent to a phone; fits 1280×720, 1920×1080 and 1024×768. Not yet on real phones |
| 2026-12-28 | Chromium, Linux | 4 simulated phones over PeerJS, continue after closing the big screen | Works: closed and opened again an hour later by its clock in all games except من أول ثانية: 8 went on with their round, من المندسّ؟, فك الشيفرة and ارسم وخمّن returned to the lobby; start new, a second tab, a refresh, only points left. Accounts: a simulated passkey, signing in, letting in the big screen from the live address, signing out, deleting, forged requests refused; Google only with made-up keys, real phones not yet |
| 2026-12-28 | Chromium, Linux | 3 and 4 simulated phones, one of them far away, ارسم وخمّن, directly and through the relay | Works: the same drawing on both screens, also after the phone reloaded while someone drew; right and wrong guesses; no field for the other team; the word not on the far phone before the end. Not yet on real phones or from another house |
| 2026-12-29 | Chromium, Linux | 2 simulated phones with a made-up camera, faces on the big screen, as video and as still pictures through the relay | Works: on, off, bigger on their turn, back after the big screen was refreshed. Not yet with a real phone, a real camera or two houses |
| | Laptop | iPhone Safari, Wi-Fi | not tested yet |
| | Laptop | Android Chrome, mobile data | not tested yet |
