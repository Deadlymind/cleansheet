"use client";
import { Peg, Pulley } from "@/components/line-parts";
import { MarkShapes } from "@/components/marks";
import { useFile } from "./use-file";
import { Workspace } from "./workspace";
import "@/styles/profile.css";
import "@/styles/desk.css";
import "@/styles/grid.css";
import "@/styles/panel.css";

/** The workspace. Until the first table is there, a blank sheet hangs in its place. */
export function Editor() {
  const file = useFile();
  return (
    <>
      <MarkShapes />
      {file.intake.field}
      {file.opened ? <Workspace key={file.opened.token} file={file} /> : <Blank />}
    </>
  );
}

function Blank() {
  return (
    <div className="desk desk-blank" aria-busy="true">
      <div className="bar">
        <h1 className="bar-name">Clean your CSV or Excel file</h1>
      </div>
      <div className="desk-line">
        <div className="blank-top" aria-hidden="true">
          <span className="rope" />
          <Pulley />
          <Pulley />
          {Array.from({ length: 7 }, (_, index) => (
            <Peg key={index} />
          ))}
        </div>
        <p className="blank-words" role="status">
          Reading your file…
        </p>
      </div>
      <aside className="side" />
      <div className="status" />
    </div>
  );
}
