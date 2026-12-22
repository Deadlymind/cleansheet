export const siteConfig = {
  name: "CleanSheet",
  tagline: "Free online CSV & Excel cleaner",
  description:
    "Clean CSV and Excel files in your browser for free. Remove duplicates and empty rows, trim whitespace, fix phone numbers, change case, find & replace, filter rows and export to CSV or XLSX. Your data never leaves your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/cleansheet",
  loadout: "https://deadlymind.com/loadout",
  keywords: [
    "csv cleaner",
    "excel cleaner",
    "clean csv online",
    "remove duplicates csv",
    "remove empty rows excel",
    "clean phone numbers",
    "xlsx to csv",
    "data cleaning tool",
    "free spreadsheet cleaner",
  ],
};

export const pages = [
  { href: "/editor/", title: "Editor" },
  { href: "/batch/", title: "Many files" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;

/** For the old editor, which goes with the next step. */
export const navLinks = pages.map(({ href, title }) => ({ href, label: title }));
