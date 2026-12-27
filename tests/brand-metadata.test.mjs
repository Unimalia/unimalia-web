import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
test("brand metadata only points to present current icons",()=>{
  const layout=read("src/app/layout.tsx").toString();
  assert.ok(layout.includes("/favicon-96x96.png"));
  assert.ok(!existsSync(new URL("../src/app/favicon.ico",import.meta.url)));
  const master=read("public/logo-app.png");
  for(const name of ["logo-512.png","icon-512.png","android-chrome-512x512.png","logo-main.png"]) assert.deepEqual(read("public/"+name),master);
  for(const [name,size] of [["favicon-16x16.png",16],["favicon-32x32.png",32],["favicon-96x96.png",96],["apple-touch-icon.png",180],["icon-192.png",192]]){
    const b=read("public/"+name);assert.equal(b.readUInt32BE(16),size);assert.equal(b.readUInt32BE(20),size);
  }
  const ico=read("public/favicon.ico"); assert.equal(ico.readUInt16LE(2),1);assert.ok(Array.from({length:ico.readUInt16LE(4)},(_,i)=>ico[6+i*16]).includes(96));
  const manifest=JSON.parse(read("public/site.webmanifest"));for(const icon of manifest.icons)assert.ok(existsSync(new URL("../public"+icon.src,import.meta.url)));
});
