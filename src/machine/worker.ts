/** Runs the machine beside the page, so that a table with a million cells never holds up a click. */
import { faultOf, Machine } from "./machine";
import type { Answer, Request } from "./types";

const page = self as unknown as { postMessage: (answer: Answer) => void; onmessage: ((event: MessageEvent<Request>) => void) | null };

// A message to itself goes to the end of the line, behind whatever the page has asked in the meantime.
const { port1, port2 } = new MessageChannel();
const waiting: (() => void)[] = [];
port1.onmessage = () => waiting.shift()?.();
const breathe = () =>
  new Promise<void>((resolve) => {
    waiting.push(resolve);
    port2.postMessage(null);
  });

const machine = new Machine(
  (report) => page.postMessage({ report }),
  (version, done) => page.postMessage({ progress: { version, done } }),
  breathe,
  Date.now(),
);

page.onmessage = async ({ data: { id, call, in: input } }) => {
  try {
    page.postMessage({ id, out: await machine.answer(call, input) });
  } catch (error) {
    page.postMessage({ id, fault: faultOf(error) });
    return;
  }
  if (call === "show") await machine.inspect().catch(() => {});
};
