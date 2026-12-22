"use client";
import { Bookmark, Download, EllipsisVertical, Files, FileUp, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { describe, stepLooks } from "@/components/steps/words";
import { CareSymbol } from "@/components/symbols";
import { knowing, makeProgramme, openProgramme, type Programme, writeProgramme } from "@/engine/programme";
import { isByHand } from "@/engine/steps";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { keepProgramme, removeProgramme } from "@/lib/programmes";
import { useLocale } from "@/use-locale";
import { type Item, MenuButton } from "./menu";
import { PanelHead } from "./panel";
import { stepCount, useProgrammes } from "./programme-panel";
import { TextLine } from "./tools/fields";
import type { Desk } from "./use-desk";
import { newId } from "./work";

/** Steps that are worth keeping, for the next file of the same kind. */
export function ProgrammesPanel({ desk }: { desk: Desk }) {
  useLocale();
  const saved = useProgrammes();
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(() => t("Wash for {name}", { name: desk.file.opened?.file.name.replace(/\.[^.]+$/, "") ?? "" }));
  const nameOf = (index: number) => desk.nameAt(index);
  const good = desk.steps.flatMap((step, index) => (desk.isOff(step) || isByHand(step) ? [] : [{ step, index }]));
  const byHand = desk.steps.filter((step) => !step.off && isByHand(step)).length;

  const keep = async (programme: Programme) => {
    try {
      await keepProgramme(programme);
      toast.success(t("Saved “{name}”", { name: programme.name }), { id: "programme", description: t("It is offered whenever a file has these columns.") });
    } catch {
      toast.error(t("This browser does not let the page store anything."), { id: "programme" });
    }
  };
  const load = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const programme = openProgramme(await file.text());
    if (programme) await keep(programme);
    else toast.error(t("{name} is not a CleanSheet programme.", { name: file.name }), { id: "programme" });
  };
  const more = (programme: Programme): Item[] => [
    { id: "many", title: t("Run on many files"), icon: <Files size={19} aria-hidden="true" />, run: () => router.push(`/batch/?programme=${encodeURIComponent(programme.id)}`) },
    {
      id: "file",
      title: t("Save as a file, to pass on"),
      icon: <Download size={19} aria-hidden="true" />,
      run: () => save(new Blob([writeProgramme(programme)], { type: "application/json" }), fileName(programme.name, "json"), { quiet: true }),
    },
    {
      id: "delete",
      title: t("Delete"),
      icon: <Trash2 size={19} aria-hidden="true" />,
      apart: true,
      run: () => {
        void removeProgramme(programme.id);
        toast.success(t("Deleted “{name}”", { name: programme.name }), { id: "programme", action: { label: t("Undo"), onClick: () => void keepProgramme(programme) } });
      },
    },
  ];
  return (
    <>
      <PanelHead desk={desk} title={t("Programmes")} icon={<Bookmark size={25} aria-hidden="true" />} back />
      <div className="side-body">
        {good.length ? (
          <form
            className="save-steps"
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim() || !desk.shown) return;
              const steps = good.map(({ step }) => knowing(step, desk.outcomeOf(step.id)?.learnt));
              void keep(makeProgramme(newId(), name.trim(), steps, desk.shown.opened.columns));
            }}
          >
            <TextLine label={t("Save these steps as")} value={name} onChange={setName} />
            <ul className="save-list" data-user-content="">
              {good.map(({ step, index }) => (
                <li key={step.id}>
                  <CareSymbol name={stepLooks[step.kind].symbol} size={22} />
                  <span>
                    {t(stepLooks[step.kind].name)} <small>{describe(step, nameOf(index))}</small>
                  </span>
                </li>
              ))}
            </ul>
            {byHand ? <p className="side-note">Changes made by hand belong to this file only and are left out.</p> : null}
            <button type="submit" className="btn btn-main" disabled={!name.trim()}>
              Save programme
            </button>
          </form>
        ) : (
          <p className="side-note">Clean a file first. Then the steps can be saved here and run on the next one.</p>
        )}
        {saved.length ? (
          <section className="saved-list" aria-label={t("Saved programmes")}>
            <h3>Saved</h3>
            <ul data-user-content="">
              {saved.map((programme) => (
                <li key={programme.id}>
                  <span>
                    <strong>{programme.name}</strong>
                    <small>{stepCount(programme.steps.length)}</small>
                  </span>
                  <button type="button" className="icon-button" aria-label={t("Run {name}", { name: programme.name })} title={t("Run on this table")} onClick={() => desk.runProgramme(programme)}>
                    <Play size={19} aria-hidden="true" />
                  </button>
                  <MenuButton label={programme.name} title={t("More for {name}", { name: programme.name })} className="icon-button" items={more(programme)}>
                    <EllipsisVertical size={19} aria-hidden="true" />
                  </MenuButton>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      <div className="side-foot">
        <input ref={picker} type="file" accept=".json,application/json" hidden onChange={(event) => void load(event.target.files).then(() => { if (picker.current) picker.current.value = ""; })} />
        <button type="button" className="btn" onClick={() => picker.current?.click()}>
          <FileUp size={19} aria-hidden="true" />
          Open a programme
        </button>
        <Link href="/batch/" className="side-link">
          Wash many files with one
        </Link>
      </div>
    </>
  );
}
