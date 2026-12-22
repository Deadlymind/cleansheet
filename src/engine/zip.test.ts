import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { crc32, freeNames, zip } from "./zip";

const bytesOf = (text: string) => new TextEncoder().encode(text);

describe("ZIP archives", () => {
  it("knows the usual checksum", () => {
    expect(crc32(bytesOf("123456789"))).toBe(0xcbf43926);
  });
  it("can be read by another program, whatever the names", async () => {
    const long = "a,b\n1,2\n".repeat(500);
    const archive = await zip([{ name: "Übersicht März.csv", bytes: bytesOf("x") }, { name: "long.csv", bytes: bytesOf(long) }, { name: "long.csv", bytes: bytesOf("other") }], new Date(2026, 2, 4, 9, 5));
    const bytes = new Uint8Array(await archive.arrayBuffer());
    expect(bytes.length).toBeLessThan(long.length);
    const { FullPaths, FileIndex } = XLSX.CFB.read(bytes, { type: "array" }) as { FullPaths: string[]; FileIndex: { content: Uint8Array }[] };
    const texts = FullPaths.map((path, index) => [path.replace("Root Entry/", ""), FileIndex[index].content ? new TextDecoder().decode(Uint8Array.from(FileIndex[index].content)) : ""]);
    expect(texts.find(([name]) => name === "long.csv")?.[1]).toBe(long);
    expect(texts.find(([name]) => name === "long (2).csv")?.[1]).toBe("other");
    expect(new TextDecoder().decode(bytes)).toContain("Übersicht März.csv");
  });
  it("gives every file a name of its own", () => {
    expect(freeNames(["a.csv", "A.csv", "a (2).csv", "b"])).toEqual(["a.csv", "A (2).csv", "a (2) (2).csv", "b"]);
  });
});
