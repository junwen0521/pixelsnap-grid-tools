#!/usr/bin/env node
// Convert an Aseprite sprite sheet JSON (array or hash format, with frameTags) into a Godot 4 SpriteFrames .tres.
// usage: node tools/aseprite-json-to-tres.mjs sheet.json [out.tres] [--res-dir res://sprites]
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const args = process.argv.slice(2); const di = args.indexOf("--res-dir"); let resDir = "res:/";
if (di >= 0) { resDir = args[di + 1].replace(/\/$/, ""); args.splice(di, 2); }
if (!args.length) { console.error("usage: aseprite-json-to-tres.mjs sheet.json [out.tres] [--res-dir res://sprites]"); process.exit(1); }
const jsonPath = args[0], outPath = args[1] || jsonPath.replace(/\.json$/i, "") + ".tres";
const data = JSON.parse(readFileSync(jsonPath, "utf8"));
const frames = Array.isArray(data.frames) ? data.frames : Object.entries(data.frames).map(([k, v]) => ({ filename: k, ...v }));
const meta = data.meta || {};
const png = meta.image ? basename(meta.image) : basename(jsonPath).replace(/\.json$/i, ".png");
const tags = (meta.frameTags && meta.frameTags.length ? meta.frameTags : [{ name: "default", from: 0, to: frames.length - 1 }]);
const q = (n) => String(n);

let sub = "", anims = [], id = 0;
for (const tag of tags) {
  const list = [];
  const durs = [];
  for (let i = tag.from; i <= tag.to; i++) {
    const f = frames[i]; if (!f) throw new Error("frame " + i + " of tag " + tag.name + " does not exist");
    const r = f.frame, name = "AtlasTexture_" + id++;
    sub += '[sub_resource type="AtlasTexture" id="' + name + '"]\natlas = ExtResource("1_sheet")\nregion = Rect2(' + [r.x, r.y, r.w, r.h].map(q).join(", ") + ")\n\n";
    list.push(name); durs.push(f.duration || 100);
  }
  // Godot plays frame_duration / speed seconds per frame: use the shortest frame as one time unit
  const unit = Math.min(...durs), speed = 1000 / unit;
  const fr = list.map((n, k) => '{\n"duration": ' + (durs[k] / unit).toFixed(2) + ',\n"texture": SubResource("' + n + '")\n}').join(", ");
  anims.push('{\n"frames": [' + fr + '],\n"loop": true,\n"name": &"' + tag.name + '",\n"speed": ' + speed.toFixed(1) + "\n}");
}
const out = '[gd_resource type="SpriteFrames" load_steps=' + (id + 2) + ' format=3]\n\n[ext_resource type="Texture2D" path="' + resDir + "/" + png + '" id="1_sheet"]\n\n' + sub + "[resource]\nanimations = [" + anims.join(", ") + "]\n";
writeFileSync(outPath, out);
console.log("wrote " + outPath + " (" + tags.length + " animation" + (tags.length === 1 ? "" : "s") + ", " + id + " frames)");
