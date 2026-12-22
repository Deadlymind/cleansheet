import type { ReactNode } from "react";
import { Peg } from "@/components/line-parts";
import { Spaced } from "@/components/marks";
import type { Corner } from "@/engine/table";

const rowsShown = 9;
/** About how wide a cloth is, and what a column of names needs at least, in em. */
const [clothWidth, nameWidth] = [21, 4.5];
const isNumber = (text: string): boolean => text.replace(/\D/g, "").length * 2 > text.length;
/** The room for each column. Numbers get what they need, because a phone number without its end says nothing. Names share the rest and may be cut. */
function roomsOf(lists: readonly (readonly string[])[]): (string | undefined)[] {
  const needs = lists[0].map((_, place) => {
    const texts = lists.map((list) => list[place]?.trim() ?? "").filter(Boolean);
    if (texts.filter(isNumber).length * 2 <= texts.length) return 0;
    return Math.min(9.2, Math.max(3, ...texts.map((text) => text.length * 0.6 + 1.05)));
  });
  const sum = needs.reduce((all, need) => all + need, 0);
  const scale = Math.min(1, (clothWidth - nameWidth * needs.filter((need) => !need).length) / Math.max(1, sum));
  return needs.map((need) => (need ? `min(${(need * scale).toFixed(2)}em, 50cqi)` : undefined));
}

/** The corner of a table on two pegs. Only to look at: what it shows is told in words beside it. */
export function SmallCloth({ corner, columns = 2, clean = false, children }: { corner: Corner | null; columns?: number; clean?: boolean; children?: ReactNode }) {
  const headings = corner?.headings.slice(0, columns) ?? Array.from({ length: columns }, () => "");
  const rooms = roomsOf([headings, ...(corner?.rows ?? [])]);
  return (
    <div className="small-cloth" data-columns={columns} data-clean={clean || undefined} aria-hidden="true">
      <Peg className="peg small-peg" />
      <Peg className="peg small-peg small-peg-far" />
      <table data-user-content="">
        <thead>
          <tr>
            {headings.map((heading, place) => (
              <th key={place} style={{ width: rooms[place] }}>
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
