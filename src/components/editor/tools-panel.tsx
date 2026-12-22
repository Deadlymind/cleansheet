"use client";
import { stepLooks } from "@/components/steps/words";
import { CareSymbol } from "@/components/symbols";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { toolGroups } from "./desk-bar";
import { PanelHead } from "./panel";
import type { Desk } from "./use-desk";

/** All tools at once, for screens without room for the menus. */
export function ToolsPanel({ desk }: { desk: Desk }) {
  useLocale();
  return (
    <>
      <PanelHead desk={desk} title={t("Tools")} symbol="columns" />
      <div className="side-body">
        {toolGroups.map(({ name, tools }) => (
          <section key={name}>
            <h3>{name}</h3>
            <div className="tool-list">
              {tools.map((kind) => (
                <button key={kind} type="button" onClick={() => desk.startTool(kind)}>
                  <CareSymbol name={stepLooks[kind].symbol} size={26} />
                  {stepLooks[kind].name}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
