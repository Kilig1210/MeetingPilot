import fs from "node:fs";
import path from "node:path";

const requiredFiles = [
  "desktop/main.ts",
  "desktop/preload.ts",
  "src/app/App.tsx",
  "src/modules/audio/capture.ts",
  "src/modules/asr/asr-router.ts",
  "src/modules/llm/provider-adapter.ts",
  "src/modules/storage/db.ts",
  "src/modules/export/markdown.ts"
];

const missing = requiredFiles.filter((file) => !fs.existsSync(path.resolve(process.cwd(), file)));

if (missing.length > 0) {
  console.error("Missing required files:\n" + missing.join("\n"));
  process.exit(1);
}

console.log("Smoke config check passed.");
