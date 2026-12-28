import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// Canonical current shield, not the historical globe artwork.
const root = path.join(process.cwd(), "public");
const source = path.join(root, "logo-app.png");
const meta = await sharp(source).metadata();
if (meta.width !== 512 || meta.height !== 512) throw new Error("Expected current 512x512 brand source");
const sizes = [16, 32, 48, 96, 180, 192];
const buffers = new Map(await Promise.all(sizes.map(async size => [size, await sharp(source).resize(size,size).png().toBuffer()])));
for (const [file,size] of [["favicon-16x16.png",16],["favicon-32x32.png",32],["favicon-96x96.png",96],["apple-touch-icon.png",180],["icon-192.png",192],["android-chrome-192x192.png",192]]) await fs.writeFile(path.join(root,file),buffers.get(size));
for (const file of ["logo-512.png","icon-512.png","android-chrome-512x512.png","logo-main.png"]) await fs.copyFile(source,path.join(root,file));
// ICO directory with PNG-encoded 16,32,48,96 frames.
const frames = [16,32,48,96];
const header = Buffer.alloc(6+16*frames.length); header.writeUInt16LE(1,2);header.writeUInt16LE(frames.length,4);
let offset=header.length;
for(const [i,size] of frames.entries()){const b=buffers.get(size),pos=6+16*i;header[pos]=size;header[pos+1]=size;header.writeUInt16LE(1,pos+4);header.writeUInt16LE(32,pos+6);header.writeUInt32LE(b.length,pos+8);header.writeUInt32LE(offset,pos+12);offset+=b.length;}
await fs.writeFile(path.join(root,"favicon.ico"),Buffer.concat([header,...frames.map(size=>buffers.get(size))]));
console.log("Current UNIMALIA brand icons generated.");
