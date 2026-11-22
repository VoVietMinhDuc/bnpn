// Quản lý DB cục bộ (docker) để test.
//   node scripts/db-local.mjs up      – bật Postgres + PostgREST, dựng schema + seed từ đầu
//   node scripts/db-local.mjs reset   – xóa sạch schema rồi dựng lại (giữ container)
//   node scripts/db-local.mjs down    – tắt và xóa container
//   node scripts/db-local.mjs psql    – in lệnh để mở psql

import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const compose = ["compose", "-f", join(root, "dev", "docker-compose.yml")];

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: opts.input ? ["pipe", "inherit", "inherit"] : "inherit", ...opts });
  if (r.status !== 0) {
    console.error(`✗ Lỗi khi chạy: ${cmd} ${args.join(" ")}`);
    process.exit(r.status ?? 1);
  }
}

function psqlFile(label, sql) {
  console.log(`• ${label}`);
  run("docker", ["exec", "-i", "bnpn-db", "psql", "-q", "-U", "postgres", "-v", "ON_ERROR_STOP=1"], {
    input: sql,
  });
}

function rebuild() {
  psqlFile("Xóa schema public + private", "drop schema if exists private cascade; drop schema if exists public cascade; create schema public;");
  psqlFile("Tạo role giống Supabase", readFileSync(join(root, "dev", "roles.sql"), "utf8"));
  const migDir = join(root, "supabase", "migrations");
  for (const f of readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
    psqlFile(`Migration ${f}`, readFileSync(join(migDir, f), "utf8"));
  }
  run("node", [join(root, "scripts", "build-seed.mjs")]);
  psqlFile("Nạp seed", readFileSync(join(root, "supabase", "seed.sql"), "utf8"));
  // PostgREST có thể đã chết nếu khởi động trước khi role authenticator tồn tại,
  // nên luôn khởi động lại để nạp schema mới.
  console.log("• Khởi động lại PostgREST");
  run("docker", [...compose, "up", "-d", "rest"], { stdio: "ignore" });
  run("docker", ["restart", "bnpn-rest"], { stdio: "ignore" });
  waitApi();
  console.log("✓ DB cục bộ sẵn sàng. API: http://127.0.0.1:54321");
}

function waitApi() {
  for (let i = 0; i < 60; i++) {
    const r = spawnSync(
      process.execPath,
      ["-e", "fetch('http://127.0.0.1:54321/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"],
      { stdio: "ignore" },
    );
    if (r.status === 0) return;
    spawnSync(process.execPath, ["-e", "setTimeout(()=>{},1000)"]);
  }
  console.error("✗ PostgREST không trả lời sau 60 giây (xem: docker logs bnpn-rest)");
  process.exit(1);
}

function waitHealthy() {
  for (let i = 0; i < 60; i++) {
    const r = spawnSync("docker", ["exec", "bnpn-db", "pg_isready", "-U", "postgres"], { stdio: "ignore" });
    if (r.status === 0) return;
    spawnSync(process.execPath, ["-e", "setTimeout(()=>{},1000)"]);
  }
  console.error("✗ Postgres không lên sau 60 giây");
  process.exit(1);
}

const cmd = process.argv[2];
if (cmd === "up") {
  run("docker", [...compose, "up", "-d"]);
  waitHealthy();
  rebuild();
} else if (cmd === "reset") {
  rebuild();
} else if (cmd === "down") {
  run("docker", [...compose, "down", "-v"]);
} else if (cmd === "psql") {
  console.log("docker exec -it bnpn-db psql -U postgres");
} else {
  console.log("Dùng: node scripts/db-local.mjs up | reset | down | psql");
  process.exit(1);
}
