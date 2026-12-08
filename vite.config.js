import { defineConfig } from "vite";
import { readCloudConfig } from "./scripts/read-cloud-config.mjs";

export default defineConfig({
  base: "./",
  publicDir: "public",
  build: { outDir: "dist", sourcemap: false, target: ["es2020","chrome87","firefox78","safari14"] },
  plugins: [{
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
