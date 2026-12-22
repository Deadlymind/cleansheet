/** The hardware of a washing line: clothes pegs and pulleys. */
import type { ComponentProps } from "react";

export function Peg(props: ComponentProps<"svg">) {
  return (
    <svg className="peg" viewBox="0 0 14 34.6" aria-hidden="true" focusable="false" {...props}>
      <path d="M1 3.5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3l-1 29a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2L1 3.5Z" fill="var(--peg)" />
      <path d="M9.5.5h.5a3 3 0 0 1 3 3l-1 29a2 2 0 0 1-2 2h-.5V.5Z" fill="var(--peg-2)" />
      <path d="M.9 14h12.2M.9 17.3h12.2" stroke="#0c2a47" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Pulley(props: ComponentProps<"svg">) {
  return (
    <svg className="pulley" viewBox="-27 -27 54 54" aria-hidden="true" focusable="false" {...props}>
      <circle r="25" fill="var(--linen)" stroke="var(--pulley-ink)" strokeWidth="3" />
      {["13.5 0", "4.2 12.8", "-10.9 7.9", "-10.9 -7.9", "4.2 -12.8"].map((place) => (
        <circle key={place} transform={`translate(${place})`} r="4.7" fill="var(--sky-2)" stroke="var(--pulley-ink)" strokeWidth="2" />
      ))}
      <circle r="4" fill="var(--pulley-ink)" />
    </svg>
  );
}
