// Jalankan: node scripts/laporan.ts
// Menyimpan hasil tes, cakupan, dan gas di data/laporan/<commit>/. Kode kontrak harus sudah di-commit.
import { exec, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const kontrak = fileURLToPath(new URL("../", import.meta.url));
const git = (...isi: string[]) => execFileSync("git", isi, { cwd: kontrak, encoding: "utf8" }).trim();
if (git("status", "--porcelain", "--", ".") !== "") throw new Error("Commit perubahan di kontrak/ dulu, supaya laporan cocok dengan hash commit.");

const commit = git("rev-parse", "HEAD");
const tujuan = `${kontrak}../data/laporan/${commit.slice(0, 7)}/`;
mkdirSync(tujuan, { recursive: true });

const jalankan = promisify(exec);
/** Tes yang gagal membuat perintah keluar dengan kode bukan 0, dan laporan ikut gagal. */
async function hardhat(isi: string, env: NodeJS.ProcessEnv = {}) {
  console.log(`npx hardhat ${isi}`);
  const { stdout } = await jalankan(`npx hardhat ${isi}`, {
    cwd: kontrak, encoding: "utf8", maxBuffer: 50_000_000, env: { ...process.env, RINCIAN_U48: "1", ...env },
  });
  return stdout.replace(/\x1b\[[0-9;]*m/g, "").replaceAll(kontrak, "").replace(/\r\n/g, "\n");
}

const waktuMulai = new Date().toISOString();
rmSync(`${kontrak}cache/gas.json`, { force: true });
// Gas dan cakupan diukur terpisah: instrumentasi cakupan menaikkan angka gas.
const [tesDanGas, cakupan] = await Promise.all([
  hardhat("test --gas-stats --gas-stats-json cache/gas.json"),
  hardhat("test --coverage", { RUANG_BUILD: "cakupan" }),
]);
writeFileSync(`${tujuan}tes-dan-gas.txt`, tesDanGas);
writeFileSync(`${tujuan}cakupan.txt`, cakupan);
copyFileSync(`${kontrak}cache/gas.json`, `${tujuan}gas.json`);
copyFileSync(`${kontrak}coverage/lcov.info`, `${tujuan}lcov.info`);
writeFileSync(`${tujuan}meta.json`, JSON.stringify({
  commit, waktuMulai, waktuSelesai: new Date().toISOString(), versiNode: process.version,
  versiHardhat: "3.25.0", versiSolc: "0.8.28", label: "data simulasi",
}, null, 2) + "\n");
console.log(`Tersimpan di ${tujuan}`);
