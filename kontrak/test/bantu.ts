import { expect } from "chai";
import { network } from "hardhat";
import type { FreelanceChain } from "../types/ethers-contracts/index.js";

// Satu jaringan simulasi untuk semua berkas tes; loadFixture mengembalikan keadaannya.
export const { ethers, networkHelpers, provider } = await network.create();
export const { loadFixture, time } = networkHelpers;

export const MENIT = 60;
export const HARI = 86_400;
export const NILAI = 10_000_000_000_000_000n; // 0,01 ETH
export const MASA = 3 * HARI;
export const PERSEN = 5;
export const BIAYA = 500_000_000_000_000n; // 5% dari NILAI
export const HASH_DESKRIPSI = "0x" + "d1".repeat(32);
export const HASH_A = "0x" + "a1".repeat(32);
export const HASH_B = "0x" + "b2".repeat(32);
export const HASH_NOL = "0x" + "00".repeat(32);
export const ALAMAT_NOL = "0x" + "00".repeat(20);

export const Status = {
  TidakAda: 0n,
  Dibuat: 1n,
  Berjalan: 2n,
  Diserahkan: 3n,
  Disengketakan: 4n,
  Selesai: 5n,
  Dibatalkan: 6n,
  Dikembalikan: 7n,
  Diputus: 8n,
  DibagiRata: 9n,
} as const;

/** Transaksi berikutnya masuk blok dengan waktu tepat `detik`. */
export async function padaWaktu(detik: number | bigint) {
  await time.setNextBlockTimestamp(detik);
}

/** Waktu blok tempat transaksi masuk. */
export async function waktuBlok(tx: { blockNumber: number | null; wait(): Promise<any> }) {
  const receipt = await tx.wait();
  return BigInt((await ethers.provider.getBlock(receipt.blockNumber))!.timestamp);
}

export async function pasang() {
  const [klien, freelancer, penengah, orangLain, deployer, ...cadangan] = await ethers.getSigners();
  const kontrak = (await ethers.deployContract("FreelanceChain", deployer)) as unknown as FreelanceChain;
  return { kontrak, alamat: await kontrak.getAddress(), klien, freelancer, penengah, orangLain, deployer, cadangan };
}

/** Transaksi harus ditolak dengan error ini beserta isinya. */
export async function ditolak(tx: Promise<unknown>, kontrak: any, error: string, isi: unknown[] = []) {
  await expect(tx).to.be.revertedWithCustomError(kontrak, error).withArgs(...isi);
}

/** Buat proyek dengan syarat baku. Tenggat = waktu blok pembuatan + 7 hari. */
export async function buatBaku(
  kontrak: FreelanceChain, klien: any, freelancer: any, penengah: any, nilai: bigint = NILAI, persen: number = PERSEN,
) {
  const t0 = (await time.latest()) + 100;
  const tenggat = t0 + 7 * HARI;
  await padaWaktu(t0);
  await kontrak.connect(klien).buatProyek(freelancer, penengah, tenggat, MASA, MASA, persen, HASH_DESKRIPSI, { value: nilai });
  return { id: await kontrak.jumlahProyek(), tenggat };
}

// Keadaan awal bertingkat untuk loadFixture. Proyek selalu ber-ID 1.

export async function dibuat() {
  const s = await pasang();
  return { ...s, ...(await buatBaku(s.kontrak, s.klien, s.freelancer, s.penengah)) };
}

export async function penengahSiap() {
  const s = await dibuat();
  await s.kontrak.connect(s.penengah).terimaPeranPenengah(s.id);
  return s;
}

export async function berjalan() {
  const s = await penengahSiap();
  await s.kontrak.connect(s.freelancer).setujuiSyarat(s.id);
  return s;
}

/** HASH_A diserahkan satu hari setelah proyek dibuat. */
export async function diserahkan() {
  const s = await berjalan();
  const waktuSerah = s.tenggat - 6 * HARI;
  await padaWaktu(waktuSerah);
  await s.kontrak.connect(s.freelancer).serahkanHasil(s.id, HASH_A);
  return { ...s, waktuSerah, batasTinjau: waktuSerah + MASA };
}

/** Periksa status akhir beserta hak ketiga pihak. ETH belum boleh keluar dari kontrak. */
export async function periksaAkhir(
  s: { kontrak: FreelanceChain; alamat: string; id: bigint; klien: any; freelancer: any; penengah: any },
  status: bigint, hakFreelancer: bigint, hakKlien: bigint, hakPenengah: bigint = 0n,
) {
  expect((await s.kontrak.ambilProyek(s.id)).status).to.equal(status);
  expect(await s.kontrak.saldoTarik(s.freelancer.address)).to.equal(hakFreelancer);
  expect(await s.kontrak.saldoTarik(s.klien.address)).to.equal(hakKlien);
  expect(await s.kontrak.saldoTarik(s.penengah.address)).to.equal(hakPenengah);
  expect(await ethers.provider.getBalance(s.alamat)).to.equal(hakFreelancer + hakKlien + hakPenengah);
}

/** Sengketa diajukan satu hari setelah hasil diserahkan. */
export async function disengketakan() {
  const s = await diserahkan();
  const waktuSengketa = s.waktuSerah + HARI;
  await padaWaktu(waktuSengketa);
  await s.kontrak.connect(s.klien).ajukanSengketa(s.id, HASH_A, { value: BIAYA });
  return { ...s, waktuSengketa, batasPutusan: waktuSengketa + MASA };
}

type Pihak = { kontrak: FreelanceChain; klien: any; freelancer: any; penengah: any; id: bigint; tenggat: number };

/** Bawa proyek berstatus Dibuat ke status mana pun lewat jalur yang sah. */
export async function bawaKe({ kontrak, klien, freelancer, penengah, id, tenggat }: Pihak, tujuan: bigint) {
  const k = kontrak.connect(klien);
  const f = kontrak.connect(freelancer);
  const p = kontrak.connect(penengah);
  if (tujuan === Status.Dibuat) return;
  if (tujuan === Status.Dibatalkan) return void (await k.batalkanProyek(id));
  await p.terimaPeranPenengah(id);
  await f.setujuiSyarat(id);
  if (tujuan === Status.Berjalan) return;
  if (tujuan === Status.Dikembalikan) {
    await padaWaktu(tenggat);
    return void (await k.klaimSetelahTenggat(id));
  }
  await f.serahkanHasil(id, HASH_A);
  if (tujuan === Status.Diserahkan) return;
  if (tujuan === Status.Selesai) return void (await k.setujuiHasil(id, HASH_A));
  const { nilai, persenBiaya } = await kontrak.ambilProyek(id);
  await k.ajukanSengketa(id, HASH_A, { value: (nilai * persenBiaya) / 100n });
  if (tujuan === Status.Disengketakan) return;
  if (tujuan === Status.Diputus) return void (await p.putuskanSengketa(id, 6_000_000_000_000_000n));
  await padaWaktu((await kontrak.ambilProyek(id)).batasPutusan);
  await k.bagiRataSengketa(id);
}
