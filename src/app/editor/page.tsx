import type { Metadata } from "next";
import { Suspense } from "react";
import { Editor } from "@/components/editor/editor";

export const metadata: Metadata = {
  title: "Editor — clean your CSV or Excel file",
  description:
    "Open a CSV or Excel file and clean it in your browser: remove duplicates and empty rows, trim spaces, fix phone numbers, filter, rename columns and export.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <Suspense>
      <Editor />
    </Suspense>
  );
}
