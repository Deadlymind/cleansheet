"use client";

import type { Message } from "@/lib/data/display";
import { useReducer } from "react";
import type { Dataset, SourceFile } from "@/lib/data/types";

export interface HistoryEntry {
  id: number;
  label: Message;
  dataset: Dataset;
}

export interface EditorState {
  status: "empty" | "loading" | "ready";
  source: SourceFile | null;
  sheetNames: string[];
  activeSheet: string | null;
  original: Dataset | null;
  past: HistoryEntry[];
  present: HistoryEntry | null;
  future: HistoryEntry[];
}

type Action =
  | { type: "loading" }
  | { type: "loadFailed" }
  | { type: "load"; source: SourceFile; dataset: Dataset; sheetNames: string[]; activeSheet: string | null }
  | { type: "apply"; dataset: Dataset; label: Message }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "restore" }
  | { type: "jump"; id: number }
  | { type: "close" };

const MAX_HISTORY = 100;
let entryId = 0;
const entry = (label: Message, dataset: Dataset): HistoryEntry => ({ id: ++entryId, label, dataset });

export const initialEditorState: EditorState = {
  status: "empty",
  source: null,
  sheetNames: [],
  activeSheet: null,
  original: null,
  past: [],
  present: null,
  future: [],
};

function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case "loading":
      return { ...state, status: "loading" };
    case "loadFailed":
      return { ...state, status: state.present ? "ready" : "empty" };
    case "load":
      return {
        status: "ready",
        source: action.source,
        sheetNames: action.sheetNames,
        activeSheet: action.activeSheet,
        original: action.dataset,
        past: [],
        present: entry("Original data", action.dataset),
        future: [],
      };
    case "apply": {
      if (!state.present) return state;
      const past = [...state.past, state.present].slice(-MAX_HISTORY);
      return { ...state, past, present: entry(action.label, action.dataset), future: [] };
    }
    case "undo": {
      if (!state.present || state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      return { ...state, past: state.past.slice(0, -1), present: prev, future: [state.present, ...state.future] };
    }
    case "redo": {
      if (!state.present || state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return { ...state, past: [...state.past, state.present], present: next, future: rest };
    }
    case "restore": {
      if (!state.present || !state.original || state.present.dataset === state.original) return state;
      const past = [...state.past, state.present].slice(-MAX_HISTORY);
      return { ...state, past, present: entry("Restored original data", state.original), future: [] };
    }
    case "jump": {
      if (!state.present) return state;
      const timeline = [...state.past, state.present, ...state.future];
      const i = timeline.findIndex((e) => e.id === action.id);
      if (i === -1) return state;
      return { ...state, past: timeline.slice(0, i), present: timeline[i], future: timeline.slice(i + 1) };
    }
    case "close":
      return initialEditorState;
  }
}

export function useEditorState() {
  return useReducer(reducer, initialEditorState);
}
