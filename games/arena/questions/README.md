# أسئلة «الساحة»

Each category is one CSV file in this folder, saved as **UTF-8**. The game reads them when it is chosen; the host's settings screen shows how many categories and questions were loaded, and any line it could not read.

## Add a category

1. Make a file here, for example `animals.csv` (letters, digits, `-`, `_` and `.` only), with this first line:

   ```
   id,type,clue,image,answer,alternatives,difficulty,wrong,why
   ```

2. One question per line:

   | column | what it holds |
   |---|---|
   | `id` | any short text, unique in the file (`ani01`); don't reuse one, the game remembers which were asked |
   | `type` | `text` or `image` |
   | `clue` | the question; for `image` optional, shown above the picture instead of the category's line |
   | `image` | for `image`: a file name in `images/`, e.g. `lion.jpg` (png, jpg, webp, gif or svg) |
   | `answer` | the right answer |
   | `alternatives` | other right answers, separated by `\|`, so that they are never offered as wrong ones |
   | `difficulty` | 1 (easy), 2 or 3. A duel asks one of each, in that order |
   | `wrong` | three wrong answers, separated by `\|`: something a clever person could believe, of the same kind and length as the right one, and surely false. Left empty, the game takes answers of other questions in the file |
   | `why` | optional: one or two short sentences that explain the answer, shown after the question |

   A field with a comma in it goes in double quotes: `"Paris, France"`. A double quote inside is written twice: `""`.

3. Add a line to `categories.csv`: the file, the name players see, an emoji, and, if the clues are not questions themselves, the line shown above them.

   ```
   capitals.csv,عواصم العالم,🏛️,ما عاصمة هذه الدولة؟
   ```

4. Optional, for the site to work offline: add the CSV file to `FILES` in `sw.js` (leave the images out, so phones don't download them).

## Good to know

- Ask how something works, why it happens or what it means, rather than who said it or in which year.
- The right answer should not stand out by being the longest.
- A question is never asked twice in one game, and those of earlier evenings come last. A duel uses 3 or 4. Aim for 25 questions or more.
- Pictures come only from this folder, never from a web search. Use photos you may share, such as those on Wikimedia Commons, about 960 px wide, and add each one to `images/CREDITS.md`.
- Keep clues short: they are read from across the room.
