# أسئلة «الساحة»

Each category is one CSV file in this folder, saved as **UTF-8**. The game reads them when the page opens; the host's settings screen shows how many categories and questions were loaded, and any line it could not read.

## Add a category

1. Make a file here, for example `animals.csv` (letters, digits, `-`, `_` and `.` only), with this first line:

   ```
   id,type,clue,image,answer,alternatives,difficulty,wrong
   ```

2. One question per line:

   | column | what it holds |
   |---|---|
   | `id` | any short text, unique in the file (`ani01`) |
   | `type` | `text`, `image`, `list`, or a creative duel: `write`, `act` or `draw` (see below) |
   | `clue` | what the big screen shows (for `text`) |
   | `image` | for `image`: a file name in `images/`, e.g. `lion.jpg` (png, jpg, webp, gif or svg) |
   | `answer` | the answer the judge sees |
   | `alternatives` | other answers to accept, separated by `\|` (`أسد\|الليث`) |
   | `difficulty` | 1 (easy), 2 or 3. By default levels 2 and 3 come first, mixed, and the easy ones only when those run out; the host can choose to start easy |
   | `wrong` | optional: three wrong answers, separated by `\|`, for the four choices on the crowd's phones. Left empty, the game takes answers of other questions in the file, so all answers there must be of one kind (all cities, all animals) |

   A field with a comma in it goes in double quotes: `"نعم، بالتأكيد"`. A double quote inside is written twice: `""`.

3. Add a line to `categories.csv`: the file, the name players see, and an emoji.

   ```
   animals.csv,الحيوانات,🦁
   ```

4. Optional, for the site to work offline: add the CSV file to `FILES` in `sw.js` (leave the images out, so phones don't download them).

## Lists and creative duels

- `list` (`turns.csv`): the players name things in turn, for example cities, and the clue stays until one of them passes. In `answer` put a few examples to help the judge.
- `write`, `act`, `draw`: a file with only one of these. Fill in just `id`, `type` and `clue`; there is no answer, the others vote. In a `write` duel everyone writes, and nobody sees who wrote what before the vote. In an `act` duel each has 20 seconds. In a `draw` duel both draw at once, live on the big screen.
- These need 3 players or more. About 40% of the tiles on a board are creative duels. Keep 10 clues or more in each file.

## Songs: زمن الأغاني

`songs.csv` is a category of songs, played as a timeline: each duelist puts the song they hear in the right place between the years they already have. Its columns are different:

```
id,type,artist,answer,alternatives,year,youtube,start,difficulty
```

| column | what it holds |
|---|---|
| `type` | `song` (a file is all songs or has none) |
| `artist`, `answer` | the singer, and the name of the song |
| `year` | the year the song first came out, by this singer |
| `youtube` | the video: a YouTube link or its 11 characters. Up to three, separated by `\|`: the next one is tried when one is removed or not allowed on other sites |
| `start` | optional: the second to start at, for a song with a long introduction |

- The video plays on the judge's phone, never on the big screen. YouTube's [rules](https://developers.google.com/youtube/terms/required-minimum-functionality) don't allow covering or hiding the player, and its title gives the song away.
- The clock only runs while the song is heard. A song that doesn't play is replaced, and nobody loses time.
- Leave out a song when the sources don't agree on its year.
- Keep 40 songs or more: a duel can use 15 or more.

## Good to know

- A clue is never shown twice in one game. Aim for **40 questions or more** per category: a long duel can use 20 or more.
- Each tile on the board gets its own category. The biggest board (10 players) has 28 tiles, so with fewer categories than that some repeat. More categories, more variety.
- Pictures come only from this folder, never from a web search. Use photos you may share, such as those on Wikimedia Commons, about 960 px wide, and add each one to `images/CREDITS.md`.
- Keep clues short: they are read from across the room.
