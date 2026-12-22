"use client";
import { ArrowLeft, X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import type { SymbolName } from "@/components/symbols";
import { CareSymbol } from "@/components/symbols";
import { t } from "@/i18n";
import type { Desk } from "./use-desk";

/** The top of everything that opens at the side. It takes the focus, so that the keyboard goes on from here. */
export function PanelHead({ desk, title, symbol, icon, back = false, take = true }: { desk: Desk; title: string; symbol?: SymbolName; icon?: ReactNode; /** Offers the way back to the wash programme. */ back?: boolean; take?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (take) heading.current?.focus({ preventScroll: true });
  }, [take]);
  return (
    <div className="side-head">
      {back ? (
        <button type="button" className="icon-button side-back" aria-label={t("Back to the wash programme")} title={t("Back to the wash programme")} onClick={() => desk.show({ kind: "programme" })}>
          <ArrowLeft size={21} aria-hidden="true" />
        </button>
      ) : null}
      {symbol ? <CareSymbol name={symbol} size={30} /> : icon}
      <h2 ref={heading} tabIndex={-1} dir="auto" data-user-content="">
        {title}
      </h2>
      <button
        type="button"
        className="icon-button side-close"
        aria-label={t("Close")}
        title={t("Close")}
        onClick={() => {
          desk.show(null);
          desk.focusGrid();
        }}
      >
        <X size={21} aria-hidden="true" />
      </button>
    </div>
  );
}
