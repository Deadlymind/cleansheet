import type { Metadata } from "next";
import { SavedWork } from "@/components/site/saved-work";
import { CareSymbol, type SymbolName } from "@/components/symbols";
import { DesignNote } from "@/design/DesignSwitch";
import "@/styles/text.css";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "CleanSheet processes your CSV and Excel files entirely in your browser. No uploads, no accounts, no database and no tracking of your data.",
  alternates: { canonical: "/privacy/" },
};

const sections: readonly { symbol: SymbolName; off?: boolean; title: string; body: readonly string[]; saved?: boolean; design?: boolean }[] = [
  {
    symbol: "cloud",
    off: true,
    title: "The short version",
    body: ["CleanSheet never receives your files. Everything you open is read, cleaned and exported by code running inside your own browser tab. We have no servers that process data, no database and no user accounts."],
  },
  {
    symbol: "spaces",
    title: "What happens to your files",
    body: [
      "Your browser reads the file from your device. The table, your steps and your programmes are kept in this browser’s own storage, so that closing the tab loses nothing. The table you worked on before stays as well, so that you can go back to it. You can clear all of it here.",
      "Your original file is never modified.",
    ],
    saved: true,
  },
  {
    symbol: "account",
    off: true,
    title: "Data we collect",
    body: [
      "CleanSheet does not collect, store or transmit the contents of your files, the names of your files, or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain your spreadsheet data.",
    ],
  },
  {
    symbol: "fillers",
    title: "Cookies and local storage",
    body: ["CleanSheet does not use tracking or advertising cookies. Your browser saves your theme and language preferences in local storage for future visits. You can clear these preferences in your browser settings at any time."],
    design: true,
  },
  {
    symbol: "join",
    off: true,
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded by the application. File parsing uses open-source libraries (PapaParse and SheetJS) that are bundled with the site and run locally.",
      "A file only leaves this app when you send it to another Loadout app yourself. It then goes straight from one browser tab to the other.",
    ],
  },
  {
    symbol: "lookup",
    title: "Working offline",
    body: ["Once the editor has loaded you can disconnect from the internet and keep working. This is a simple way to verify that no data is sent anywhere."],
  },
  {
    symbol: "dates",
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date.", "Last updated: 23 December 2026"],
  },
];

export default function PrivacyPage() {
  return (
    <div className="sheet">
      <h1>Privacy policy</h1>
      <p className="sheet-lead">Your spreadsheets stay on your device.</p>
      <div className="linen">
        {sections.map(({ symbol, off, title, body, saved, design }) => (
          <section key={title} className="linen-row">
            <CareSymbol name={symbol} off={off} size={44} />
            <h2>{title}</h2>
            <div>
              {body.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {design ? <DesignNote /> : null}
              {saved ? <SavedWork /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
