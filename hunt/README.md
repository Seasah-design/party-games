# The secret hunt

Its Arabic name is `title` in `site/words.js`, and is only written there.

A game that runs in the background of a whole evening. Everyone gets a secret target and something to get out of them. When it works, both press on their phones, and the hunter takes over the victim's target. A target who spots the hunter gets a point too, and the hunter goes on with another target. The most points win.

It doesn't need the laptop: a small Cloudflare Worker keeps the hunt, and one printed QR code per host ("house" in the code) lets phones join, look and report at any time.

- `src/rules.js`: the rules, without network. `src/challenges.js`: what can be asked. `src/index.js`: the service, one Durable Object per house.
- `src/relay.js`: not part of the hunt. It carries the messages of the other games for phones that can't reach the big screen over Wi-Fi; `engine/net.js` uses it.
- `src/accounts.js`, `src/google.js`, `site/account.*`: not part of the hunt either. Accounts for hosts of all games, by fingerprint or Google; off until `ACCOUNTS` is `on` in `wrangler.jsonc`. See "Accounts for hosts" in the main README.
- `site/`: `/` leads to the games, which are the main window. `/h#<house>` is the phone, `/code#<house>` the page to send its link, or to print it as a QR code, `/results` the end on the big screen. `style.css` and `qr.js` are copied from the games by `party.js`.
- A phone only ever receives its own secret (`phoneView`), the big screen only counts (`screenView`).
- `src/time.js`: the host chooses this evening or two days, by the host's clock. Two days have a truce at night, and in the morning everybody caught is back.
- A hunt is deleted 12 hours after the last press, but never before its end. No keys belong in this folder.
- The other games: before every deploy, `party.js` copies `../try` into `site/party` (not in git) and adds `eyes.js`, the button that opens the secret game over any other game. It stops with an error when a line it changes in `../try` is not there any more. The secret game is optional: the host turns it on or off at any time with a switch and its settings, on the big screen or the leader's phone. While it is on, every phone in the room has the button and can join, and phones that scan the printed code are led into the room.

`npm install`, then `npm run dev` to try it on this computer and `npm test` for the rules. Cloudflare deploys the folder by itself when the connected branch changes.

The pages never contain their own address: the QR code is made from wherever the page is open. After changing the account's workers.dev name, deploy once more and make and print a new code, because browsers keep the host's key per address.
