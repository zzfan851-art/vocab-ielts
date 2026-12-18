import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { readCloudConfig } from "./scripts/read-cloud-config.mjs";
const pkg=JSON.parse(readFileSync(new URL("./package.json",import.meta.url),"utf8"));

// Preserve the classic global arrays and their original order while keeping
// each generated data module small enough to cache independently.
const parts = new Map();
const vocabularyChunks = {
  name: "split-vocabulary",
  apply: "build",
  enforce: "pre",
  buildStart() { parts.clear(); },
  resolveId(id) { if (parts.has(id)) return id; },
  load(id) { return parts.get(id); },
  transform(code,id) {
    const match = /\/vocabulary-(highschool|ielts)\.js$/.exec(id);
    if (!match) return;
    const pack = match[1];
    const globalName = "VOCAB_" + pack.toUpperCase() + "_WORDS";
    const prefix = "window." + globalName + "=";
    if (!code.startsWith(prefix)) this.error("Unexpected vocabulary format: " + id);
    const words = JSON.parse(code.slice(prefix.length).trim().replace(/;$/, ""));
    const imports = [], names = [];
    let group = [], bytes = 0;
    function flush() {
      const name = "part" + names.length;
      const key = "virtual:words-" + pack + "-" + names.length;
      parts.set(key, "export default [" + group.join(",") + "];");
      imports.push("import " + name + " from " + JSON.stringify(key) + ";");
      names.push(name);
      group = [];
      bytes = 0;
    }
    for (const word of words) {
      const json = JSON.stringify(word);
      const size = Buffer.byteLength(json) + 1;
      if (bytes + size > 420000 && group.length) flush();
      group.push(json);
      bytes += size;
    }
    if (group.length) flush();
    return imports.join("\n") + "\n" + prefix + "[].concat(" + names.join(",") + ");";
  }
};

export default defineConfig({
  base: "./",
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  publicDir: "public",
  build: {
    rollupOptions: { output: {
      manualChunks(id) {
        if (parts.has(id)) return id.slice("virtual:".length);
      }
    }},
    outDir: "dist", sourcemap: false, target: ["es2020","chrome87","firefox78","safari14"] },
  plugins: [vocabularyChunks, {
    name:"use-existing-public-cloud-settings",
    enforce:"pre",
    load(id) {
      const filename=process.env.VOCAB_CONFIG_FILE;
      if(filename&&id.split("?")[0].endsWith("/supabase-config.js")){
        return `window.VOCAB_SUPABASE_CONFIG = ${JSON.stringify(readCloudConfig(filename))};`;
      }
    }
  }]
});
