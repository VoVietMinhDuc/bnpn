// Chạy test tải k6 bằng Docker (không cần cài k6).
//   node scripts/k6.mjs [--target local|supabase] [--players 150] [--profile realistic|stress|spam]
//                       [--chaos 0.05] [--wrong-rate 0.25]
// --target supabase đọc URL + publishable key từ .env.

import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d;
};

function readEnvFile(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const target = arg("target", "local");
let restUrl;
let anonKey = "";
if (target === "supabase") {
  const env = { ...readEnvFile(join(root, ".env")), ...readEnvFile(join(root, ".env.local")) };
  const url = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  anonKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || "";
  if (!url || !anonKey) {
    console.error("✗ Không tìm thấy URL / publishable key trong .env");
    process.exit(1);
  }
  restUrl = `${url.replace(/\/$/, "")}/rest/v1`;
} else {
  restUrl = "http://host.docker.internal:54321";
}

const hostKey = process.env.HOST_KEY || readFileSync(join(root, ".host-key.local"), "utf8").trim();

const envArgs = {
  REST_URL: restUrl,
  ANON_KEY: anonKey,
  HOST_KEY: hostKey,
  PLAYERS: arg("players", "150"),
  PROFILE: arg("profile", "realistic"),
  CHAOS: arg("chaos", "0"),
  WRONG_RATE: arg("wrong-rate", "0.25"),
  JOIN_WINDOW: arg("join-window", "3"),
};

console.log(`k6 → ${restUrl} · ${envArgs.PLAYERS} người · ${envArgs.PROFILE} · chaos ${envArgs.CHAOS}`);

const dockerArgs = [
  "run", "--rm", "-i",
  "--add-host=host.docker.internal:host-gateway",
  "-v", `${root}:/work`,
  ...Object.entries(envArgs).flatMap(([k, v]) => ["-e", `${k}=${v}`]),
  "grafana/k6:1.3.0",
  "run", "--quiet", "/work/loadtest/k6/game.js",
];

const r = spawnSync("docker", dockerArgs, {
  stdio: "inherit",
  env: { ...process.env, MSYS_NO_PATHCONV: "1" },
});
process.exit(r.status ?? 1);
