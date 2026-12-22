/** Files on their way from one page to another. They stay in memory: moving on inside the app does not reload it. */
let waiting: readonly File[] = [];

export function handOver(files: readonly File[]): void {
  waiting = files;
}

/** Takes the files. The next one who asks gets none. */
export function collect(): readonly File[] {
  const files = waiting;
  waiting = [];
  return files;
}
