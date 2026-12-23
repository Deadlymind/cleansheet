import type { SymbolName } from "@/components/symbols";

export type Question = { q: string; a: string; symbol: SymbolName; off?: boolean };

export const faqs: readonly Question[] = [
  {
    q: "Is CleanSheet really free?",
    a: "Yes. CleanSheet is free to use with no account, no trial and no limits on the number of files. There are no paid tiers and no ads.",
    symbol: "account",
    off: true,
  },
  {
    q: "Are my files uploaded to a server?",
    a: "No. Your file is read and processed inside your browser. Nothing is sent to a server or shared with anyone. You can disconnect from the internet after the page has loaded and keep working.",
    symbol: "cloud",
    off: true,
  },
  {
    q: "Is my work still there when I come back?",
    a: "Yes. The table and your steps are kept in this browser, and so is the table you worked on before it. They stay until you open other files or clear them on the privacy page. On a computer that you share, clear them when you are done.",
    symbol: "spaces",
  },
  {
    q: "Which file formats are supported?",
    a: "You can open CSV, TSV and TXT files, Excel workbooks (.xlsx, .xlsm, .xls) and .ods files, or paste cells you have copied in a spreadsheet. The app finds out by itself whether commas, semicolons, tabs, pipes or fixed widths separate the columns. You can export to CSV, TSV, Excel (.xlsx) or JSON. Only tables with more than 1,048,576 rows are too long for an Excel sheet.",
    symbol: "columns",
  },
  {
    q: "How large can my file be?",
    a: "Files up to 100 MB are accepted. Because everything runs on your device, the practical limit depends on your computer's memory. Files with a few hundred thousand rows usually work smoothly in a modern browser.",
    symbol: "sort",
  },
  {
    q: "Can I clean many files at once?",
    a: "Yes. Save your steps as a programme, open Many files and drop the tables in. Each one gets the same steps, and so does every worksheet of a workbook. You download them one by one, as a ZIP or as one table. With a rule among the steps, such as no empty cells, every file tells you how many cells break it.",
    symbol: "join",
  },
  {
    q: "Will leading zeros in phone numbers, ZIP codes and IDs be kept?",
    a: "Yes. CleanSheet treats every value as text, so 00042 stays 00042 and 07911 123456 keeps its leading zero. Excel exports keep these values as text, and Excel number formats such as 00000 are respected when reading workbooks.",
    symbol: "numbers",
  },
  {
    q: "How does phone number cleaning work?",
    a: "Every number gets the same shape: the international one, like +12125550119, plain digits, or a shape of your own, like (212) 555-0119. A number without a country code gets one only when the rest of the column shows where it is from, or when you name the country. What cannot be a phone number stays as it is.",
    symbol: "phones",
  },
  {
    q: "Can I undo a change?",
    a: "Yes. Undo and Redo (Ctrl+Z / Ctrl+Y) go back and forth through your last 100 changes. Every step also has its own switch: turn it off and the table looks as if it had never run.",
    symbol: "hand",
  },
  {
    q: "Can I see afterwards what was changed?",
    a: "Yes. Click on a cell, and the line below the table says what the file had in it. Under Download you can also save a list of all changes: every cell with its old and new text, and every row that went.",
    symbol: "lookup",
  },
  {
    q: "How do I choose a worksheet in an Excel file?",
    a: "When a workbook has more than one worksheet, a sheet selector appears next to the file name at the top of the editor. Every sheet keeps its own steps.",
    symbol: "blankColumns",
  },
  {
    q: "How are duplicates detected?",
    a: "By default a row is a duplicate when every cell matches an earlier row. You can compare only selected columns (for example just Email) and choose to ignore letter case and extra spaces. You decide which one stays: the first, the last or the one with the most filled cells.",
    symbol: "doubles",
  },
  {
    q: "Does CleanSheet change my original file?",
    a: "Never. Your original file is not modified. Cleaning happens on a copy in memory, and you download the result as a new file when you export.",
    symbol: "letters",
    off: true,
  },
];
