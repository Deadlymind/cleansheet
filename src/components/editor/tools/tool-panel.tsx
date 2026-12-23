"use client";
import { ruleText, stepLooks } from "@/components/steps/words";
import type { Step } from "@/engine/steps";
import { t } from "@/i18n";
import { amount, counted } from "@/lib/figures";
import { useLocale } from "@/use-locale";
import { PanelHead } from "../panel";
import type { Desk } from "../use-desk";
import { CaseForm, CheckForm, FillersForm, FillForm, LettersForm, ReplaceForm, SpacesForm } from "./cell-forms";
import { JoinForm, LayoutForm, SplitForm } from "./column-forms";
import { DatesForm, NumbersForm, PhonesForm } from "./format-forms";
import { LookupForm } from "./lookup-form";
import { MergeForm } from "./merge-form";
import { DoublesForm, FilterForm, SortForm } from "./row-forms";
import { byDay, byNumber, isReady } from "./start-job";

/** The options of one tool. The table beside it shows what they would do. */
function ToolForm({ desk, step }: { desk: Desk; step: Step }) {
  switch (step.kind) {
    case "letters":
      return <LettersForm desk={desk} job={step} set={desk.setJob} />;
    case "spaces":
      return <SpacesForm desk={desk} job={step} set={desk.setJob} />;
    case "fillers":
      return <FillersForm desk={desk} job={step} set={desk.setJob} />;
    case "replace":
      return <ReplaceForm desk={desk} job={step} set={desk.setJob} />;
    case "fill":
      return <FillForm desk={desk} job={step} set={desk.setJob} />;
    case "case":
      return <CaseForm desk={desk} job={step} set={desk.setJob} />;
    case "doubles":
      return <DoublesForm desk={desk} job={step} set={desk.setJob} />;
    case "filter":
      return <FilterForm desk={desk} job={step} set={desk.setJob} />;
    case "sort":
      return <SortForm desk={desk} job={step} set={desk.setJob} />;
    case "layout":
      return <LayoutForm desk={desk} job={step} set={desk.setJob} />;
    case "split":
      return <SplitForm desk={desk} job={step} set={desk.setJob} />;
    case "join":
      return <JoinForm desk={desk} job={step} set={desk.setJob} />;
    case "phones":
      return <PhonesForm desk={desk} job={step} set={desk.setJob} />;
    case "dates":
      return <DatesForm desk={desk} job={step} set={desk.setJob} />;
    case "numbers":
      return <NumbersForm desk={desk} job={step} set={desk.setJob} />;
    case "merge":
      return <MergeForm desk={desk} job={step} set={desk.setJob} />;
    case "lookup":
      return <LookupForm desk={desk} job={step} set={desk.setJob} />;
    case "check":
      return <CheckForm desk={desk} job={step} set={desk.setJob} />;
    default:
      return null;
  }
}

/** What is still missing before the tool can do anything. */
function hint(step: Step): string {
  switch (step.kind) {
    case "doubles":
      return t("Select at least one column to compare.");
    case "phones":
      return step.columns.length ? t("Put a # where a digit belongs.") : t("Select at least one phone column.");
    case "check":
      return step.columns.length ? t("Type at least one allowed value.") : t("Select at least one column.");
    case "filter":
      return step.test === "inList" ? t("Tick one or more values above.") : byDay.includes(step.test) ? t("Choose a day to compare with.") : byNumber.includes(step.test) ? t("Type a number to compare with.") : t("Type a value to compare with.");
    case "replace":
      return step.columns.length ? t("Type the text you want to find.") : t("Select at least one column.");
    case "merge":
      return t("Tick a group to merge its spellings.");
    case "lookup":
      return step.table.id ? t("Tick at least one column to bring over.") : t("Choose the second table first.");
    case "join":
      return step.columns.length < 2 ? t("Choose at least two columns.") : t("Column names cannot be empty.");
    case "fillers":
      return step.columns.length ? t("Name at least one word.") : t("Select at least one column.");
    case "fill":
      return step.columns.length ? t("Type the text for the empty cells.") : t("Select at least one column.");
    default:
      return t("Select at least one column.");
  }
}

/** What the tool would do, counted on the whole table. */
function effectText(step: Step, effect: NonNullable<Desk["effect"]>): string {
  const { changed, size, problem, doubtful, unread } = effect;
  if (problem === "badPattern") return t("Invalid regular expression. Check the pattern and try again.");
  switch (step.kind) {
    case "filter":
      return t("Matching rows: {matching} of {total}. Remaining rows: {remaining}.", { matching: amount(step.keep ? size.after - doubtful : size.before - size.after), total: amount(size.before), remaining: amount(size.after) });
    case "doubles":
      return changed ? counted(changed, "{count} row will go.", "{count} rows will go.") : t("No duplicate rows found.");
    case "sort":
      return changed ? counted(changed, "{count} row will move.", "{count} rows will move.") : t("The rows are in this order already.");
    case "layout":
      return changed ? counted(changed, "{count} column will change.", "{count} columns will change.") : t("Nothing has changed yet.");
    case "check":
      return ruleText(unread);
    case "split":
    case "join":
    case "lookup":
      return counted(changed, "{count} new column", "{count} new columns");
    default:
      return changed ? counted(changed, "{count} cell will change.", "{count} cells will change.") : t("Nothing here would change.");
  }
}

export function ToolPanel({ desk, step, change }: { desk: Desk; step: Step; change: boolean }) {
  useLocale();
  const { effect } = desk;
  const look = stepLooks[step.kind];
  const name = t(look.name);
  const ready = isReady(step);
  const narrows = step.kind !== "sort" && step.kind !== "layout" && step.kind !== "split" && step.kind !== "join" && step.kind !== "lookup";
  // A check never changes anything. It is there for the files to come.
  const checks = step.kind === "check";
  const nothing = desk.tooSlow || (effect !== null && effect.changed === 0 && !checks);
  const text = !ready ? hint(step) : desk.tooSlow ? t("This pattern takes too long. Try a simpler one.") : effect ? effectText(step, effect) : t("Counting…");
  const leave = () => {
    desk.show(null);
    desk.focusGrid();
  };
  return (
    <form
      className="side-form"
      aria-label={name}
      onSubmit={(event) => {
        event.preventDefault();
        if (desk.tooSlow || (nothing && !change)) return;
        desk.applyTool();
        desk.focusGrid();
      }}
    >
      <PanelHead desk={desk} title={name} symbol={look.symbol} back />
      <div className="side-body">
        <ToolForm desk={desk} step={step} />
      </div>
      <div className="side-foot">
        <p className="effect" role="status" data-nothing={!ready || nothing || undefined} data-old={(ready && !effect && !desk.tooSlow) || undefined} data-user-content="">
          {text}
        </p>
        {narrows && ready && !nothing && (!checks || effect?.unread) ? (
          <button type="button" className="text-button" onClick={() => desk.setTouched(!desk.touched)}>
            {desk.touched ? "Show all rows" : step.kind === "filter" ? "Show the rows that go" : "Show them"}
          </button>
        ) : null}
        <div className="button-row">
          <button type="submit" className="btn btn-main" disabled={!ready || desk.tooSlow || (nothing && !change)} data-user-content="">
            {change ? t("Change this step") : name}
          </button>
          <button type="button" className="text-button" onClick={leave}>
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}
