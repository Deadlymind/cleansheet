import type { ReactNode } from "react";
import { Peg } from "@/components/line-parts";
import { Spaced } from "@/components/marks";
import type { Corner } from "@/engine/table";

const rowsShown = 9;
/** About how wide a cloth is, in em. */
const clothWidth = 21.6;
const isNumber = (text: string): boolean => text.replace(/\D/g, "").length * 2 > text.length;
/** The room for each column in percent. Numbers get what they need, because a phone number without its end says nothing. Names share the rest and may be cut. */
function sharesOf(lists: readonly (readonly string[])[]): number[] {
  const wishes = lists[0].map((_, place) => {
    const texts = lists.map((list) => list[place]?.trim() ?? "").filter(Boolean);
    const numbers = texts.filter(isNumber).length * 2 > texts.length;
    const width = Math.max(3, ...texts.map((text) => text.length * (numbers ? 0.6 : 0.5) + 1.05));
    return { place, numbers, width: Math.min(width, numbers ? 9.2 : 7) };
  });
  const shares: number[] = [];
  let left = clothWidth;
  let waiting = wishes.length;
  for (const { place, numbers, width } of wishes.sort((a, b) => Number(b.numbers) - Number(a.numbers) || a.width - b.width)) {
    shares[place] = Math.max(3, Math.min(width, numbers ? left - 4 * (waiting - 1) : left / waiting));
    left -= shares[place];
    waiting -= 1;
  }
  return shares.map((width) => (100 * width) / clothWidth);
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
