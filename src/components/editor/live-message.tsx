"use client";

import { useLocale } from "@/use-locale";
import { display, type Message } from "@/lib/data/display";

// Notifications can appear before the initial dictionary request finishes.
export function LiveMessage({ message }: { message: Message }) {
  useLocale();
  return <span translate="no">{display(message)}</span>;
}
