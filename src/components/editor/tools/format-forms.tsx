"use client";
/** Options of the tools that understand what is in a cell: phone numbers, dates and numbers. */
import { useState } from "react";
import { dateExample } from "@/components/steps/words";
import { cellCount } from "@/components/profile/words";
import { type DateFormat, dateFormats, readDate, settle, writeDate } from "@/engine/dates";
import type { NumberFormat } from "@/engine/numbers";
import { readCodes } from "@/engine/phones";
import type { Doubt } from "@/machine/types";
import { locale, t } from "@/i18n";
import { amount } from "@/lib/figures";
import { Check, Choice, ColumnPicks, Radios, TextLine } from "./fields";
import type { FormProps } from "./form-props";

const digits = (text: string) => text.replace(/\D/g, "").slice(0, 4);

export function PhonesForm({ desk, job, set }: FormProps<"phones">) {
  // What is typed is kept as it is, commas and all. The job gets the codes that are in it.
  const [codes, setCodes] = useState(() => job.codes.map((code) => `+${code}`).join(", "));
  const [length, setLength] = useState(job.bareLength || 10);
  return (
    <>
      <ColumnPicks legend="Phone columns" columns={desk.columns} kinds={desk.kinds} likely="phone" value={job.columns} onChange={(columns) => set({ ...job, columns: columns === "all" ? desk.columns.map(({ id }) => id) : columns })} />
      <Radios
        legend="Write them"
        value={job.style}
        onChange={(style) => set({ ...job, style })}
        options={[
          { value: "world", label: "+12125550119", note: t("Works from every country.") },
          { value: "digits", label: "2125550119", note: t("The way people dial at home.") },
        ]}
      />
      {job.style === "world" ? (
        <TextLine label="Country code of numbers without one" value={job.home && `+${job.home}`} onChange={(home) => set({ ...job, home: digits(home) })} placeholder="+1" inputMode="tel" note="Without it, those numbers keep only their digits." />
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
      <Left title="Could not be read as a phone number" doubts={desk.effect?.unreadable} />
    </>
  );
}

const longDay = (value: string, order: "day" | "month"): string => {
  const read = readDate(value, true);
  return read ? writeDate(settle(read, order), "long", locale(), false) : value;
};
export function DatesForm({ desk, job, set }: FormProps<"dates">) {
  const doubts = desk.effect?.doubts ?? [];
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
      {doubts.length ? (
        <Left title="These can be read in two ways" doubts={doubts} tone="ochre">
          {(value) => t("{one} or {other}", { one: longDay(value, "day"), other: longDay(value, "month") })}
        </Left>
      ) : null}
      <Left title="Could not be read as a date" doubts={desk.effect?.unreadable} />
      <Check checked={job.keepTime} onChange={(keepTime) => set({ ...job, keepTime })}>
        Keep the time of day
      </Check>
    </>
  );
}

const groupNames: Record<NumberFormat["thousands"], string> = { "": "1234567", ",": "1,234,567", ".": "1.234.567", " ": "1 234 567", "'": "1'234'567" };
export function NumbersForm({ desk, job, set }: FormProps<"numbers">) {
  const doubts = desk.effect?.doubts ?? [];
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
      {doubts.length ? <Left title="These can be read in two ways" doubts={doubts} tone="ochre" /> : null}
      <Left title="Could not be read as a number" doubts={desk.effect?.unreadable} />
      <Check checked={job.units} onChange={(units) => set({ ...job, units })} note="Without them, spreadsheets can calculate with the numbers.">
        Keep signs such as €, USD and %
      </Check>
    </>
  );
}

/** Values the tool leaves alone. They keep their stains in the table. */
function Left({ title, doubts, tone = "red", children }: { title: string; doubts: readonly Doubt[] | undefined; tone?: "red" | "ochre"; children?: (value: string) => string }) {
  if (!doubts?.length) return null;
  const count = doubts.reduce((sum, doubt) => sum + doubt.count, 0);
  return (
    <section className="left-alone" data-tone={tone}>
      <h3>{title}</h3>
      <p data-user-content="">{cellCount(count)}</p>
      <ul data-user-content="">
        {doubts.slice(0, 12).map(({ column, value, count: times }) => (
          <li key={`${column} ${value}`}>
            <span dir="auto">{value}</span>
            {children ? <small>{children(value)}</small> : null}
            {times > 1 ? <span className="value-count">{amount(times)}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
