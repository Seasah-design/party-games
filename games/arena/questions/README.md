# أسئلة «الساحة»

Each category is one CSV file in this folder, saved as **UTF-8**. The game reads them when the page opens; the host's settings screen shows how many categories and questions were loaded, and any line it could not read.

## Add a category

1. Make a file here, for example `animals.csv` (letters, digits, `-`, `_` and `.` only), with this first line:

   ```
   id,type,clue,image,answer,alternatives,difficulty
   ```

2. One question per line:

   | column | what it holds |
   |---|---|
   | `id` | any short text, unique in the file (`ani01`) |
   | `type` | `text` or `image` |
   | `clue` | what the big screen shows (for `text`) |
   | `image` | for `image`: a file name in `images/`, e.g. `lion.jpg` (png, jpg, webp, gif or svg) |
   | `answer` | the answer the judge sees |
   | `alternatives` | other answers to accept, separated by `\|` (`أسد\|الليث`) |
   | `difficulty` | 1 (easy), 2 or 3. Easy questions come first in each game |

   A field with a comma in it goes in double quotes: `"نعم، بالتأكيد"`. A double quote inside is written twice: `""`.

3. Add a line to `categories.csv`: the file, the name players see, and an emoji.

   ```
   animals.csv,الحيوانات,🦁
   ```

4. Optional, for the site to work offline: add the CSV file to `FILES` in `sw.js` (leave the images out, so phones don't download them).

## Good to know

- A clue is never shown twice in one game. Aim for **40 questions or more** per category: a long duel can use 20 or more.
- Each tile on the board gets its own category. The biggest board (10 players) has 28 tiles, so with fewer categories than that some repeat. More categories, more variety.
- Pictures come only from this folder, never from a web search. Use photos you may share, such as those on Wikimedia Commons, about 960 px wide, and add each one to `images/CREDITS.md`.
- Keep clues short: they are read from across the room.
