"use client";
/** Options of the tools that understand what is in a cell: phone numbers, dates and numbers. */
import { useState } from "react";
import { dateExample } from "@/components/steps/words";
import { type DateFormat, dateFormats } from "@/engine/dates";
import type { NumberFormat } from "@/engine/numbers";
import { cleanPhone, looksLikePhone, phoneDefaults, type PhoneOptions, readCodes, usualPattern } from "@/engine/phones";
import { locale, t } from "@/i18n";
import { stageKey, useAnswer } from "../use-answer";
import { Check, Choice, ColumnPicks, Radios, TextLine } from "./fields";
import type { FormProps } from "./form-props";
import { everyDay, Left } from "./left-alone";

const digits = (text: string) => text.replace(/\D/g, "").slice(0, 4);
const examples: Record<PhoneOptions["style"], string> = { world: "+12125550119", digits: "2125550119", pattern: "(212) 555-0119" };
/** Does not name its country. */
const bare = (value: string) => !/^\D*(?:\+|00)/.test(value);
/** The number of a column that shows best what the options do: one from home that does not say so. */
function typical(values: readonly string[], { home }: PhoneOptions): string {
  const phones = values.filter(looksLikePhone);
  const near = phones.filter((value) => home && cleanPhone(value, { ...phoneDefaults, home })?.startsWith(`+${home}`));
  return near.find(bare) ?? near[0] ?? phones.find(bare) ?? "";
}
/** Why a cell is left alone. */
function reason(value: string, job: PhoneOptions): string {
  if (!looksLikePhone(value)) return t("not a phone number");
  if (cleanPhone(value, { ...job, style: "world" })) return t("has more or fewer digits than your shape");
  return bare(value) && !job.home ? t("does not say its country") : t("has too few or too many digits");
}

export function PhonesForm({ desk, job, set }: FormProps<"phones">) {
  // What is typed is kept as it is, commas and all. The job gets the codes that are in it.
  const [codes, setCodes] = useState(() => job.codes.map((code) => `+${code}`).join(", "));
  const [length, setLength] = useState(job.bareLength || 10);
  const column = job.columns[0];
  const { value: values } = useAnswer(`${stageKey(desk)} ${column}`, async () => (column === undefined ? [] : (await desk.source.machine.call("values", { column, search: "", at: desk.at })).values.map(([value]) => value)));
  const example = typical(values ?? [], job);
  /** What each way of writing starts with. At home nobody dials the code of the own country. */
  const starts: Record<PhoneOptions["style"], PhoneOptions> = {
    world: { ...job, style: "world" },
    digits: { ...job, style: "digits", codes: job.codes.length || !job.home ? job.codes : [job.home] },
    pattern: { ...job, style: "pattern", pattern: job.pattern ?? usualPattern(job.home) },
  };
  const written = (style: PhoneOptions["style"]) => (example && cleanPhone(example, starts[style])) || examples[style];
  const setHome = (text: string) => {
    const home = digits(text);
    // A shape that nobody has changed goes with the country.
    set({ ...job, home, ...(job.pattern === usualPattern(job.home) && { pattern: usualPattern(home) }) });
  };
  return (
    <>
      <ColumnPicks legend="Phone columns" columns={desk.columns} kinds={desk.kinds} likely="phone" value={job.columns} onChange={(columns) => set({ ...job, columns: columns === "all" ? desk.columns.map(({ id }) => id) : columns })} />
      <Radios
        legend="Write them"
        value={job.style}
        onChange={(style) => {
          set({ ...job, ...starts[style] });
          setCodes(starts[style].codes.map((code) => `+${code}`).join(", "));
        }}
        options={[
          { value: "world", label: written("world"), note: t("Works from every country.") },
          { value: "digits", label: written("digits"), note: t("Only digits, the way people dial at home.") },
          { value: "pattern", label: written("pattern"), note: t("In a shape of your own.") },
        ]}
      />
      {job.style === "pattern" ? (
        <TextLine
          label="Shape"
          value={job.pattern ?? ""}
          onChange={(pattern) => set({ ...job, pattern })}
          note="Each # is a digit. Numbers from other countries are written with + and their code."
          fault={job.pattern?.includes("#") ? undefined : "Put a # where a digit belongs."}
        />
      ) : null}
      {job.style !== "digits" ? (
        <TextLine label="Country code of numbers without one" value={job.home && `+${job.home}`} onChange={setHome} placeholder="+1" inputMode="tel" note="Without it, those numbers stay as they are." />
      ) : (
        <>
          <TextLine
            label="Country codes to remove"
            value={codes}
            onChange={(text) => {
              setCodes(text);
              set({ ...job, codes: readCodes(text) });
            }}
            placeholder={t("e.g. +1, +44, +91")}
            note="Separate with commas. Matches “+44…” and “0044…”. Leave empty to only strip formatting."
          />
          <div className="form-set">
            <Check checked={job.bareLength > 0} onChange={(on) => set({ ...job, bareLength: on ? length : 0 })} note="Only when the length matches exactly.">
              Also remove codes without “+”
            </Check>
            {job.bareLength > 0 ? (
              <TextLine
                label="National number length"
                value={String(length || "")}
                inputMode="numeric"
                note="Used to spot codes written without “+”, e.g. 1 555 123 4567."
                onChange={(text) => {
                  const next = Math.min(15, Number(digits(text)));
                  setLength(next);
                  set({ ...job, bareLength: next || 1 });
                }}
              />
            ) : null}
            <Check checked={job.addZero} onChange={(addZero) => set({ ...job, addZero })}>
              Add leading 0 after removing
            </Check>
            <Check checked={job.keepPlus} onChange={(keepPlus) => set({ ...job, keepPlus })}>
              Keep “+” on other countries
            </Check>
          </div>
        </>
      )}
      <Check checked={job.dropExtension} onChange={(dropExtension) => set({ ...job, dropExtension })} note="Otherwise they stay behind the number, as in 2125550119 ext 204.">
        Drop extensions
      </Check>
      <Left desk={desk} kind="unreadable" title="These stay as they are">
        {({ value }) => reason(value, job)}
      </Left>
    </>
  );
}

