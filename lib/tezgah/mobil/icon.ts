import { crc32 } from "@/lib/tezgah/pro/zip";

/**
 * Dış kütüphanesiz PNG. İki renkli (1 bit palet) simge; sıkıştırmasız zlib blokları.
 * Aynı girdi her çağrıda aynı baytı verir. 512 px simge ≈ 33 KB.
 */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function u32be(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function chunk(type: string, data: Uint8Array): number[] {
  const typeBytes = [...type].map((char) => char.charCodeAt(0));
  const body = Uint8Array.from([...typeBytes, ...data]);
  return [...u32be(data.length), ...body, ...u32be(crc32(body))];
}

function rgb(hexColor: string): [number, number, number] {
  if (!/^#[0-9a-f]{6}$/i.test(hexColor)) {
    throw new Error("Simge rengi pencere dışında.");
  }
  return [
    Number.parseInt(hexColor.slice(1, 3), 16),
    Number.parseInt(hexColor.slice(3, 5), 16),
    Number.parseInt(hexColor.slice(5, 7), 16),
  ];
}

/** Halka + sap: vitrin işareti. Maskable güvenli alanın (merkezden %40) içinde kalır. */
function glyph(x: number, y: number): boolean {
  const dx = x - 0.5;
  const dy = y - 0.42;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance >= 0.2 && distance <= 0.27) {
    return true;
  }
  return x >= 0.48 && x <= 0.52 && y >= 0.62 && y <= 0.76;
}

/** Kare PNG: zemin `background`, işaret `foreground`. `size` 16–1024 arası. */
export function buildMobilIconPng(size: number, background: string, foreground: string): Uint8Array {
  if (!Number.isInteger(size) || size < 16 || size > 1024) {
    throw new Error("Simge boyutu pencere dışında.");
  }
  const rowBytes = Math.ceil(size / 8);
  const raw = new Uint8Array((rowBytes + 1) * size);
  for (let row = 0; row < size; row += 1) {
    const base = row * (rowBytes + 1);
    raw[base] = 0;
    for (let col = 0; col < size; col += 1) {
      if (glyph((col + 0.5) / size, (row + 0.5) / size)) {
        raw[base + 1 + (col >> 3)]! |= 0x80 >> (col & 7);
      }
    }
  }

  const blocks: number[] = [0x78, 0x01];
  for (let offset = 0; offset < raw.length; offset += 65535) {
    const slice = raw.subarray(offset, Math.min(offset + 65535, raw.length));
    const last = offset + 65535 >= raw.length;
    blocks.push(last ? 0x01 : 0x00, slice.length & 0xff, slice.length >> 8, ~slice.length & 0xff, (~slice.length >> 8) & 0xff);
    for (const byte of slice) {
      blocks.push(byte);
    }
  }
  blocks.push(...u32be(adler32(raw)));

  const header = Uint8Array.from([...u32be(size), ...u32be(size), 1, 3, 0, 0, 0]);
  const palette = Uint8Array.from([...rgb(background), ...rgb(foreground)]);
  return Uint8Array.from([
    ...PNG_SIGNATURE,
    ...chunk("IHDR", header),
    ...chunk("PLTE", palette),
    ...chunk("IDAT", Uint8Array.from(blocks)),
    ...chunk("IEND", new Uint8Array(0)),
  ]);
}
