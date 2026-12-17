import type { Dataset, DatasetStats } from "./types";

export function computeStats(ds: Dataset): DatasetStats {
  const cols = ds.columns.length;
  const colHasValue = new Array<boolean>(cols).fill(false);
  const seen = new Set<string>();
  let emptyCells = 0;
  let emptyRows = 0;
  let duplicateRows = 0;
  let cellsWithExtraSpaces = 0;

  for (const row of ds.rows) {
    let rowEmpty = true;
    for (let c = 0; c < cols; c++) {
      const v = row[c];
      if (v.trim() === "") {
        emptyCells++;
        if (v !== "") cellsWithExtraSpaces++;
      } else {
        rowEmpty = false;
        colHasValue[c] = true;
        const first = v.charCodeAt(0);
        const last = v.charCodeAt(v.length - 1);
        if (first === 32 || last === 32 || first === 9 || last === 9 || v.includes("  ")) cellsWithExtraSpaces++;
      }
    }
    if (rowEmpty) {
      emptyRows++;
      continue; // empty rows are counted separately, not as duplicates
    }
    const key = row.join("\u001f");
    if (seen.has(key)) duplicateRows++;
    else seen.add(key);
  }

  return {
    rows: ds.rows.length,
    columns: cols,
    cells: ds.rows.length * cols,
    emptyCells,
    emptyRows,
    emptyColumns: ds.rows.length ? colHasValue.filter((v) => !v).length : 0,
    duplicateRows,
    cellsWithExtraSpaces,
  };
}
