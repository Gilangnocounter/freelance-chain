import { network } from "hardhat";
import {
  HARDHAT, akarRepo, bacaCommit, bacaDompet, bacaJson, berkasDeployment, jalankanProyekNormal, pasangKontrak, pastikanChain, simpanJson,
  type Transaksi,
} from "./pustaka.js";

const { ethers } = await network.create();
const provider = ethers.provider as any;
const chainId = await pastikanChain(provider);
const dompet = bacaDompet(chainId, provider);

let alamat: string | undefined = bacaJson(berkasDeployment(chainId))?.alamat;
if (alamat === undefined || (await provider.getCode(alamat)) === "0x") {
  if (chainId !== HARDHAT) throw new Error("Kontrak belum dipasang di jaringan ini. Jalankan scripts/deploy.ts dulu.");
  alamat = (await pasangKontrak(dompet)).alamat;
}

const waktuMulai = new Date().toISOString();
const berkas = `${akarRepo}data/receipt/${chainId}-${waktuMulai.replace(/[:.]/g, "-")}.json`;
const meta = { chainId, alamatKontrak: alamat, commit: bacaCommit().commit, waktuMulai, label: "data simulasi" };
// Disimpan setelah setiap transaksi, jadi percobaan yang galat pun tetap tercatat.
const catat = (transaksi: Transaksi[]) => simpanJson(berkas, { ...meta, selesai: false, transaksi });

console.log(`Kontrak ${alamat} di chain ${chainId}`);
const hasil = await jalankanProyekNormal(alamat!, dompet, (transaksi) => {
  catat(transaksi);
  const t = transaksi.at(-1)!;
  console.log(`${t.fungsi.padEnd(20)} ${t.pemanggil.padEnd(10)} ${t.alasan === null ? "berhasil" : `ditolak ${t.alasan}`}  gas ${t.receipt.gasUsed}  ${t.hash}`);
});
simpanJson(berkas, { ...meta, selesai: true, waktuSelesai: new Date().toISOString(), ...hasil });
console.log(`Proyek ${hasil.idProyek} selesai. Receipt tersimpan di ${berkas}`);
