"use client";
import { useEffect, useEffectEvent, useState } from "react";
import type { Desk } from "./use-desk";

/** Asks the machine again whenever `key` changes. The last answer stays until the next one is there, so that lists do not blink. */
export function useAnswer<Value>(key: string, ask: () => Promise<Value>): { value: Value | null; fresh: boolean } {
  const [answer, setAnswer] = useState<{ key: string; value: Value } | null>(null);
  const question = useEffectEvent(ask);
  useEffect(() => {
    let current = true;
    question().then(
      (value) => {
        if (current) setAnswer({ key, value });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [key]);
  return { value: answer?.value ?? null, fresh: answer?.key === key };
}

/**
 * Tells apart the tables that a tool can start with: another file, another sheet, other steps before it.
 * It goes by what the machine has shown already, because that is what the machine will answer for.
 */
export const stageKey = ({ seen: { file, ask }, at }: Desk): string => JSON.stringify([file, ask?.sheet, ask?.reading, ask?.steps.slice(0, at).map(({ id, off }) => [id, Boolean(off)])]);
