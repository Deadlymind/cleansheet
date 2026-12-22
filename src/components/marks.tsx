/** What dirt looks like in a cell. The outlines are kept once on the page and used by every cell that needs them. */
import { creases, rings } from "./mark-shapes";

/** Put this on a page that shows marks, once. */
export function MarkShapes() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" className="mark-shapes">
      <defs>
        {rings.map(([outer, inner, drops], index) => (
          <g key={outer} id={`ring-${index}`} fill="currentColor">
            <path d={outer} fillOpacity=".14" />
            <path d={outer + inner} fillOpacity=".36" fillRule="evenodd" />
            <path d={drops} fillOpacity=".36" />
          </g>
        ))}
        {creases.map(([light, middle, dark], index) => (
          <g key={light} id={`creases-${index}`} fill="currentColor">
            <path d={light} fillOpacity=".07" />
            <path d={middle} fillOpacity=".14" />
            <path d={dark} fillOpacity=".25" />
          </g>
        ))}
        <g id="foam" stroke="var(--foam-line)" strokeWidth="1.4" fill="var(--foam)">
          <circle cx="13" cy="30" r="8" />
          <circle cx="24" cy="12" r="9" />
          <circle cx="36" cy="36" r="9.5" />
          <circle cx="28" cy="25" r="11" />
          <circle cx="44" cy="19" r="10" />
          <circle cx="52" cy="34" r="6" />
          <circle cx="38" cy="7" r="4.5" />
          <circle cx="9" cy="16" r="3.6" />
          <path d="M23 20.5a7 7 0 0 1 5-2.5M40 14.5a6 6 0 0 1 4-2M20 9a5.5 5.5 0 0 1 3.5-3" fill="none" strokeLinecap="round" />
        </g>
      </defs>
    </svg>
  );
}

/** A coffee ring. `seed` picks its shape and how it lies, so the same cell always has the same stain. */
export function Ring({ seed, tone = "ochre" }: { seed: number; tone?: "ochre" | "red" }) {
  const shape = seed % rings.length;
  const turn = ((seed * 47) % 29) - 14;
  return (
    <svg className="ring" data-tone={tone} viewBox="0 0 240 120" aria-hidden="true" focusable="false">
      <use href={`#ring-${shape}`} transform={`rotate(${turn} 100 60)`} />
    </svg>
  );
}

/** One cell's part of a crumpled column. Neighbouring cells fit together. */
export function Creases({ net, row }: { net: number; row: number }) {
  return (
    <svg className="creases" viewBox={`0 ${(row % 11) * 40} 240 40`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <use href={`#creases-${net % creases.length}`} />
    </svg>
  );
}

export function Foam() {
  return (
    <svg className="foam" viewBox="0 0 60 48" aria-hidden="true" focusable="false">
      <use href="#foam" />
    </svg>
  );
}

/** Cuts a text where it has spaces too many: in front, behind, and more than one in between. */
export function gapsIn(text: string): { text: string; gap: boolean }[] {
  const parts: { text: string; gap: boolean }[] = [];
  let from = 0;
  for (const { 0: run, index } of text.matchAll(/\s+/g)) {
    const end = index + run.length;
    // Between two words, the first space is the one that belongs there.
    const start = index > 0 && end < text.length ? index + 1 : index;
    if (start === end) continue;
    if (start > from) parts.push({ text: text.slice(from, start), gap: false });
    parts.push({ text: text.slice(start, end), gap: true });
    from = end;
  }
  if (from < text.length) parts.push({ text: text.slice(from), gap: false });
  return parts;
}

/** A text with its extra spaces shown as dots. */
export function Spaced({ text }: { text: string }) {
  const parts = gapsIn(text);
  if (!parts.some(({ gap }) => gap)) return text;
  return parts.map(({ text: part, gap }, index) =>
    gap ? (
      <i key={index} className="gap">
        {part}
      </i>
    ) : (
      part
    ),
  );
}
