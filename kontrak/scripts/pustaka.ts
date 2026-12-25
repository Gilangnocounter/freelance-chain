import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Provider, TransactionReceipt, TransactionRequest } from "ethers";
import { ContractFactory, HDNodeWallet, Interface, Wallet, hexlify, id, keccak256, parseEther, randomBytes, toUtf8Bytes } from "ethers";
import { artifacts } from "hardhat";
import { kirim } from "./kirim.js";

export const HARDHAT = 31_337;
export const SEPOLIA = 11_155_111;

const KUNCI = {
  deployer: "KUNCI_DEPLOYER",
  klien: "KUNCI_KLIEN_UJI",
  freelancer: "KUNCI_FREELANCER_UJI",
  penengah: "KUNCI_PENENGAH_UJI",
} as const;

export type NamaPeran = keyof typeof KUNCI;
export type Dompet = Record<NamaPeran, Wallet | HDNodeWallet>;
export type Transaksi = {
  fungsi: string; pemanggil: NamaPeran; hash: string; alasan: string | null; receipt: Record<string, unknown>;
};

const akar = fileURLToPath(new URL("../../", import.meta.url));

export async function pastikanChain(provider: Provider): Promise<number> {
  const chainId = Number((await provider.getNetwork()).chainId);
  if (chainId !== HARDHAT && chainId !== SEPOLIA) {
    throw new Error(`Chain ${chainId} tidak diizinkan. Hanya ${HARDHAT} (Hardhat) dan ${SEPOLIA} (Sepolia).`);
  }
  return chainId;
}

/** Lokal memakai akun uji Hardhat yang umum. Sepolia memakai kunci dari kontrak/.env. */
export function bacaDompet(chainId: number, provider: Provider, env: NodeJS.ProcessEnv = process.env): Dompet {
  const peran = Object.keys(KUNCI) as NamaPeran[];
  if (chainId === HARDHAT) {
    const frasa = "test test test test test test test test test test test junk";
    return Object.fromEntries(peran.map((p, i) =>
      [p, HDNodeWallet.fromPhrase(frasa, undefined, `m/44'/60'/0'/0/${i}`).connect(provider)])) as Dompet;
  }
  // Pesan error hanya menyebut nama variabel, tidak pernah nilainya.
  const belum = peran.filter((p) => !/^(0x)?[0-9a-fA-F]{64}$/.test(env[KUNCI[p]] ?? ""));
  if (belum.length > 0) throw new Error(`Isi kontrak/.env: ${belum.map((p) => KUNCI[p]).join(", ")}`);
  const dompet = Object.fromEntries(peran.map((p) => [p, new Wallet(env[KUNCI[p]]!, provider)])) as Dompet;
  if (new Set(peran.map((p) => dompet[p].address)).size !== peran.length) {
    throw new Error("Keempat kunci di kontrak/.env harus berbeda.");
  }
  return dompet;
}

export async function pasangKontrak(dompet: Dompet) {
  const { abi, bytecode } = await artifacts.readArtifact("FreelanceChain");
  const { data } = await new ContractFactory(abi as any, bytecode).getDeployTransaction();
  const { hash, receipt, alasan } = await kirim(dompet.deployer, { data }, new Interface(abi as any));
  if (receipt.status !== 1) throw new Error(`Deploy gagal: ${alasan}`);
  return { alamat: receipt.contractAddress!, blokDeploy: receipt.blockNumber, hash, receipt: ringkasReceipt(receipt) };
}

/**
 * Satu proyek jalur normal dengan nilai uji demo Sepolia: 0,01 ETH, tenggat 10 menit, masa 3 menit.
 * Sebelum klien menyetujui, freelancer mencoba menyetujui hasilnya sendiri dan ditolak.
 */
export async function jalankanProyekNormal(
  alamat: string, dompet: Dompet, catat: (transaksi: Transaksi[]) => void = () => {},
) {
  const antarmuka = new Interface((await artifacts.readArtifact("FreelanceChain")).abi as any);
  const transaksi: Transaksi[] = [];

  const jalankan = async (pemanggil: NamaPeran, fungsi: string, isi: unknown[], tolak: string | null = null, value = 0n) => {
    const permintaan: TransactionRequest = {
      to: alamat, data: antarmuka.encodeFunctionData(fungsi, isi), value, gasLimit: 300_000n,
    };
    const { hash, receipt, alasan } = await kirim(dompet[pemanggil], permintaan, antarmuka);
    transaksi.push({ fungsi, pemanggil, hash, alasan, receipt: ringkasReceipt(receipt) });
    catat(transaksi);
    if (alasan !== tolak) throw new Error(`${fungsi} oleh ${pemanggil}: diharapkan ${tolak ?? "berhasil"}, hasilnya ${alasan ?? "berhasil"}`);
    return receipt;
  };

  // Kolom sudah urut abjad, jadi JSON.stringify menghasilkan JSON kanonik (bagian 4.3).
  const deskripsi = JSON.stringify({
    garam: hexlify(randomBytes(32)),
    judul: "Logo warung kopi",
    kriteriaHasil: "Satu berkas SVG",
    label: "data simulasi",
    lingkup: "Satu logo, satu kali revisi",
    versi: 1,
  });
  const berkasHasil = "contoh berkas hasil, data simulasi";
  const hashDeskripsi = id(deskripsi);
  const hashHasil = keccak256(toUtf8Bytes(berkasHasil));

  const kini = (await dompet.klien.provider!.getBlock("latest"))!.timestamp;
  const dibuat = await jalankan("klien", "buatProyek",
    [dompet.freelancer.address, dompet.penengah.address, kini + 600, 180, 180, hashDeskripsi], null, parseEther("0.01"));
  const idProyek: bigint = antarmuka.parseLog(dibuat.logs[0])!.args.id;
  await jalankan("penengah", "terimaPeranPenengah", [idProyek]);
  await jalankan("freelancer", "setujuiSyarat", [idProyek]);
  await jalankan("freelancer", "serahkanHasil", [idProyek, hashHasil]);
  await jalankan("freelancer", "setujuiHasil", [idProyek, hashHasil], "BukanKlien()");
  await jalankan("klien", "setujuiHasil", [idProyek, hashHasil]);
  await jalankan("freelancer", "tarikSaldo", []);
  return { idProyek, deskripsi, hashDeskripsi, berkasHasil, hashHasil, transaksi };
}

function ringkasReceipt(r: TransactionReceipt) {
  return {
    transactionHash: r.hash, status: r.status, blockNumber: r.blockNumber, blockHash: r.blockHash, from: r.from, to: r.to,
    contractAddress: r.contractAddress, gasUsed: r.gasUsed.toString(), gasPrice: r.gasPrice.toString(),
    logs: r.logs.map(({ index, address, topics, data }) => ({ index, address, topics: [...topics], data })),
  };
}

export const berkasDeployment = (chainId: number) => `${akar}deployments/${chainId}.json`;

export function bacaJson(berkas: string): any | null {
  return existsSync(berkas) ? JSON.parse(readFileSync(berkas, "utf8")) : null;
}

export function simpanJson(berkas: string, isi: unknown) {
  mkdirSync(dirname(berkas), { recursive: true });
  writeFileSync(berkas, JSON.stringify(isi, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n");
}

/** Hash commit, dan apakah kode kontrak sama dengan commit itu. */
export function bacaCommit() {
  const git = (...isi: string[]) => execFileSync("git", isi, { cwd: akar, encoding: "utf8" }).trim();
  return { commit: git("rev-parse", "HEAD"), bersih: git("status", "--porcelain", "--", "kontrak") === "" };
}

export const akarRepo = akar;
