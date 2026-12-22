import type { Metadata } from "next";
import { Editor } from "@/components/editor/editor";
import { Header } from "@/components/site/header";

export const metadata: Metadata = {
  title: "Editor — clean your CSV or Excel file",
  description:
    "Open a CSV or Excel file and clean it in your browser: remove duplicates and empty rows, trim spaces, fix phone numbers, dates and spellings, filter, split and join columns, and export.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <>
      <Header />
      <main id="content" className="work-page">
        <Editor />
      </main>
    </>
  );
}
