import { existsSync, readdirSync } from "node:fs";
import { network } from "hardhat";
import { ulangi } from "./kirim.js";
import {
  HARDHAT, SEPOLIA, akarRepo, bacaCommit, bacaDompet, bacaJson, berkasDeployment, jalankanProyekNormal, pasangKontrak, pastikanChain, simpanJson,
} from "./pustaka.js";

const { ethers } = await network.create();
const provider = ethers.provider as any;
const chainId = await pastikanChain(provider);
const dompet = bacaDompet(chainId, provider);

let alamat: string | undefined = bacaJson(berkasDeployment(chainId))?.alamat;
if (chainId === HARDHAT) {
  if (alamat === undefined || (await provider.getCode(alamat)) === "0x") alamat = (await pasangKontrak(dompet)).alamat;
} else {
  if (alamat === undefined) throw new Error("Kontrak belum dipasang di jaringan ini. Jalankan scripts/deploy.ts dulu.");
  // Simpul RPC bisa belum mengenal kontrak yang baru dipasang.
  await ulangi(async () => {
    if ((await provider.getCode(alamat)) === "0x") throw new Error(`Belum ada kode di ${alamat}. Tunggu sebentar lalu jalankan lagi.`);
  }, { jedaMs: 3_000 }, 10);
}

const folder = `${akarRepo}data/receipt/`;
const cariTerputus = () => {
  if (chainId !== SEPOLIA || !existsSync(folder)) return undefined;
  return readdirSync(folder).filter((f) => f.startsWith(`${chainId}-`)).map((f) => ({ berkas: folder + f, isi: bacaJson(folder + f) }))
    .find(({ isi }) => !isi.selesai && isi.gagal === undefined && isi.alamatKontrak === alamat);
};

const terputus = cariTerputus();
const waktuMulai = terputus?.isi.waktuMulai ?? new Date().toISOString();
const berkas = terputus?.berkas ?? `${folder}${chainId}-${waktuMulai.replace(/[:.]/g, "-")}.json`;
const meta = { chainId, alamatKontrak: alamat, commit: terputus?.isi.commit ?? bacaCommit().commit, waktuMulai, label: "data simulasi" };

console.log(`Kontrak ${alamat} di chain ${chainId}`);
if (terputus !== undefined) console.log(`Melanjutkan proyek yang terputus dari ${berkas}`);
let tercetak = 0;
const hasil = await jalankanProyekNormal(alamat!, dompet, {
  lanjutkan: terputus?.isi,
  simpan: (k) => {
    simpanJson(berkas, { ...k, ...meta, waktuSelesai: k.selesai ? new Date().toISOString() : null });
    for (; k.transaksi[tercetak]?.receipt; tercetak++) {
      const t = k.transaksi[tercetak];
      const akibat = t.receipt!.status === 1 ? "berhasil" : `ditolak ${t.alasan}`;
      console.log(`${t.fungsi.padEnd(20)} ${t.pemanggil.padEnd(10)} ${akibat}  gas ${t.receipt!.gasUsed}  ${t.hash}`);
    }
  },
}).catch((galat) => {
  console.error(`Keadaan terakhir ada di ${berkas}. Kalau berhenti karena RPC, jalankan perintah yang sama untuk melanjutkan.`);
  console.error("Kalau tenggat 10 menit sudah lewat, klien mengambil dananya lewat batalkanProyek atau klaimSetelahTenggat, lalu tarikSaldo.");
  throw galat;
});
console.log(`Proyek ${hasil.idProyek} selesai. Receipt tersimpan di ${berkas}`);
