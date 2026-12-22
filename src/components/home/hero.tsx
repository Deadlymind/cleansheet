"use client";
import { FolderOpen, Square } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useReducer, useRef } from "react";
import { Pulley } from "@/components/line-parts";
import { acceptedFiles } from "@/engine/read";
import { t } from "@/i18n";
import { useIntake } from "@/kit";
import { handOver } from "@/lib/hand-over";
import { usePastedTable } from "@/lib/pasted";
import { vars } from "@/lib/vars";
import { useLocale } from "@/use-locale";
import { CareLabel, countOf } from "./care-label";
import { Cloth, HangingTable } from "./cloth";
import { demo as wash, demoSteps } from "./demo";
import { lineReducer, lineStart } from "./line-state";
import { looks } from "./step-names";
import { Swing } from "./swing";

const end = demoSteps.length;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** "Your table needs a wash": the product at work. Pulling the line runs the real steps over a real table. */
export function Hero() {
  useLocale();
  const router = useRouter();
  const [state, dispatch] = useReducer(lineReducer, lineStart);
  const { stage, fresh, playing } = state;
  const off = useMemo(() => new Set(state.off), [state.off]);
  const demo = useMemo(() => wash(off), [off]);
  const line = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const swing = useRef<Swing | null>(null);
  const held = useRef<{ x: number; at: number } | null>(null);
  const seen = useRef(0);

  const intake = useIntake({
    accept: acceptedFiles,
    multiple: true,
    dropText: t("Drop to open"),
    onFiles: (files) => {
      handOver(files);
      router.push(files.length > 1 ? "/batch/" : "/editor/");
    },
  });

  usePastedTable((table) => {
    handOver([table]);
    router.push("/editor/");
  });

  useEffect(() => {
    if (!body.current) return;
    const made = new Swing(body.current);
    swing.current = made;
    return () => made.stop();
  }, []);

  // Every step tugs at the line, and on a narrow screen the column it works on comes past.
  useEffect(() => {
    if (seen.current === stage) return;
    const forward = stage > seen.current;
    seen.current = stage;
    const still = calm();
    if (!still) swing.current?.tug(forward ? 1 : -0.6);
    const box = scroller.current;
    if (!box || box.scrollWidth <= box.clientWidth + 1) return;
    const strip = box.querySelector<HTMLElement>(`.strip:nth-child(${(stage ? looks[demoSteps[stage - 1]].column : 0) + 1})`);
    if (strip) box.scrollTo({ left: strip.offsetLeft - 12, behavior: still ? "auto" : "smooth" });
  }, [stage]);

  // The button pulls the line from knot to knot, one wave after the other.
  useEffect(() => {
    if (!playing) return;
    const skipped = stage > 0 && off.has(demoSteps[stage - 1]);
    const wait = stage === 0 ? 260 : skipped ? 220 : calm() ? 500 : looks[demoSteps[stage - 1]].time;
    const timer = setTimeout(() => dispatch({ type: "next" }), wait);
    return () => clearTimeout(timer);
  }, [playing, stage, off]);

  const hold = (place: number | null) => {
    const box = line.current;
    if (!box) return;
    if (place === null) {
      box.style.removeProperty("--held");
      delete box.dataset.held;
    } else {
      box.style.setProperty("--held", place.toFixed(3));
      box.dataset.held = "";
    }
  };
  const grab = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current = { x: event.clientX, at: stage };
    dispatch({ type: "stop" });
    hold(stage);
    if (!calm()) swing.current?.tug(0.25);
  };
  const pull = (event: PointerEvent<HTMLDivElement>) => {
    const start = held.current;
    const box = track.current;
    if (!start || !box) return;
    const place = Math.max(0, Math.min(end, start.at + ((event.clientX - start.x) / Math.max(1, box.clientWidth - event.currentTarget.offsetWidth)) * end));
    hold(place);
    if (Math.round(place) !== stage) dispatch({ type: "to", stage: place });
  };
  const release = () => {
    held.current = null;
    hold(null);
  };
  const press = (event: KeyboardEvent<HTMLDivElement>) => {
    const places: Partial<Record<string, number>> = { ArrowRight: stage + 1, ArrowUp: stage + 1, PageUp: stage + 1, ArrowLeft: stage - 1, ArrowDown: stage - 1, PageDown: stage - 1, Home: 0, End: end };
    const wanted = places[event.key];
    if (wanted === undefined) return;
    event.preventDefault();
    dispatch({ type: "to", stage: wanted });
  };
  /** A click on the rope pulls the line to that place. */
  const jump = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget;
    if (event.button || event.target !== box) return;
    const handle = box.querySelector<HTMLElement>(".handle")?.offsetWidth ?? 0;
    const x = event.clientX - box.getBoundingClientRect().left - handle / 2;
    dispatch({ type: "to", stage: (x / Math.max(1, box.clientWidth - handle)) * end });
  };

  const done = demoSteps.slice(0, stage).filter((step) => !off.has(step));
  const step = stage ? demoSteps[stage - 1] : null;
  const time = playing && step && !off.has(step) ? looks[step].time : 240;
  return (
    <section className="hero">
      {intake.field}
      <div className="hero-words">
        <h1>Your table needs a wash</h1>
        <div className="hero-start">
          <p>CSV and Excel files come in with doubled rows, stray spaces and five ways to write a phone number. They go out clean, and never leave your device.</p>
          <div className="hero-buttons">
            {stage > 0 && !playing ? (
              <Link className="btn btn-main" href={`/editor/?sample=socks&wash=${done.join(",")}`}>
                Open this table in the editor
              </Link>
            ) : (
              <button type="button" className="btn btn-main" onClick={() => dispatch({ type: playing ? "stop" : "play" })}>
                {playing ? <Square size={17} fill="currentColor" aria-hidden="true" /> : null}
                {playing ? "Stop the wash" : "Wash this table"}
              </button>
            )}
            <button type="button" className="btn" onClick={intake.pick}>
              <FolderOpen size={19} aria-hidden="true" />
              Open your own file
            </button>
            <p>Or paste the cells you have copied in a spreadsheet.</p>
          </div>
        </div>
      </div>

      <div className="line" ref={line} style={vars({ "--at": stage, "--time": `${time}ms` })} data-untouched={state.untouched || undefined}>
        <span className="rope rope-pull" />
        <Pulley className="pulley pulley-near" />
        <Pulley className="pulley pulley-far" />
        <div className="track" ref={track} onPointerDown={jump}>
          {demoSteps.map((name, index) => (
            <span key={name} className="knot" data-done={index < stage || undefined} style={vars({ "--n": index + 1 })} />
          ))}
          <div
            className="handle"
            role="slider"
            tabIndex={0}
            aria-label="Pull the washing line"
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={end}
            aria-valuenow={stage}
            aria-valuetext={t("{done} of {all} steps done", { done: stage, all: end })}
            onPointerDown={grab}
            onPointerMove={pull}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
            onKeyDown={press}
          >
            <span>Pull</span>
          </div>
        </div>
        <div className="line-body" ref={body}>
          <div className="line-scroll" ref={scroller}>
            <Cloth demo={demo} stage={stage} off={off} fresh={fresh} />
          </div>
          <CareLabel demo={demo} state={state} onSwitch={(name) => dispatch({ type: "switch", step: name })} onPlay={() => dispatch({ type: "play" })} />
        </div>
      </div>
      <p className="hidden-text" role="status" data-user-content="">
        {step ? `${t(looks[step].name)}, ${off.has(step) ? t("stays in") : countOf(demo.counts[stage - 1])}` : ""}
      </p>
      <HangingTable demo={demo} stage={stage} />
    </section>
  );
}
