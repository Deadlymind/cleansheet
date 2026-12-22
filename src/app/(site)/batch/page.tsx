import type { Metadata } from "next";
import { ManyFiles } from "@/components/batch/many-files";
import { MarkShapes } from "@/components/marks";
import "@/styles/batch.css";
import "@/styles/small-cloth.css";

export const metadata: Metadata = {
  title: "Clean many CSV and Excel files at once",
  description: "Run the same cleaning steps over many CSV and Excel files in one go. See what was removed from each file, then download them one by one, as a ZIP or as one table. Nothing is uploaded.",
  alternates: { canonical: "/batch/" },
};

export default function BatchPage() {
  return (
    <>
      <MarkShapes />
      <ManyFiles />
    </>
  );
}
