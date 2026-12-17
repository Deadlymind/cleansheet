export const faqs: { q: string; a: string }[] = [
  {
    q: "Is CleanSheet really free?",
    a: "Yes. CleanSheet is free to use with no account, no trial and no limits on the number of files. There are no paid tiers and no ads.",
  },
  {
    q: "Are my files uploaded to a server?",
    a: "No. Your file is read and processed entirely inside your browser using JavaScript. Nothing is sent to a server, stored in a database or shared with third parties. You can even disconnect from the internet after the page loads and keep working.",
  },
  {
    q: "Which file formats are supported?",
    a: "You can open CSV, TSV and TXT files (comma, semicolon, tab or pipe delimited, detected automatically) and Excel workbooks in .xlsx, .xlsm, .xls and .ods format. You can export to CSV, TSV or Excel .xlsx.",
  },
  {
    q: "How large can my file be?",
    a: "Files up to 100 MB are accepted. Because everything runs on your device, the practical limit depends on your computer's memory. Files with a few hundred thousand rows usually work smoothly in a modern browser.",
  },
  {
    q: "Will leading zeros in phone numbers, ZIP codes and IDs be kept?",
    a: "Yes. CleanSheet treats every value as text, so 00042 stays 00042 and 07911 123456 keeps its leading zero. Excel exports keep these values as text, and Excel number formats such as 00000 are respected when reading workbooks.",
  },
  {
    q: "How does phone number cleaning work?",
    a: "Phone cleaning strips spaces, dashes, dots and brackets, optionally drops extensions, and removes the country codes you list (for example +1 or +44), whether they are written with a plus sign, as 00, or—if you choose—without either when the length matches. You can add a trunk 0 after removing a code, and numbers from other countries keep their + prefix.",
  },
  {
    q: "Can I undo a change?",
    a: "Every action is recorded in the history panel. Use Undo and Redo (Ctrl+Z / Ctrl+Y), jump to any earlier step, or restore the original data with one click.",
  },
  {
    q: "How do I choose a worksheet in an Excel file?",
    a: "When a workbook has more than one worksheet, a sheet selector appears next to the file name at the top of the editor. Pick a sheet to load it.",
  },
  {
    q: "How are duplicates detected?",
    a: "By default a row is a duplicate when every cell matches an earlier row. You can compare only selected columns (for example just Email) and choose to ignore letter case and extra spaces. The first occurrence is always kept.",
  },
  {
    q: "Does CleanSheet change my original file?",
    a: "Never. Your original file is not modified. Cleaning happens on a copy in memory, and you download the result as a new file when you export.",
  },
];
