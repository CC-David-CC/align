// SPDX-License-Identifier: GPL-3.0-only
// Align in Playground (patches/pluraleyes.yaml in github.com/daijro/openplayground): an export downloaded as one
// file. A plain ZIP (stored, not compressed: the timelines are small and the audio doesn't shrink).
const table = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (bytes) => {
  let c = 0xffffffff
  for (const b of bytes) c = table[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** [{ name, bytes }] (names with / for folders) as a ZIP Blob. */
export function zip(entries) {
  const encoder = new TextEncoder()
  const parts = []
  const central = []
  let offset = 0
  for (const { name, bytes } of entries) {
    const n = encoder.encode(name)
    const crc = crc32(bytes)
    const local = new DataView(new ArrayBuffer(30))
    // Signature, version 2.0, flags (bit 11: UTF-8 names), stored, a date, CRC, sizes, name length.
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true)
    local.setUint16(12, 0x21, true) // 1 January 1980
    local.setUint32(14, crc, true)
    local.setUint32(18, bytes.length, true)
    local.setUint32(22, bytes.length, true)
    local.setUint16(26, n.length, true)
    parts.push(local, n, bytes)
    const dir = new DataView(new ArrayBuffer(46))
    dir.setUint32(0, 0x02014b50, true)
    dir.setUint16(4, 20, true)
    dir.setUint16(6, 20, true)
    dir.setUint16(8, 0x0800, true)
    dir.setUint16(14, 0x21, true)
    dir.setUint32(16, crc, true)
    dir.setUint32(20, bytes.length, true)
    dir.setUint32(24, bytes.length, true)
    dir.setUint16(28, n.length, true)
    dir.setUint32(42, offset, true)
    central.push(dir, n)
    offset += 30 + n.length + bytes.length
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, entries.length, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, end], { type: 'application/zip' })
}
