import type { ReactNode } from "react";
import { Peg } from "@/components/line-parts";
import { Spaced } from "@/components/marks";
import type { Corner } from "@/engine/table";

const rowsShown = 9;

/** The corner of a table on two pegs. Only to look at: what it shows is told in words beside it. */
export function SmallCloth({ corner, columns = 2, clean = false, children }: { corner: Corner | null; columns?: number; clean?: boolean; children?: ReactNode }) {
  const headings = corner?.headings.slice(0, columns) ?? Array.from({ length: columns }, () => "");
  return (
    <div className="small-cloth" data-clean={clean || undefined} aria-hidden="true">
      <Peg className="peg small-peg" />
      <Peg className="peg small-peg small-peg-far" />
      <table data-user-content="">
        <thead>
          <tr>
            {headings.map((heading, place) => (
              <th key={place}>{heading.trim()}</th>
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
