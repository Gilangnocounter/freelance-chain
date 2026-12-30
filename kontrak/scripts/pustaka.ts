import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Provider, TransactionReceipt } from "ethers";
import { ContractFactory, HDNodeWallet, Interface, Wallet, getCreateAddress, hexlify, id, keccak256, parseEther, randomBytes, toUtf8Bytes } from "ethers";
import { artifacts } from "hardhat";
import { type HasilKirim, type Opsi, kirim, siarkan, ulangi } from "./kirim.js";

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
  fungsi: string; pemanggil: NamaPeran; hash: string; alasan: string | null;
  /** Hanya ada selama receipt belum didapat, untuk melanjutkan. */
  mentah?: string;
  receipt: ReturnType<typeof ringkasReceipt> | null;
};
export type Keadaan = {
  selesai: boolean; gagal?: string; idProyek: string | null; deskripsi: string; berkasHasil: string; hashHasil: string;
  syarat: unknown[]; transaksi: Transaksi[];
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

/**
 * Pasang kontrak. Dengan `berkasTertunda`, transaksi yang sudah ditandatangani disimpan sebelum dikirim,
 * dan pemanggilan berikutnya melanjutkan transaksi itu, bukan memasang kontrak kedua.
 */
export async function pasangKontrak(dompet: Dompet, { berkasTertunda, ...opsi }: Opsi & { berkasTertunda?: string } = {}) {
  const { abi, bytecode } = await artifacts.readArtifact("FreelanceChain");
  const antarmuka = new Interface(abi as any);
  const tertunda = berkasTertunda === undefined ? null : bacaJson(berkasTertunda);

  let hasil: HasilKirim;
  if (tertunda !== null) {
    hasil = await siarkan(dompet.deployer.provider!, tertunda.mentah, antarmuka, opsi);
  } else {
    const { data } = await new ContractFactory(abi as any, bytecode).getDeployTransaction();
    hasil = await kirim(dompet.deployer, { data }, antarmuka, {
      ...opsi,
      saatDitandatangani: ({ hash, mentah, dari, nonce }) => {
        const alamatPerkiraan = getCreateAddress({ from: dari, nonce });
        if (berkasTertunda !== undefined) simpanJson(berkasTertunda, { hash, alamatPerkiraan, mentah, ...bacaCommit() });
      },
    });
  }
  const { hash, receipt, alasan } = hasil;
  if (receipt.status !== 1) throw new Error(`Deploy ${hash} gagal: ${alasan}`);
  return {
    alamat: receipt.contractAddress!, blokDeploy: receipt.blockNumber, hash, receipt: ringkasReceipt(receipt),
    commit: (tertunda ?? bacaCommit()) as { commit: string; bersih: boolean },
  };
}

type Langkah = { fungsi: string; pemanggil: NamaPeran; isi: (k: Keadaan) => unknown[]; nilai?: bigint; tolak?: string };

/** `idProyek` baru diketahui setelah langkah pertama, jadi argumen dihitung saat langkahnya berjalan. */
const LANGKAH: Langkah[] = [
  { fungsi: "buatProyek", pemanggil: "klien", isi: (k) => k.syarat, nilai: parseEther("0.01") },
  { fungsi: "terimaPeranPenengah", pemanggil: "penengah", isi: (k) => [k.idProyek] },
  { fungsi: "setujuiSyarat", pemanggil: "freelancer", isi: (k) => [k.idProyek] },
  { fungsi: "serahkanHasil", pemanggil: "freelancer", isi: (k) => [k.idProyek, k.hashHasil] },
  { fungsi: "setujuiHasil", pemanggil: "freelancer", isi: (k) => [k.idProyek, k.hashHasil], tolak: "BukanKlien()" },
  { fungsi: "setujuiHasil", pemanggil: "klien", isi: (k) => [k.idProyek, k.hashHasil] },
  { fungsi: "tarikSaldo", pemanggil: "freelancer", isi: () => [] },
];

/** Diukur dengan aturan Glamsterdam: yang termahal, buatProyek, memakai sekitar 690.000. */
const BATAS_GAS = 1_000_000n;

/**
 * Satu proyek jalur normal dengan nilai uji demo Sepolia: 0,01 ETH, tenggat 10 menit, masa 3 menit, biaya penengah 5%.
 * Sebelum klien menyetujui, freelancer mencoba menyetujui hasilnya sendiri dan ditolak.
 * `simpan` dipanggil setiap kali keadaan berubah, termasuk sebelum transaksi dikirim. Keadaan yang belum
 * selesai bisa diberikan lagi lewat `lanjutkan`.
 */
export async function jalankanProyekNormal(
  alamat: string, dompet: Dompet,
  { simpan = () => {}, lanjutkan, ...opsi }: Opsi & { simpan?: (k: Keadaan) => void; lanjutkan?: Keadaan } = {},
): Promise<Keadaan> {
  const antarmuka = new Interface((await artifacts.readArtifact("FreelanceChain")).abi as any);
  const provider = dompet.klien.provider!;
  const k = lanjutkan ?? (await keadaanBaru(provider, dompet, opsi));
  simpan(k);

  for (const [i, { fungsi, pemanggil, isi, nilai = 0n, tolak }] of LANGKAH.entries()) {
    if (k.transaksi[i]?.receipt) continue;
    const tertunda = k.transaksi[i]?.mentah;
    const { receipt, alasan } = tertunda
      ? await siarkan(provider, tertunda, antarmuka, opsi)
      : await kirim(
        dompet[pemanggil],
        { to: alamat, data: antarmuka.encodeFunctionData(fungsi, isi(k)), value: nilai, gasLimit: BATAS_GAS },
        antarmuka,
        {
          ...opsi,
          saatDitandatangani: ({ hash, mentah }) => {
            k.transaksi[i] = { fungsi, pemanggil, hash, alasan: null, mentah, receipt: null };
            simpan(k);
          },
        },
      );
    const { mentah: _, ...tercatat } = k.transaksi[i];
    k.transaksi[i] = { ...tercatat, alasan, receipt: ringkasReceipt(receipt) };

    // Yang menentukan adalah status di receipt. Alasan yang tidak terbaca hanya dicatat.
    const sesuai = tolak === undefined
      ? receipt.status === 1
      : receipt.status === 0 && (alasan === tolak || alasan!.startsWith("tidak terbaca"));
    if (!sesuai) {
      k.gagal = `${fungsi} oleh ${pemanggil}: diharapkan ${tolak ?? "berhasil"}, hasilnya ${alasan ?? "berhasil"}`;
      simpan(k);
      throw new Error(k.gagal);
    }
    if (fungsi === "buatProyek") k.idProyek = cariId(receipt, alamat, antarmuka);
    k.selesai = i === LANGKAH.length - 1;
    simpan(k);
  }
  return k;
}

async function keadaanBaru(provider: Provider, dompet: Dompet, opsi: Opsi): Promise<Keadaan> {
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
  const kini = await ulangi(async () => (await provider.getBlock("latest"))!.timestamp, opsi);
  return {
    selesai: false, idProyek: null, deskripsi, berkasHasil, hashHasil: keccak256(toUtf8Bytes(berkasHasil)),
    syarat: [dompet.freelancer.address, dompet.penengah.address, kini + 600, 180, 180, 5, id(deskripsi)], transaksi: [],
  };
}

/** Sejak Glamsterdam, log pertama transaksi yang membawa ETH berasal dari sistem, bukan dari kontrak. */
function cariId(receipt: TransactionReceipt, alamat: string, antarmuka: Interface): string {
  const log = receipt.logs.find((l) =>
    l.address.toLowerCase() === alamat.toLowerCase() && l.topics[0] === antarmuka.getEvent("ProyekDibuat")!.topicHash);
  if (log === undefined) throw new Error(`Event ProyekDibuat tidak ada di ${receipt.hash}`);
  return antarmuka.parseLog(log)!.args.id.toString();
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