export function DatesForm({ desk, job, set }: FormProps<"dates">) {
  const { century = "auto" } = job;
  const oldOrNew = desk.effect?.doubts.some(({ days }) => new Set(days?.map(({ year }) => year)).size > 1);
  return (
    <>
      <ColumnPicks legend="Date columns" columns={desk.columns} kinds={desk.kinds} likely="date" value={job.columns} onChange={(columns) => set({ ...job, columns: columns === "all" ? desk.columns.map(({ id }) => id) : columns })} />
      <Choice<DateFormat> label="Write them" value={job.format} options={dateFormats.map((format) => ({ value: format, label: dateExample(format) }))} onChange={(format) => set({ ...job, format, language: locale() })} />
      <Radios
        legend="What 03/04 means"
        value={job.order}
        onChange={(order) => set({ ...job, order })}
        options={[
          {
            value: "auto",
            label: t("What the other dates show"),
            note: job.usual ? t("When they give no answer: {way}, as in the file this programme was made with.", { way: job.usual === "day" ? t("Day first: 3 April") : t("Month first: 4 March") }) : t("Dates that can be read in two ways are left alone when the others give no answer."),
          },
          { value: "day", label: t("Day first: 3 April") },
          { value: "month", label: t("Month first: 4 March") },
        ]}
      />
      {oldOrNew || century !== "auto" ? (
        <Radios
          legend="What the year 45 means"
          value={century}
          onChange={(next) => set({ ...job, century: next })}
          options={[
            { value: "auto", label: t("What the other dates show") },
            { value: "1900", label: "1945", note: t("Years of two digits lie between {from} and {to}.", { from: "1930", to: "2029" }) },
            { value: "2000", label: "2045", note: t("Years of two digits lie between {from} and {to}.", { from: "1950", to: "2049" }) },
          ]}
        />
      ) : null}
      <Left desk={desk} kind="doubts" title="These can be read in more than one way">
        {everyDay}
      </Left>
      <Left desk={desk} kind="unreadable" title="Could not be read as a date" />
      <Check checked={job.keepTime} onChange={(keepTime) => set({ ...job, keepTime })}>
        Keep the time of day
      </Check>
    </>
  );
}

const groupNames: Record<NumberFormat["thousands"], string> = { "": "1234567", ",": "1,234,567", ".": "1.234.567", " ": "1 234 567", "'": "1'234'567" };
export function NumbersForm({ desk, job, set }: FormProps<"numbers">) {
  return (
    <>
      <ColumnPicks legend="Number columns" columns={desk.columns} kinds={desk.kinds} likely="number" value={job.columns} onChange={(columns) => set({ ...job, columns: columns === "all" ? desk.columns.map(({ id }) => id) : columns })} />
      <div className="form-pairs">
        <Choice
          label="Decimals"
          value={job.decimal}
          options={[
            { value: ".", label: t("Point: 0.5") },
            { value: ",", label: t("Comma: 0,5") },
          ]}
          onChange={(decimal) => set({ ...job, decimal, thousands: job.thousands === decimal ? "" : job.thousands })}
        />
        <Choice<NumberFormat["thousands"]>
          label="Thousands"
          value={job.thousands}
          options={(Object.keys(groupNames) as NumberFormat["thousands"][]).filter((sign) => sign !== job.decimal).map((sign) => ({ value: sign, label: groupNames[sign] }))}
          onChange={(thousands) => set({ ...job, thousands })}
        />
        <Choice
          label="Digits after the decimal sign"
          value={job.places === null ? "all" : String(job.places)}
          options={[{ value: "all", label: t("As they are") }, ...[0, 1, 2, 3, 4].map((places) => ({ value: String(places), label: String(places) }))]}
          onChange={(places) => set({ ...job, places: places === "all" ? null : Number(places) })}
        />
      </div>
      <Radios
        legend="What 1,234 means"
        value={job.reading}
        onChange={(reading) => set({ ...job, reading })}
        options={[
          {
            value: "auto",
            label: t("What the other numbers show"),
            note: job.usual ? t("When they give no answer: {way}, as in the file this programme was made with.", { way: job.usual === "." ? t("One thousand two hundred and thirty-four") : t("A little more than one") }) : t("Numbers that can be read in two ways are left alone when the others give no answer."),
          },
          { value: ".", label: t("One thousand two hundred and thirty-four") },
          { value: ",", label: t("A little more than one") },
        ]}
      />
      <Left desk={desk} kind="doubts" title="These can be read in more than one way" />
      <Left desk={desk} kind="unreadable" title="Could not be read as a number" />
      <Check checked={job.units} onChange={(units) => set({ ...job, units })} note="Without them, spreadsheets can calculate with the numbers.">
        Keep signs such as €, USD and %
      </Check>
    </>
  );
}
