import type { ReactNode } from "react";
import { Peg } from "@/components/line-parts";
import { Spaced } from "@/components/marks";
import type { Corner } from "@/engine/table";

const rowsShown = 9;
/** About how wide a text is, in em. Names may be cut, but a phone number without its end says nothing. */
function widthOf(text: string): number {
  let width = 0;
  for (const sign of text.trim()) width += /[\d+]/.test(sign) ? 0.6 : /\p{L}/u.test(sign) ? 0.54 : 0.33;
  return Math.min(width, /\d{3}/.test(text) ? 7.6 : 5.9);
}
/** The room for each column in percent, by its longest text. */
function sharesOf(lists: readonly (readonly string[])[]): number[] {
  const widths = lists[0].map((_, place) => Math.max(3, ...lists.map((list) => widthOf(list[place] ?? ""))) + 1.15);
  const whole = widths.reduce((sum, width) => sum + width, 0);
  return widths.map((width) => (100 * width) / whole);
}

/** The corner of a table on two pegs. Only to look at: what it shows is told in words beside it. */
export function SmallCloth({ corner, columns = 2, clean = false, children }: { corner: Corner | null; columns?: number; clean?: boolean; children?: ReactNode }) {
  const headings = corner?.headings.slice(0, columns) ?? Array.from({ length: columns }, () => "");
  const shares = sharesOf([headings, ...(corner?.rows ?? [])]);
  return (
    <div className="small-cloth" data-clean={clean || undefined} aria-hidden="true">
      <Peg className="peg small-peg" />
      <Peg className="peg small-peg small-peg-far" />
      <table data-user-content="">
        <thead>
          <tr>
            {headings.map((heading, place) => (
              <th key={place} style={{ width: `${shares[place].toFixed(1)}%` }}>
                {heading.trim()}
              </th>
            ))}
          </tr>
        </thead>
        <tbody key={clean ? "clean" : "dirty"}>
          {Array.from({ length: rowsShown }, (_, row) => (
            <tr key={row}>
              {headings.map((_, place) => (
                <td key={place}>
                  <Spaced text={corner?.rows[row]?.[place] ?? ""} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {children}
    </div>
  );
}
