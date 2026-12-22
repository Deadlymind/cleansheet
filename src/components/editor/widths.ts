/** How wide a column has to be to show what is in it. */
let pen: CanvasRenderingContext2D | null | undefined;
let family = "";
function widthOf(text: string, weight: number, size: number): number {
  if (typeof document === "undefined") return text.length * size * 0.56;
  pen ??= document.createElement("canvas").getContext("2d");
  family ||= getComputedStyle(document.body).fontFamily;
  if (!pen) return text.length * size * 0.56;
  pen.font = `${weight} ${size}px ${family}`;
  // Spaces that are too many are drawn as dots, a little wider than a space.
  const gaps = text.match(/^\s+|\s+$|\s{2,}/g)?.join("").length ?? 0;
  return pen.measureText(text).width + gaps * 3;
}

export const narrowest = 72;
export const widest = 900;
/** Room for the heading with its sign and button, or for the longest text, whichever needs more. */
export function naturalWidth(heading: string, texts: readonly string[]): number {
  const longest = [...new Set(texts)].sort((a, b) => b.length - a.length).slice(0, 6);
  const text = Math.max(0, ...longest.map((one) => widthOf(one.slice(0, 60), 550, 16))) + 32;
  return Math.ceil(Math.max(124, Math.min(320, Math.max(text, widthOf(heading, 700, 16) + 76))));
}
/** Room for the new text and the old one behind it. */
export function pairWidth(pairs: readonly (readonly [now: string, was: string])[]): number {
  const longest = [...pairs].sort((a, b) => b[0].length + b[1].length - a[0].length - a[1].length).slice(0, 8);
  return Math.ceil(Math.min(400, Math.max(0, ...longest.map(([now, was]) => widthOf(now.slice(0, 60), 550, 16) + widthOf(was.slice(0, 60), 450, 14.5))) + 42));
}
