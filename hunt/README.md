# The secret hunt

Its Arabic name is `title` in `site/words.js`, and is only written there.

A game that runs in the background of a whole evening. Everyone gets a secret target and something to get out of them. When it works, both press on their phones, and the hunter takes over the victim's target. A target who spots the hunter gets a point too, and the hunter goes on with another target. The most points win.

It doesn't need the laptop: a small Cloudflare Worker keeps the hunt, and one printed QR code per host ("house" in the code) lets phones join, look and report at any time.

- `src/rules.js`: the rules, without network. `src/challenges.js`: what can be asked. `src/index.js`: the service, one Durable Object per house.
- `site/`: the pages. `/` makes and prints the code and shows the result, `/h#<house>` is the phone. `site/style.css` and `site/qr.js` are copies of the site's own files.
- A phone only ever receives its own secret (`phoneView`), the big screen only counts (`screenView`).
- A hunt is deleted 12 hours after the last press. No keys belong in this folder.

`npm install`, then `npm run dev` to try it on this computer and `npm test` for the rules. Cloudflare deploys the folder by itself when the connected branch changes.
