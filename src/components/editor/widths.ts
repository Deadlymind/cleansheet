/** How wide a column has to be to show what is in it. */
let pen: CanvasRenderingContext2D | null | undefined;
let family = "";
function widthOf(text: string, weight: number, size: number): number {
  if (typeof document === "undefined") return text.length * size * 0.56;
  pen ??= document.createElement("canvas").getContext("2d");
  family ||= getComputedStyle(document.body).fontFamily;
  if (!pen) return text.length * size * 0.56;
  pen.font = `${weight} ${size}px ${family}`;
  return pen.measureText(text).width;
}

export const narrowest = 72;
export const widest = 900;
/** Room for the heading with its sign and button, or for the longest text, whichever needs more. */
export function naturalWidth(heading: string, texts: readonly string[]): number {
  const longest = [...new Set(texts)].sort((a, b) => b.length - a.length).slice(0, 6);
  const text = Math.max(0, ...longest.map((one) => widthOf(one.slice(0, 60), 550, 15))) + 34;
  return Math.round(Math.max(124, Math.min(320, Math.max(text, widthOf(heading, 700, 16) + 76))));
}
