/** How far the wash on the home page has got. */
import { type DemoStep, demoSteps } from "./demo";

export type LineState = {
  /** How many steps are done. */
  stage: number;
  /** Steps by number that may show their wave. Going back shows none. */
  fresh: readonly number[];
  playing: boolean;
  off: readonly DemoStep[];
  /** Nobody has pulled yet, so the handle shows once which way it goes. */
  untouched: boolean;
};
export type LineAction = { type: "to"; stage: number } | { type: "play" } | { type: "next" } | { type: "stop" } | { type: "switch"; step: DemoStep };

export const lineStart: LineState = { stage: 0, fresh: [], playing: false, off: [], untouched: true };
const end = demoSteps.length;

function to(state: LineState, wanted: number): LineState {
  const stage = Math.max(0, Math.min(end, Math.round(wanted)));
  if (stage === state.stage) return state;
  if (stage < state.stage) return { ...state, stage, fresh: [] };
  return { ...state, stage, fresh: [...state.fresh, ...Array.from({ length: stage - state.stage }, (_, index) => state.stage + index + 1)] };
}

export function lineReducer(before: LineState, action: LineAction): LineState {
  const state = action.type === "switch" ? before : { ...before, untouched: false };
  switch (action.type) {
    case "to":
      return { ...to(state, action.stage), playing: false };
    case "play":
      // A clean table gets its dirt back first.
      return state.stage === end ? { ...state, stage: 0, fresh: [], playing: true } : { ...state, playing: true };
    case "next":
      return state.stage === end ? { ...state, playing: false } : to(state, state.stage + 1);
    case "stop":
      return { ...state, playing: false };
    case "switch": {
      const wasOff = state.off.includes(action.step);
      const number = demoSteps.indexOf(action.step) + 1;
      return {
        ...state,
        off: wasOff ? state.off.filter((step) => step !== action.step) : [...state.off, action.step],
        // Switched on again when the wash is past it, the step catches up.
        fresh: wasOff && number <= state.stage ? [number] : [],
      };
    }
  }
}
