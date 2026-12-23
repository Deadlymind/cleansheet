"use client";
/** Options of the tools that work on the text of single cells. */
import { type FormProps } from "./form-props";
import { caseNames, ruleNames } from "@/components/steps/words";
import { Spaced } from "@/components/marks";
import { type CaseMode } from "@/engine/spaces";
import { type CheckTest, finder } from "@/engine/steps";
import { t } from "@/i18n";
import { Check, ColumnPicks, Radios, TextLine } from "./fields";
import { Left } from "./left-alone";

export function LettersForm({ desk, job, set }: FormProps<"letters">) {
  return (
    <>
      <p className="form-story">Letters turn into nonsense when a file is saved one way and opened another. What was meant can be worked out again.</p>
      <dl className="before-after" data-user-content="">
        <dt>GarcÃ­a</dt>
        <dd>García</dd>
        <dt>MÃ¼ller &amp;amp; SÃ¶hne</dt>
        <dd>Müller &amp; Söhne</dd>
      </dl>
      <ColumnPicks legend="Columns" columns={desk.columns} kinds={desk.kinds} value={job.columns} onChange={(columns) => set({ ...job, columns })} all />
    </>
  );
}

export function SpacesForm({ desk, job, set }: FormProps<"spaces">) {
  return (
    <>
      <div className="form-set">
        <Check checked={job.ends !== false} onChange={(ends) => set({ ...job, ends })}>
          Remove spaces at the start and at the end
        </Check>
        <Check checked={job.repeated} onChange={(repeated) => set({ ...job, repeated })}>
          Collapse repeated spaces
        </Check>
        <Check checked={job.breaks} onChange={(breaks) => set({ ...job, breaks })}>
          Replace line breaks with a space
        </Check>
        <Check checked={job.invisible} onChange={(invisible) => set({ ...job, invisible })} note="Zero-width spaces, soft hyphens and non-breaking spaces.">
          Remove invisible characters
        </Check>
      </div>
      <ColumnPicks legend="Columns" columns={desk.columns} kinds={desk.kinds} value={job.columns} onChange={(columns) => set({ ...job, columns })} all />
    </>
  );
}

export function FillersForm({ desk, job, set }: FormProps<"fillers">) {
  return (
    <>
      <p className="form-story">Some words only say that there is nothing to say. Cells that hold nothing else become empty.</p>
      <label className="form-line">
        <span className="form-name">Words that mean nothing</span>
        <textarea className="field" rows={7} spellCheck={false} value={job.words.join("\n")} onChange={(event) => set({ ...job, words: event.target.value ? event.target.value.split("\n") : [] })} />
        <small>One in each line. Capitals make no difference, but Null, Nan and Nil stay: people have these names.</small>
      </label>
      <ColumnPicks legend="Columns" columns={desk.columns} kinds={desk.kinds} value={job.columns} onChange={(columns) => set({ ...job, columns })} all />
    </>
  );
}

export function ReplaceForm({ desk, job, set }: FormProps<"replace">) {
  const bad = job.pattern && job.find !== "" && !finder(job);
  return (
    <>
      <TextLine
        label="Find"
        value={job.find}
        onChange={(find) => set({ ...job, find })}
        placeholder={job.wholeCell ? t("(empty)") : undefined}
        fault={bad ? "Invalid regular expression. Check the pattern and try again." : undefined}
      />
      <TextLine label="Replace with" value={job.replace} onChange={(replace) => set({ ...job, replace })} placeholder={t("Leave empty to delete")} note={job.pattern ? "Use $1 for groups." : undefined} />
      <div className="form-set">
        <Check checked={job.matchCase} onChange={(matchCase) => set({ ...job, matchCase })}>
          Match case
        </Check>
        <Check checked={job.wholeCell} onChange={(wholeCell) => set({ ...job, wholeCell })} note="With nothing to find, this fills the empty cells.">
          Match entire cell
        </Check>
        <Check checked={job.pattern} onChange={(pattern) => set({ ...job, pattern })}>
          Regular expression
        </Check>
      </div>
      <ColumnPicks legend="Columns" columns={desk.columns} kinds={desk.kinds} value={job.columns} onChange={(columns) => set({ ...job, columns })} all />
    </>
  );
}

export function FillForm({ desk, job, set }: FormProps<"fill">) {
  return (
    <>
      <Radios
        legend="Fill empty cells with"
        value={job.from}
        onChange={(from) => set({ ...job, from })}
        options={[
          { value: "above", label: t("The cell above"), note: t("For lists that name a group once and leave the rows below it empty.") },
          { value: "below", label: t("The cell below") },
          { value: "text", label: t("A text of your own") },
        ]}
      />
      {job.from === "text" ? <TextLine label="Text" value={job.text} onChange={(text) => set({ ...job, text })} /> : null}
      <ColumnPicks legend="Columns" columns={desk.columns} kinds={desk.kinds} value={job.columns} onChange={(columns) => set({ ...job, columns })} />
    </>
  );
}

export function CaseForm({ desk, job, set }: FormProps<"case">) {
  return (
    <>
      <Radios legend="Letters" value={job.mode} onChange={(mode) => set({ ...job, mode })} options={(Object.keys(caseNames) as CaseMode[]).map((mode) => ({ value: mode, label: t(caseNames[mode]) }))} />
      <Check checked={job.onlyFlat} onChange={(onlyFlat) => set({ ...job, onlyFlat })} note="McDonald and iPhone stay as they are.">
        Only cells written in nothing but capitals or small letters
      </Check>
      <ColumnPicks legend="Columns" columns={desk.columns} kinds={desk.kinds} likely="text" value={job.columns} onChange={(columns) => set({ ...job, columns })} />
    </>
  );
}

export function CheckForm({ desk, job, set }: FormProps<"check">) {
  return (
    <>
      <p className="form-story">Changes nothing. It counts the cells that break a rule, in this table and in every file you run these steps on.</p>
      <Radios legend="Rule" value={job.test} onChange={(test) => set({ ...job, test })} options={(Object.keys(ruleNames) as CheckTest[]).map((test) => ({ value: test, label: t(ruleNames[test]), ...(test === "unique" && { note: t("Capitals and spaces make no difference.") }) }))} />
      {job.test === "inList" ? (
        <label className="form-line">
          <span className="form-name">Allowed values</span>
          <textarea className="field" rows={6} spellCheck={false} value={job.values.join("\n")} onChange={(event) => set({ ...job, values: event.target.value ? event.target.value.split("\n") : [] })} />
          <small>One in each line. Empty cells are allowed too.</small>
        </label>
      ) : null}
      <ColumnPicks legend="Columns" columns={desk.columns} kinds={desk.kinds} value={job.columns} onChange={(columns) => set({ ...job, columns: columns === "all" ? desk.columns.map(({ id }) => id) : columns })} />
      <Left desk={desk} kind="unreadable" title="These break the rule" />
    </>
  );
}

/** A value with its stray spaces made visible. */
export const Shown = ({ value }: { value: string }) => (value ? <Spaced text={value} /> : <em>{t("(empty)")}</em>);
