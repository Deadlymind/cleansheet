import {
  ArrowDownUp,
  CaseSensitive,
  Columns3,
  Copy,
  Eraser,
  Filter,
  Phone,
  Replace,
  Rows3,
  Sparkles,
  TableColumnsSplit,
  type LucideIcon,
} from "lucide-react";

export type ToolId =
  | "quick"
  | "duplicates"
  | "emptyRows"
  | "emptyColumns"
  | "trim"
  | "case"
  | "phone"
  | "replace"
  | "filter"
  | "sort"
  | "columns";

export interface ToolDef {
  id: ToolId;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Runs immediately without a dialog. */
  instant?: boolean;
}

export const TOOL_GROUPS: { label: string; tools: ToolDef[] }[] = [
  {
    label: "Clean",
    tools: [
      { id: "quick", label: "Quick clean", description: "Trim, drop blanks and duplicates in one step", icon: Sparkles, instant: true },
      { id: "duplicates", label: "Remove duplicates", description: "Keep the first of identical rows", icon: Copy },
      { id: "emptyRows", label: "Remove empty rows", description: "Rows where every cell is blank", icon: Rows3, instant: true },
      { id: "emptyColumns", label: "Remove empty columns", description: "Columns with no values", icon: TableColumnsSplit, instant: true },
      { id: "trim", label: "Trim whitespace", description: "Leading, trailing and double spaces", icon: Eraser },
    ],
  },
  {
    label: "Transform",
    tools: [
      { id: "phone", label: "Clean phone numbers", description: "Digits only, strip country codes", icon: Phone },
      { id: "case", label: "Change case", description: "UPPER, lower, Title or Sentence", icon: CaseSensitive },
      { id: "replace", label: "Find & replace", description: "Text, whole cells or regex", icon: Replace },
    ],
  },
  {
    label: "Organize",
    tools: [
      { id: "filter", label: "Filter rows", description: "Keep or remove rows by value", icon: Filter },
      { id: "sort", label: "Sort rows", description: "Order by any column", icon: ArrowDownUp },
      { id: "columns", label: "Manage columns", description: "Rename, reorder and delete", icon: Columns3 },
    ],
  },
];

export const TOOLS: Record<ToolId, ToolDef> = Object.fromEntries(
  TOOL_GROUPS.flatMap((g) => g.tools).map((t) => [t.id, t]),
) as Record<ToolId, ToolDef>;
