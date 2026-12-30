// npm run itch: сборка одним zip для itch.io. Сам ничего не публикует.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const root = 'dist';
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
const parts = [], central = [];
let offset = 0;
for (const f of files) {
  const name = Buffer.from(relative(root, f).replaceAll('\\', '/')), data = readFileSync(f), packed = deflateRawSync(data, { level: 9 });
  const head = Buffer.alloc(26);
  head.writeUInt16LE(20, 0); head.writeUInt16LE(0x0800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(0, 6); head.writeUInt16LE(0x21, 8);
  head.writeUInt32LE(crc32(data), 10); head.writeUInt32LE(packed.length, 14); head.writeUInt32LE(data.length, 18); head.writeUInt16LE(name.length, 22);
  parts.push(Buffer.from('PK\x03\x04', 'latin1'), head, name, packed);
  const c = Buffer.alloc(42);
  c.writeUInt16LE(20, 0); head.copy(c, 2); c.writeUInt32LE(offset, 38);
  central.push(Buffer.from('PK\x01\x02', 'latin1'), c, name);
  offset += 30 + name.length + packed.length;
}
const dir = Buffer.concat(central), end = Buffer.alloc(22);
end.write('PK\x05\x06', 0, 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
mkdirSync('.tmp', { recursive: true });
writeFileSync('.tmp/starting-monday-itch.zip', Buffer.concat([...parts, dir, end]));
console.log(`.tmp/starting-monday-itch.zip: файлов ${files.length}, ${(offset / 1048576).toFixed(2)} МБ`);
