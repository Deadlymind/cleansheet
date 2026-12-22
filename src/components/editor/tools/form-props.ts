import type { JobOf, StepKind } from "@/engine/steps";
import type { Desk } from "../use-desk";

/** What every form of options gets: the job it changes, and the desk for everything around it. */
export type FormProps<Kind extends StepKind> = { desk: Desk; job: JobOf<Kind>; set: (job: JobOf<Kind>) => void };
