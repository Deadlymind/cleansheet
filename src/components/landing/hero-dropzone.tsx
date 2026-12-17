"use client";

import { useRouter } from "next/navigation";
import { FileDropzone } from "@/components/editor/file-dropzone";
import { setPendingFile } from "@/lib/pending-file";

export function HeroDropzone() {
  const router = useRouter();
  return (
    <FileDropzone
      onFile={(file) => {
        setPendingFile(file);
        router.push("/editor/");
      }}
    />
  );
}
