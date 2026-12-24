import './vendor/pako-1.0.11.min.js?v=20261118-delete-school-only';

// 无损压缩整个快照，不删字段或历史记录；15位字符避开代理字符区，减少Storage占用。
const prefix = 'ZXH20:DEFLATE15:';
function pack(bytes) {
  const output = []; let buffer = 0, bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte; bits += 8;
    if (bits >= 15) { bits -= 15; output.push(String.fromCharCode(32 + (buffer >>> bits))); buffer &= (1 << bits) - 1; }
  }
  if (bits) output.push(String.fromCharCode(32 + (buffer << (15 - bits))));
  return bytes.length + ':' + output.join('');
}
function unpack(value) {
  const separator = value.indexOf(':'), size = value.slice(0, separator), body = value.slice(separator + 1);
  const length = Number(size);
  if (separator < 1 || !/^[1-9]\d*$/.test(size) || !Number.isSafeInteger(length) || body.length !== Math.ceil(length * 8 / 15)) throw new Error('本地快照压缩格式损坏');
  const bytes = new Uint8Array(length); let buffer = 0, bits = 0, index = 0;
  for (let i = 0; i < body.length; i++) {
    const code = body.charCodeAt(i) - 32;
    if (code < 0 || code > 32767) throw new Error('本地快照压缩字符损坏');
    buffer = (buffer << 15) | code; bits += 15;
    while (bits >= 8 && index < length) { bits -= 8; bytes[index++] = (buffer >>> bits) & 255; }
    buffer &= (1 << bits) - 1;
  }
  if (index !== length || buffer !== 0) throw new Error('本地快照压缩长度损坏');
  return bytes;
}
export function encodeSnapshot(value) {
  const json = JSON.stringify(value);
  if (json.length < 4096) return json;
  const compressed = prefix + pack(window.pako.deflate(json));
  return compressed.length < json.length ? compressed : json;
}
export function decodeSnapshot(raw) {
  if (raw == null) return null;
  const json = raw.startsWith(prefix) ? window.pako.inflate(unpack(raw.slice(prefix.length)), { to: 'string' }) : raw;
  return JSON.parse(json);
}
