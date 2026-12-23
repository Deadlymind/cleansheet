import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "CleanSheet processes your CSV and Excel files entirely in your browser. No uploads, no accounts, no database and no tracking of your data.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "CleanSheet never receives your files. Everything you open is read, cleaned and exported by code running inside your own browser tab. We have no servers that process data, no database and no user accounts.",
    ],
  },
  {
    title: "What happens to your files",
    body: [
      "When you choose or drop a file, your browser reads it from your device using the standard File API. The contents are kept in your tab's memory only while the editor is open.",
      "Cleaning steps, undo history and statistics are all computed locally. Closing or reloading the tab discards everything. Exports are generated locally and saved through your browser's normal download mechanism.",
      "Your original file is never modified.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "CleanSheet does not collect, store or transmit the contents of your files, the names of your files, or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain your spreadsheet data.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "CleanSheet does not use tracking or advertising cookies. Your browser saves your theme and language preferences in local storage for future visits. You can clear these preferences in your browser settings at any time.",
    ],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded by the application. File parsing uses open-source libraries (PapaParse and SheetJS) that are bundled with the site and run locally.",
    ],
  },
  {
    title: "Working offline",
    body: [
      "Once the editor has loaded you can disconnect from the internet and keep working. This is a simple way to verify that no data is sent anywhere.",
    ],
  },
  {
    title: "Changes to this policy",
    body: [
      "If this policy changes, the updated version will be published on this page with a new revision date.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-medium text-brand">Privacy</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 17, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
        <p className="text-[15px]">
          <strong>Your spreadsheets stay on your device.</strong> CleanSheet has no backend: it cannot see, store or share
          your data.
        </p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {s.title === "Cookies and local storage" ? <DesignNote /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
