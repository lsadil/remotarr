const text = new TextDecoder();

function bdecode(buf) {
  let i = 0, infoRange = null;
  const parse = (depth) => {
    const c = buf[i];
    if (c === 0x69) {
      const end = buf.indexOf(0x65, i);
      const n = Number(text.decode(buf.subarray(i + 1, end)));
      i = end + 1;
      return n;
    }
    if (c === 0x6c) {
      i++;
      const list = [];
      while (buf[i] !== 0x65) list.push(parse(depth + 1));
      i++;
      return list;
    }
    if (c === 0x64) {
      i++;
      const dict = {};
      while (buf[i] !== 0x65) {
        const key = text.decode(parse(depth + 1));
        const start = i;
        dict[key] = parse(depth + 1);
        if (depth === 0 && key === "info") infoRange = [start, i];
      }
      i++;
      return dict;
    }
    const colon = buf.indexOf(0x3a, i);
    if (colon < 0) throw new Error("bad torrent");
    const len = Number(text.decode(buf.subarray(i, colon)));
    const start = colon + 1;
    i = start + len;
    if (i > buf.length || Number.isNaN(len)) throw new Error("bad torrent");
    return buf.subarray(start, i);
  };
  return { value: parse(0), infoRange };
}

const str = (v) => (v instanceof Uint8Array ? text.decode(v) : v == null ? "" : String(v));
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function parseTorrent(bytes) {
  const { value, infoRange } = bdecode(bytes);
  const info = value?.info;
  if (!info || typeof info !== "object") throw new Error("bad torrent");
  const name = str(info["name.utf-8"] || info.name);
  const files = Array.isArray(info.files)
    ? info.files.map((f) => ({ path: (f["path.utf-8"] || f.path || []).map(str).join("/"), size: f.length || 0 }))
    : info.length != null ? [{ path: name, size: info.length }] : [];
  let hash = null;
  try { hash = hex(await crypto.subtle.digest("SHA-1", bytes.subarray(...infoRange))); } catch {}
  return { name, size: files.reduce((s, f) => s + f.size, 0) || null, files, hash };
}

function base32ToHex(s) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of s.toUpperCase()) bits += abc.indexOf(ch).toString(2).padStart(5, "0");
  return bits.match(/.{8}/g).map((b) => parseInt(b, 2).toString(16).padStart(2, "0")).join("");
}

export function parseMagnet(link) {
  if (!/^magnet:\?/i.test(link)) return null;
  const params = new URLSearchParams(link.slice(link.indexOf("?") + 1));
  const btih = params.getAll("xt").map((x) => /^urn:btih:([a-z0-9]+)$/i.exec(x)?.[1]).find(Boolean);
  const hash = !btih ? null : btih.length === 32 ? base32ToHex(btih) : btih.toLowerCase();
  return { name: params.get("dn") || "", size: Number(params.get("xl")) || null, files: [], hash };
}
