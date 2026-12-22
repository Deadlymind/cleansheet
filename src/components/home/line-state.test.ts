import { describe, expect, it } from "vitest";
import { type LineAction, lineReducer, lineStart, type LineState } from "./line-state";

const after = (...actions: LineAction[]): LineState => actions.reduce(lineReducer, lineStart);

describe("the washing line", () => {
  it("washes every step it is pulled past", () => {
    expect(after({ type: "to", stage: 3 })).toMatchObject({ stage: 3, fresh: [1, 2, 3], playing: false });
    expect(after({ type: "to", stage: 2 }, { type: "to", stage: 4 })).toMatchObject({ stage: 4, fresh: [1, 2, 3, 4] });
  });
  it("shows no wave on the way back", () => {
    expect(after({ type: "to", stage: 5 }, { type: "to", stage: 2 })).toMatchObject({ stage: 2, fresh: [] });
    expect(after({ type: "to", stage: 5 }, { type: "to", stage: 2 }, { type: "to", stage: 3 })).toMatchObject({ stage: 3, fresh: [3] });
  });
  it("stays between the first and the last step", () => {
    expect(after({ type: "to", stage: 99 }).stage).toBe(7);
    expect(after({ type: "to", stage: -1 }).stage).toBe(0);
  });
  it("knows whether anybody has pulled yet", () => {
    expect(after().untouched).toBe(true);
    expect(after({ type: "switch", step: "dates" }).untouched).toBe(true);
    // To take hold of the handle is enough.
    expect(after({ type: "stop" }).untouched).toBe(false);
    expect(after({ type: "to", stage: 2 }, { type: "to", stage: 0 })).toMatchObject({ stage: 0, untouched: false });
  });
  it("runs by itself to the end, and starts with the dirt when it is clean", () => {
    let state = after({ type: "play" });
    for (let step = 0; step < 7; step += 1) state = lineReducer(state, { type: "next" });
    expect(state).toMatchObject({ stage: 7, playing: true });
    state = lineReducer(state, { type: "next" });
    expect(state).toMatchObject({ stage: 7, playing: false });
    expect(lineReducer(state, { type: "play" })).toMatchObject({ stage: 0, playing: true, fresh: [] });
  });
  it("catches up on a step that is switched on again", () => {
    const off = after({ type: "to", stage: 6 }, { type: "switch", step: "phones" });
    expect(off).toMatchObject({ off: ["phones"], fresh: [] });
    expect(lineReducer(off, { type: "switch", step: "phones" })).toMatchObject({ off: [], fresh: [5] });
    expect(after({ type: "switch", step: "dates" }, { type: "switch", step: "dates" })).toMatchObject({ off: [], fresh: [] });
  });
});
