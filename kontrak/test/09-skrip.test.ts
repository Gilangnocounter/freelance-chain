import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "chai";
import { Interface, Wallet } from "ethers";
import { network } from "hardhat";
import { kirim } from "../scripts/kirim.js";
import { bacaDompet, jalankanProyekNormal, pasangKontrak, pastikanChain } from "../scripts/pustaka.js";
import { NILAI, Status, ethers, loadFixture, pasang } from "./bantu.js";

const provider = ethers.provider as any;

const LANGKAH_NORMAL = [
  ["buatProyek", "klien", 1, null],
  ["terimaPeranPenengah", "penengah", 1, null],
  ["setujuiSyarat", "freelancer", 1, null],
  ["serahkanHasil", "freelancer", 1, null],
  ["setujuiHasil", "freelancer", 0, "BukanKlien()"],
  ["setujuiHasil", "klien", 1, null],
  ["tarikSaldo", "freelancer", 1, null],
];

describe("skrip", () => {
  it("U51 skrip hanya berjalan di chain 31337 dan 11155111", async () => {
    expect(await pastikanChain(provider)).to.equal(31_337);
    const palsu = (chainId: bigint) => ({ getNetwork: async () => ({ chainId }) }) as any;
    expect(await pastikanChain(palsu(11_155_111n))).to.equal(11_155_111);
    let pesan = "";
    await pastikanChain(palsu(1n)).catch((e) => (pesan = e.message));
    expect(pesan).to.equal("Chain 1 tidak diizinkan. Hanya 31337 (Hardhat) dan 11155111 (Sepolia).");
  });

  it("U51 skrip Sepolia menyebut nama kunci yang belum diisi tanpa menampilkan nilai kunci lain", () => {
    const rahasia = Wallet.createRandom().privateKey;
    expect(() => bacaDompet(11_155_111, provider, { KUNCI_DEPLOYER: rahasia, KUNCI_KLIEN_UJI: "salah" }))
      .to.throw(/^Isi kontrak\/\.env: KUNCI_KLIEN_UJI, KUNCI_FREELANCER_UJI, KUNCI_PENENGAH_UJI$/);
  });
  it("U51 skrip Sepolia menolak satu kunci untuk dua peran", () => {
    const [a, b, c] = [0, 1, 2].map(() => Wallet.createRandom().privateKey);
    expect(() => bacaDompet(11_155_111, provider, {
      KUNCI_DEPLOYER: a, KUNCI_KLIEN_UJI: b, KUNCI_FREELANCER_UJI: c, KUNCI_PENENGAH_UJI: b,
    })).to.throw(/^Keempat kunci di kontrak\/\.env harus berbeda\.$/);
  });

  // Sepolia memakai aturan Glamsterdam ("amsterdam") sejak 6 Oktober 2026: gas penyimpanan jauh lebih mahal,
  // dan setiap transfer ETH menambah log sistem sebelum log kontrak.
  // Kalau HARDFORK diisi, hanya aturan itu yang dipakai supaya statistik gas tidak tercampur.
  for (const hardfork of process.env.HARDFORK ? [process.env.HARDFORK] : ["osaka", "amsterdam"]) {
    it(`U51 skrip proyek normal selesai sampai tarikSaldo dengan satu transaksi ditolak (${hardfork})`, async () => {
      const { ethers } = await network.create({ override: { hardfork } } as any);
      const provider = ethers.provider as any;
      const dompet = bacaDompet(31_337, provider);
      const terpasang = await pasangKontrak(dompet);
      const saldoAwal = await provider.getBalance(dompet.freelancer.address);
      const hasil = await jalankanProyekNormal(terpasang.alamat, dompet);

      const kontrak: any = await ethers.getContractAt("FreelanceChain", terpasang.alamat);
      expect(hasil.idProyek).to.equal("1");
      expect(hasil.selesai).to.equal(true);
      const p = await kontrak.ambilProyek(1);
      expect(p.status).to.equal(Status.Selesai);
      expect(p.hashDeskripsi).to.equal(ethers.id(hasil.deskripsi));
      expect(await kontrak.saldoTarik(dompet.freelancer.address)).to.equal(0n);
      expect(await provider.getBalance(terpasang.alamat)).to.equal(0n);

      const langkah = hasil.transaksi.map((t: any) => [t.fungsi, t.pemanggil, t.receipt.status, t.alasan]);
      expect(langkah).to.deep.equal(LANGKAH_NORMAL);
      const gasFreelancer = hasil.transaksi.filter((t: any) => t.pemanggil === "freelancer")
        .reduce((n: bigint, t: any) => n + BigInt(t.receipt.gasUsed) * BigInt(t.receipt.gasPrice), 0n);
      expect(await provider.getBalance(dompet.freelancer.address)).to.equal(saldoAwal + NILAI - gasFreelancer);
    });
  }
});

