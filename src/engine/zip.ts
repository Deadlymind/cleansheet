/** Writes a ZIP archive: enough of the format for a handful of files, with names in any language. */
export type Entry = { name: string; bytes: Uint8Array<ArrayBuffer> };

const table = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value >>> 0;
});
export function crc32(bytes: Uint8Array): number {
  let sum = 0xffffffff;
  for (const byte of bytes) sum = (sum >>> 8) ^ table[(sum ^ byte) & 255];
  return (sum ^ 0xffffffff) >>> 0;
}

async function squeeze(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  if (typeof CompressionStream === "undefined" || bytes.length < 64) return null;
  const packed = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  return packed.length < bytes.length ? packed : null;
}

/** Two files of one name would overwrite each other when unpacked. */
export function freeNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf(".");
    const [stem, ending] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    let next = name;
    for (let count = 2; used.has(next.toLowerCase()); count += 1) next = `${stem} (${count})${ending}`;
    used.add(next.toLowerCase());
    return next;
  });
}

export async function zip(entries: readonly Entry[], made: Date): Promise<Blob> {
  const names = freeNames(entries.map(({ name }) => name));
  const time = (made.getHours() << 11) | (made.getMinutes() << 5) | (made.getSeconds() >> 1);
  const date = ((made.getFullYear() - 1980) << 9) | ((made.getMonth() + 1) << 5) | made.getDate();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const [index, { bytes }] of entries.entries()) {
    const name = new TextEncoder().encode(names[index]);
    const packed = await squeeze(bytes);
    const body = packed ?? bytes;
    const common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true); // version 2.0
    common.setUint16(2, 0x0800, true); // names are UTF-8
    common.setUint16(4, packed ? 8 : 0, true);
    common.setUint16(6, time, true);
    common.setUint16(8, date, true);
    common.setUint32(10, crc32(bytes), true);
    common.setUint32(14, body.length, true);
    common.setUint32(18, bytes.length, true);
    common.setUint16(22, name.length, true);
    const shared = new Uint8Array(common.buffer);
    const head = new Uint8Array([0x50, 0x4b, 3, 4, ...shared]);
    parts.push(head, name, body);
    const entry = new DataView(new ArrayBuffer(14));
    entry.setUint32(10, offset, true);
    directory.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, ...shared, ...new Uint8Array(entry.buffer)]), name);
    offset += head.length + name.length + body.length;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, new Uint8Array(end.buffer)], { type: "application/zip" });
}
