/**
 * Hands a file dropped on the landing page to the editor during a client-side
 * navigation. Module state survives soft navigations, and nothing is persisted.
 */
let pending: File | null = null;

export function setPendingFile(file: File) {
  pending = file;
}

export function takePendingFile(): File | null {
  const file = pending;
  pending = null;
  return file;
}
