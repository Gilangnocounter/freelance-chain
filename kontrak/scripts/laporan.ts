// Jalankan: node scripts/laporan.ts
// Menyimpan hasil tes, cakupan, dan gas di data/laporan/<commit>/. Kode kontrak harus sudah di-commit.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const kontrak = fileURLToPath(new URL("../", import.meta.url));
const git = (...isi: string[]) => execFileSync("git", isi, { cwd: kontrak, encoding: "utf8" }).trim();
if (git("status", "--porcelain", "--", ".") !== "") throw new Error("Commit perubahan di kontrak/ dulu, supaya laporan cocok dengan hash commit.");

const commit = git("rev-parse", "HEAD");
const tujuan = `${kontrak}../data/laporan/${commit.slice(0, 7)}/`;
mkdirSync(tujuan, { recursive: true });

const hardhat = (...isi: string[]) => {
  const perintah = `npx hardhat ${isi.join(" ")}`;
  console.log(perintah);
  const { status, stdout, stderr } = spawnSync(perintah, { cwd: kontrak, encoding: "utf8", shell: true, env: { ...process.env, RINCIAN_U48: "1" } });
  if (status !== 0) throw new Error(`${perintah} gagal\n${stdout}\n${stderr}`);
  return stdout.replace(/\x1b\[[0-9;]*m/g, "").replaceAll(kontrak, "").replace(/\r\n/g, "\n");
};

const waktuMulai = new Date().toISOString();
// Gas dan cakupan diukur terpisah: instrumentasi cakupan menaikkan angka gas.
rmSync(`${kontrak}cache/gas.json`, { force: true });
writeFileSync(`${tujuan}tes-dan-gas.txt`, hardhat("test", "--gas-stats", "--gas-stats-json", "cache/gas.json"));
copyFileSync(`${kontrak}cache/gas.json`, `${tujuan}gas.json`);
writeFileSync(`${tujuan}cakupan.txt`, hardhat("test", "--coverage"));
copyFileSync(`${kontrak}coverage/lcov.info`, `${tujuan}lcov.info`);
writeFileSync(`${tujuan}meta.json`, JSON.stringify({
  commit, waktuMulai, waktuSelesai: new Date().toISOString(), versiNode: process.version,
  versiHardhat: "3.25.0", versiSolc: "0.8.28", label: "data simulasi",
}, null, 2) + "\n");
console.log(`Tersimpan di ${tujuan}`);