/** Provider asli dengan gangguan pada metode tertentu. `ke` dihitung dari 1 per metode. */
function terganggu(gangguan: Record<string, (ke: number, asli: () => Promise<any>, isi: any[]) => Promise<any>>) {
  const hitung: Record<string, number> = {};
  return new Proxy(provider, {
    get(sasaran, nama: string) {
      const nilai = sasaran[nama];
      if (typeof nilai !== "function") return nilai;
      return (...isi: any[]) => {
        const asli = () => nilai.apply(sasaran, isi);
        if (gangguan[nama] === undefined) return asli();
        hitung[nama] = (hitung[nama] ?? 0) + 1;
        return gangguan[nama](hitung[nama], asli, isi);
      };
    },
  });
}

describe("skrip saat RPC terganggu", () => {
  const CEPAT = { jedaMs: 5, batasMs: 300 };
  const rusak = async () => { throw new Error("502 Bad Gateway"); };
  const antarmuka = new Interface([]);
  const kirimSatuWei = (rpc: any, opsi: object = CEPAT) => {
    const dompet = bacaDompet(31_337, rpc);
    return kirim(dompet.klien, { to: dompet.penengah.address, value: 1n, gasLimit: 100_000n }, antarmuka, opsi);
  };
  const nonceKlien = () => provider.getTransactionCount(bacaDompet(31_337, provider).klien.address);

  beforeEach(async () => { await loadFixture(pasang); });

  it("U51 receipt tetap didapat walaupun pembacaannya galat beberapa kali", async () => {
    const rpc = terganggu({ getTransactionReceipt: (ke, asli) => (ke <= 3 ? rusak() : asli()) });
    expect((await kirimSatuWei(rpc)).receipt.status).to.equal(1);
  });
  it("U51 pengiriman yang tidak sampai diulang dengan transaksi yang sama", async () => {
    const awal = await nonceKlien();
    const rpc = terganggu({ send: (ke, asli) => (ke <= 2 ? rusak() : asli()) });
    expect((await kirimSatuWei(rpc)).receipt.status).to.equal(1);
    expect(await nonceKlien()).to.equal(awal + 1);
  });
  it("U51 pengiriman yang sampai tetapi balasannya putus tidak membuat transaksi kedua", async () => {
    const awal = await nonceKlien();
    const rpc = terganggu({ send: async (_ke, asli) => { await asli(); return rusak(); } });
    expect((await kirimSatuWei(rpc)).receipt.status).to.equal(1);
    expect(await nonceKlien()).to.equal(awal + 1);
  });
  it("U51 nonce yang terlambat dari RPC tidak dipakai", async () => {
    const rpc = terganggu({ getTransactionCount: async (ke, asli) => (await asli()) - (ke > 1 ? 1 : 0) });
    const dompet = bacaDompet(31_337, rpc);
    for (let n = 0; n < 2; n++) {
      const hasil = await kirim(dompet.klien, { to: dompet.penengah.address, value: 1n, gasLimit: 100_000n }, antarmuka, CEPAT);
      expect(hasil.receipt.status).to.equal(1);
    }
  });
  it("U51 pengiriman yang gagal total menyebut hash transaksinya", async () => {
    let hash = "";
    const galat = await kirimSatuWei(terganggu({ send: rusak }), { ...CEPAT, saatDitandatangani: (t: any) => (hash = t.hash) })
      .then(() => null, (e) => e);
    expect(hash).to.match(/^0x[0-9a-f]{64}$/);
    expect(galat?.message).to.include(hash).and.include("502 Bad Gateway");
  });

  it("U51 deploy yang terputus dilanjutkan tanpa memasang kontrak kedua", async () => {
    const berkas = join(mkdtempSync(join(tmpdir(), "freelancechain-")), "tertunda.json");
    const rpc = terganggu({ getTransactionReceipt: rusak });
    const galat = await pasangKontrak(bacaDompet(31_337, rpc), { ...CEPAT, berkasTertunda: berkas }).then(() => null, (e) => e);
    const tertunda = JSON.parse(readFileSync(berkas, "utf8"));
    expect(galat?.message).to.include(tertunda.hash);

    const dompet = bacaDompet(31_337, provider);
    const nonce = await provider.getTransactionCount(dompet.deployer.address);
    const hasil = await pasangKontrak(dompet, { ...CEPAT, berkasTertunda: berkas });
    expect(hasil.hash).to.equal(tertunda.hash);
    expect(hasil.alamat).to.equal(tertunda.alamatPerkiraan);
    expect(await provider.getCode(hasil.alamat)).to.not.equal("0x");
    expect(await provider.getTransactionCount(dompet.deployer.address)).to.equal(nonce);
  });

  it("U51 proyek yang terputus di tengah dilanjutkan tanpa membuat proyek kedua", async () => {
    const { alamat } = await pasangKontrak(bacaDompet(31_337, provider));
    let simpanan = "";
    const simpan = (k: unknown) => { simpanan = JSON.stringify(k); };
    // Transaksi keempat (serahkanHasil) masuk blok, tetapi receipt-nya tidak pernah terbaca.
    let terkirim = 0;
    const rpc = terganggu({
      send: (_ke, asli) => { terkirim++; return asli(); },
      getTransactionReceipt: (_ke, asli) => (terkirim >= 4 ? rusak() : asli()),
    });
    const galat = await jalankanProyekNormal(alamat, bacaDompet(31_337, rpc), { ...CEPAT, simpan }).then(() => null, (e) => e);
    const putus = JSON.parse(simpanan);
    expect(galat?.message).to.include(putus.transaksi[3].hash);
    expect([putus.idProyek, putus.selesai, putus.transaksi.length, putus.transaksi[3].receipt]).to.deep.equal(["1", false, 4, null]);
    expect(JSON.parse(putus.deskripsi).label).to.equal("data simulasi");

    const hasil = await jalankanProyekNormal(alamat, bacaDompet(31_337, provider), { ...CEPAT, simpan, lanjutkan: putus });
    expect(hasil.transaksi.map((t: any) => [t.fungsi, t.pemanggil, t.receipt.status, t.alasan])).to.deep.equal(LANGKAH_NORMAL);
    const kontrak: any = await ethers.getContractAt("FreelanceChain", alamat);
    expect(await kontrak.jumlahProyek()).to.equal(1n);
    expect((await kontrak.ambilProyek(1)).status).to.equal(Status.Selesai);
    expect(JSON.parse(simpanan).selesai).to.equal(true);
  });
  it("U51 alasan penolakan yang tidak terbaca tidak menghentikan proyek", async () => {
    const { alamat } = await pasangKontrak(bacaDompet(31_337, provider));
    const rpc = terganggu({ call: async () => { throw new Error("header not found"); } });
    const hasil = await jalankanProyekNormal(alamat, bacaDompet(31_337, rpc), CEPAT);
    expect(hasil.selesai).to.equal(true);
    expect(hasil.transaksi[4].receipt!.status).to.equal(0);
    expect(hasil.transaksi[4].alasan).to.equal("tidak terbaca: header not found");
  });
});
