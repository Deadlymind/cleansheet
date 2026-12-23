/**
 * Care symbols, as on the label inside a shirt. The outline says what is washed: a tub for cells,
 * a triangle for letters, an iron for formats, a square for rows and a circle for columns.
 * What is drawn inside says how. Switched off, a symbol is crossed out like "do not bleach".
 */
const tub = "M3 9.5c2.2-2.6 4.3-2.6 6.5 0s4.3 2.6 6.5 0 4.3-2.6 6.5 0 4.3 2.6 6.5 0L25.6 27H6.4L3 9.5Z";
const triangle = "M16 4.2 29 27.5H3L16 4.2Z";
const iron = "M3 26c.5-7.2 4.7-11 11.5-11h11.7L29 26H3Zm9-16.5h12.7l1.5 5.5";
const square = "M4.5 4.5h23v23h-23z";
const circle = "M16 3.5a12.5 12.5 0 1 1 0 25 12.5 12.5 0 0 1 0-25Z";

const drawings = {
  letters: [triangle, "m10.6 23.8 5.2-9.4M16.4 23.8l3.3-5.9"],
  spaces: [tub, "M10 17.2v4h12v-4"],
  fillers: [tub, "M10.5 19.5h4M17.5 19.5h4"],
  case: [tub, "m8.9 23 3.1-8 3.1 8M10 20.4h4M23 18.2V23M23 20.6a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0Z"],
  replace: [tub, "M10 17h11M18.6 14.6 21 17l-2.4 2.4M22 22H11M13.4 19.6 11 22l2.4 2.4"],
  similar: [tub, "M9.4 15.4c4 0 3.6 4.1 7.6 4.1M9.4 23.6c4 0 3.6-4.1 7.6-4.1h5.6"],
  fill: [tub, "M16 13.8v8.6M12.8 19.4l3.2 3.2 3.2-3.2"],
  check: [tub, "m11 18.6 3.4 3.4 6.8-7.2"],
  hand: [tub, "M9 4.2c3 0 4.3 1 6 3.5l5.4 8.1c1 1.6 0 3.4-1.7 3.4-1 0-1.9-.5-2.6-1.4l-2.5-3.2"],
  phones: [iron, "M16 20.6h.01"],
  dates: [iron, "M13.4 20.6h.01M18.6 20.6h.01"],
  numbers: [iron, "M11 20.6h.01M16 20.6h.01M21 20.6h.01"],
  blankRows: [square, "M9.5 16h13"],
  doubles: [square, "M9.5 13.2h13M9.5 18.8h13"],
  filter: [square, "M9 11.2h14M11.7 16h8.6M14.4 20.8h3.2"],
  sort: [square, "M10.5 21.5v-3M16 21.5V15M21.5 21.5v-11"],
  rows: [square, "m11.5 11.5 9 9M20.5 11.5l-9 9"],
  blankColumns: [circle, "M16 9.5v13"],
  columns: [circle, "M11.2 10v12M16 8.5v15M20.8 10v12"],
  split: [circle, "M16 8v4.5M16 19.5V24M13 16H8.2M10.4 13.8 8.2 16l2.2 2.2M19 16h4.8M21.6 13.8l2.2 2.2-2.2 2.2"],
  join: [circle, "M16 8v16M7.6 16h4.8M10.2 13.8l2.2 2.2-2.2 2.2M24.4 16h-4.8M21.8 13.8 19.6 16l2.2 2.2"],
  lookup: [circle, "M19 14.4a4.6 4.6 0 1 1-9.2 0 4.6 4.6 0 0 1 9.2 0ZM17.8 17.8l4.4 4.4"],
  cloud: ["M9.4 24.5a5.9 5.9 0 0 1-.6-11.8 8 8 0 0 1 15.3 1.9 5 5 0 0 1-.7 9.9H9.4Z"],
  account: [square, "M16 10a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4ZM10.4 22.6c.5-2.6 2.5-3.8 5.6-3.8s5.1 1.2 5.6 3.8"],
  odd: [tub, "M13.3 16.4a2.8 2.8 0 1 1 4.3 2.4c-1 .6-1.6 1-1.6 1.9", "M16 23.9h.01"],
} as const;
export type SymbolName = keyof typeof drawings;

export function CareSymbol({ name, off = false, size = 32, className = "" }: { name: SymbolName; off?: boolean; size?: number; className?: string }) {
  return (
    <svg className={`care ${className}`} data-off={off || undefined} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {drawings[name].map((path) => (
        <path key={path} d={path} strokeWidth={path.endsWith("h.01") ? 3.4 : undefined} />
      ))}
      <path className="care-cross" d="M3 3l26 26M29 3 3 29" />
    </svg>
  );
}
