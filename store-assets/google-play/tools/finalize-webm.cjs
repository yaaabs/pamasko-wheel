// Add duration to Chrome MediaRecorder's streaming WebM header.
// This accepts the recorder layout (Info first, unknown Segment size, no SeekHead).
const fs = require('node:fs');

function vint(bytes, offset, id = false) {
  let width = 1;
  while (width <= 8 && !(bytes[offset] & (1 << (8 - width)))) width++;
  if (width > 8 || offset + width > bytes.length) throw Error('Invalid EBML header');
  let value = BigInt(bytes[offset] & (id ? 255 : (1 << (8 - width)) - 1));
  for (let i = 1; i < width; i++) value = (value << 8n) | BigInt(bytes[offset + i]);
  return { value, width };
}

function finalize(file, seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) throw Error('Invalid duration');
  const data = fs.readFileSync(file);
  const ebml = vint(data, 0, true), ebmlSize = vint(data, ebml.width);
  const segmentAt = ebml.width + ebmlSize.width + Number(ebmlSize.value);
  const segment = vint(data, segmentAt, true), segmentSize = vint(data, segmentAt + segment.width);
  const infoAt = segmentAt + segment.width + segmentSize.width;
  if (segment.value !== 0x18538067n || segmentSize.value !== (1n << BigInt(7 * segmentSize.width)) - 1n)
    throw Error('Expected streaming WebM Segment');
  const info = vint(data, infoAt, true), infoSize = vint(data, infoAt + info.width);
  if (info.value !== 0x1549a966n || infoSize.width !== 1 || infoSize.value + 11n >= 127n)
    throw Error('Unsupported WebM Info layout');
  const start = infoAt + info.width + infoSize.width, end = start + Number(infoSize.value);
  let scale = 1000000;
  for (let at = start; at < end;) {
    const id = vint(data, at, true), size = vint(data, at + id.width);
    const body = at + id.width + size.width;
    if (id.value === 0x4489n) throw Error('Duration already present');
    if (id.value === 0x2ad7b1n) scale = data.readUIntBE(body, Number(size.value));
    at = body + Number(size.value);
  }
  const duration = Buffer.alloc(11); duration.set([0x44, 0x89, 0x88]);
  duration.writeDoubleBE(seconds * 1e9 / scale, 3);
  const sizeByte = Buffer.from([0x80 | (Number(infoSize.value) + duration.length)]);
  fs.writeFileSync(file, Buffer.concat([data.subarray(0, infoAt + info.width), sizeByte,
    data.subarray(start, end), duration, data.subarray(end)]));
}

module.exports = finalize;
if (require.main === module) finalize(process.argv[2], Number(process.argv[3]));
