# CleanSheet

![The home page of CleanSheet: a dirty table hangs on a washing line, with coffee rings around stray spaces and crumpled columns where dates and phone numbers are written in several ways](.github/screenshot.jpg)

**Live at [cleansheet.deadlymind.com](https://cleansheet.deadlymind.com)**

Dirty tables go in, clean sheets come out. CleanSheet opens a CSV or Excel file, or cells pasted from a spreadsheet, looks it over, says what is wrong with it and mends it, step by step or with one button. It runs entirely in the browser: no server, no account, no upload.

## What it does

**Finds the stains.** Every file is looked through at once: garbled letters (`GarcÃ­a`), stray and invisible spaces, words for nothing (`n/a`, `--`), blank rows and columns, phone numbers, dates and numbers written in several ways, capitals in e-mail addresses, odd spellings of the same thing, duplicate rows, and cells that stand out in their column. Each finding says how many cells it is about, shows one of them before and after, and is fixed on its own or together with the others. What only a person can decide is never ticked.

**Shows what a tool will do before it does it.** All 20 tools work on a live preview in the table: the new text beside the old one, rows that would go struck through, and the count for the whole file.

- Rows: remove duplicates (all columns or some, keep the first, the last or the fullest), remove blank rows, filter by values, texts, numbers or dates, sort by several columns
- Columns: reorder, rename and delete, remove blank columns, split, join, look up columns in a second table, also where a name is spelled almost the same there
- Cells: trim, merge similar values, find and replace (also with regular expressions), change case, fill gaps, clear words for nothing, repair garbled letters, check them by a rule (no empty cells, no value twice, only numbers, dates, e-mail addresses or the values of a list)
- Formats: phone numbers, dates and numbers written one way, phone numbers also in a shape of one's own. What can be read in two ways is listed and left alone until somebody decides

**Remembers the steps.** Every change is a step with a switch: turn it off, change its options, take it out, or go back through the last 100 changes. The line below the table says why a cell is marked and what the file said in it, and any selection can be put back to that. Steps can be saved as a programme that finds its columns by their headings, whatever their order. It is offered again when the next file fits, and washes any number of files at once, with every worksheet of a workbook: each on its own, as a ZIP, or all in one table. A rule among the steps warns for every file with cells that break it.

**Keeps the receipts.** Beside the clean file there is a list of everything that was changed: every cell with its old and new text, every row that went, and the step that did it. What was left out or renamed while the file was read stands there too.

**Works like a spreadsheet.** Type into cells, copy and paste blocks to and from Excel, move with the keyboard, drag columns by their pegs, search the rows. A click on a heading shows how full the column is, how its values are spread and in how many ways they are written.

**Reads what is there.** CSV, TSV and TXT with the separator or the fixed widths of the columns, the encoding (UTF-8, UTF-16 and 15 older ones) and the line with the headings found automatically, and `.xlsx`, `.xlsm`, `.xls` and `.ods` with all their sheets. No file is needed either: copied cells open as a table when they are pasted, and the clean table can be copied back. Leading zeros stay. When a file leaves something open, such as whether its first line holds headings, the app says how it was read. Out come CSV, TSV, Excel or JSON.

Light and dark, 20 languages, right to left where it belongs, and it works offline once it has been opened.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/cleansheet/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works. The classic design keeps no tables, so when one is open there, the button opens this design in a new tab.

## Privacy

Files are read, washed and written on the visitor's device. The open table, the steps and the programmes are kept in this browser's storage so that closing the tab loses nothing, and can be cleared on the privacy page. The one cookie there is remembers the design if you change it. Nothing is sent anywhere.

## How it is built

Next.js 16 (static export), React 19, TypeScript and plain CSS. SheetJS and Papa Parse read and write the files. There is no UI library.

- **The washing machine is a web worker** (`src/machine`). It holds the table and answers questions: show these steps, give me rows 4,000 to 4,064, what would this step change. The page never holds more than the rows near the screen, so 100,000 rows scroll like 100. When a search pattern never comes to an end (`(a+)+$` can do that), the worker is ended after a while, a new one opens the same file, and only that step is left out.
- **A table is a list of columns, and every step is a pure function** (`src/engine`). A step copies only the columns it changes, so the table after each step is kept and undo, switches and previews cost next to nothing. Changing a step in the middle only runs what comes after it.
- **Findings are not a second opinion.** The scan makes the very job that would mend the problem and counts what it changes, so the number in the list is the number of cells that will change. The tests hold it to that on random tables, and check that a second wash finds nothing left to do.
- **Formats are decided by the whole column.** `03/04/2026` is only read when other dates in the column show which comes first, day or month. The same goes for `1,234` and for phone numbers without a country. A saved programme takes that knowledge along, because next month's file may be too short to tell.
- **Similar values** are the same for sure when only capitals, spaces, hyphens between words or the dots of abbreviations differ. Signs and digits always count: `A+` and `A-`, `C` and `C#`, `>5` and `<5` stay apart. Other accents, words in another order and slips of the keyboard are only suggested.
- **Work outlives a new version.** Steps count the rows of the file they were made for. When the app learns to read files better, it still reads the ones with older steps as it did before (`old` in `src/engine/read.ts`).
- **The grid** (`src/components/editor/grid.tsx`) draws only the rows and columns in view, moves the focus with `aria-activedescendant`, and stays within the height a browser can lay out, even with a million rows.
- **Everything on the line is drawn in SVG and CSS**: the pegs, the rope, the stains and the creases. There is no picture on the site.

```
src/app          pages, fonts, language switch
src/engine       the table, all steps, findings, reading and writing files
src/machine      the web worker and the client that talks to it
src/components   home page, workspace (editor), many files (batch), marks and symbols
src/kit          shared by all Loadout apps: files in and out, commands, history, drafts, offline
src/design       the button that changes the design
e2e              browser tests
```

## Development

Node.js 22 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run check      # lint, types, unit tests and build
npm run e2e        # browser tests on the built site
```

`npm run build` writes a static site to `out/`, which any web host can serve. Set `NEXT_PUBLIC_SITE_URL` to its address for the links, the sitemap and the preview pictures.

## Limits

- Files up to 100 MB. Beyond some hundred thousand rows the memory of the device decides.
- An Excel sheet ends at 1,048,576 rows and 16,384 columns, and one of its cells at 32,767 characters. CleanSheet says so before it writes a file that Excel could not open, and counts the texts it had to cut. A CSV file has no such ends.
- Formulas come in as their results, or as formulas when the file holds none, and the looks of an Excel sheet (colours, column widths) are not kept.
- When Excel opens a CSV file, it drops leading zeros and the last digits of long numbers. Choose Excel as the format to keep them there too.

Part of [Loadout](https://loadout.deadlymind.com), a set of free tools that keep files on the device.
