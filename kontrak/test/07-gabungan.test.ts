import { expect } from "chai";
import {
  BIAYA, HARI, HASH_A, HASH_B, HASH_DESKRIPSI, HASH_NOL, MASA, MENIT, NILAI, Status,
  buatBaku, diserahkan, disengketakan, ditolak, ethers, loadFixture, padaWaktu, pasang, periksaAkhir, time,
} from "./bantu.js";

describe("dua proyek bersamaan", () => {
  it("U47 proyek dengan pihak bertukar peran tidak saling memengaruhi", async () => {
    const { kontrak, alamat, klien: a, freelancer: b, penengah: c } = await loadFixture(pasang);
    const satu = await buatBaku(kontrak, a, b, c, 1000n);
    const dua = await buatBaku(kontrak, b, a, c, 300n);
    const baca = async (id: bigint) => (await kontrak.ambilProyek(id)).toObject();

    // Jalankan satu langkah pada `id` dan pastikan proyek `lain` tidak berubah sama sekali.
    const langkah = async (lain: bigint, tx: () => Promise<unknown>) => {
      const sebelum = await baca(lain);
      await tx();
      expect(await baca(lain)).to.deep.equal(sebelum);
    };

    await langkah(dua.id, () => kontrak.connect(c).terimaPeranPenengah(satu.id));
    await ditolak(kontrak.connect(a).setujuiSyarat(dua.id), kontrak, "PenengahBelumSiap");
    await langkah(satu.id, () => kontrak.connect(c).terimaPeranPenengah(dua.id));
    await ditolak(kontrak.connect(a).setujuiSyarat(satu.id), kontrak, "BukanFreelancer");
    await langkah(dua.id, () => kontrak.connect(b).setujuiSyarat(satu.id));
    await langkah(satu.id, () => kontrak.connect(a).setujuiSyarat(dua.id));
    await langkah(dua.id, () => kontrak.connect(b).serahkanHasil(satu.id, HASH_A));
    await langkah(satu.id, () => kontrak.connect(a).serahkanHasil(dua.id, HASH_B));
    await langkah(dua.id, () => kontrak.connect(a).setujuiHasil(satu.id, HASH_A));
    expect([await kontrak.saldoTarik(a.address), await kontrak.saldoTarik(b.address)]).to.deep.equal([0n, 1000n]);
    await langkah(satu.id, () => kontrak.connect(b).ajukanSengketa(dua.id, HASH_B, { value: 15n }));
    await langkah(satu.id, () => kontrak.connect(c).putuskanSengketa(dua.id, 200n));

    // Proyek 2: freelancer a mendapat 200, klien b mendapat 100.
    expect([await kontrak.saldoTarik(a.address), await kontrak.saldoTarik(b.address)]).to.deep.equal([200n, 1100n]);
    expect((await baca(satu.id)).status).to.equal(Status.Selesai);
    expect((await baca(dua.id)).status).to.equal(Status.Diputus);
    await kontrak.connect(a).tarikSaldo();
    await kontrak.connect(b).tarikSaldo();
    expect(await kontrak.saldoTarik(c.address)).to.equal(15n);
    await kontrak.connect(c).tarikSaldo();
    expect(await ethers.provider.getBalance(alamat)).to.equal(0n);
  });
});

describe("batas perlindungan", () => {
  it("U52 penengah bisa memutus 0 untuk freelancer walaupun hasilnya baik", async () => {
    const s = await loadFixture(disengketakan);
    await s.kontrak.connect(s.penengah).putuskanSengketa(s.id, 0n);
    await periksaAkhir(s, Status.Diputus, 0n, NILAI, BIAYA);
    await ditolak(s.kontrak.connect(s.freelancer).tarikSaldo(), s.kontrak, "SaldoKosong");
  });
  it("U53 klien yang lalai tetap membayar penuh walaupun berkasnya asal-asalan", async () => {
    const s = await loadFixture(diserahkan);
    await padaWaktu(s.batasTinjau);
    await ditolak(s.kontrak.connect(s.klien).ajukanSengketa(s.id, HASH_A, { value: BIAYA }), s.kontrak, "MasaTinjauHabis", [BigInt(s.batasTinjau)]);
    await s.kontrak.connect(s.freelancer).klaimSetelahTinjau(s.id);
    await periksaAkhir(s, Status.Selesai, NILAI, 0n);
  });
});

// ---- U48 ----

const SEED = Number(process.env.SEED ?? 20_261_225);
const LANGKAH = 1_500;
const MAKS_TERBUKA = 8;

/** Pembangkit acak mulberry32: seed yang sama selalu memberi urutan yang sama. */
function pembangkit(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Catatan = {
  klien: number; freelancer: number; penengah: number; nilai: bigint; status: bigint; siap: boolean;
  tenggat: number; masaTinjau: number; masaPutusan: number; persen: number; batasTinjau: number; batasPutusan: number; hash: string;
};
type Tolak = [error: string, isi: unknown[]];

/** Model pembanding: aturan bagian 5.1 ditulis ulang terpisah dari kontrak. */
class Model {
  proyek: Catatan[] = [];
  hak: bigint[];
  /** Berapa kali biaya sampai ke tiap tujuan. */
  tujuanBiaya = { penengah: 0, klien: 0 };
  constructor(jumlahAkun: number) {
    this.hak = Array(jumlahAkun).fill(0n);
  }

  jalankan(fungsi: string, siapa: number, id: number, isi: any, kini: number): Tolak | null {
    if (fungsi === "tarikSaldo") {
      if (this.hak[siapa] === 0n) return ["SaldoKosong", []];
      this.hak[siapa] = 0n;
      return null;
    }
    const p = this.proyek[id - 1];
    if (p === undefined) return ["ProyekTidakAda", [BigInt(id)]];
    const S = Status;
    const aturan: Record<string, [peran: "klien" | "freelancer" | "penengah" | null, status: bigint[]]> = {
      terimaPeranPenengah: ["penengah", [S.Dibuat]],
      setujuiSyarat: ["freelancer", [S.Dibuat]],
      batalkanProyek: ["klien", [S.Dibuat]],
      serahkanHasil: ["freelancer", [S.Berjalan, S.Diserahkan]],
      setujuiHasil: ["klien", [S.Diserahkan, S.Disengketakan]],
      klaimSetelahTinjau: ["freelancer", [S.Diserahkan]],
      klaimSetelahTenggat: ["klien", [S.Berjalan]],
      ajukanSengketa: ["klien", [S.Diserahkan]],
      putuskanSengketa: ["penengah", [S.Disengketakan]],
      bagiRataSengketa: [null, [S.Disengketakan]],
    };
    const [peran, status] = aturan[fungsi];
    if (peran !== null && p[peran] !== siapa) {
      return [{ klien: "BukanKlien", freelancer: "BukanFreelancer", penengah: "BukanPenengah" }[peran], []];
    }
    if (!status.includes(p.status)) return ["StatusTidakSesuai", [p.status]];

    const biaya = (p.nilai * BigInt(p.persen)) / 100n;
    const tutup = (akhir: bigint, freelancer: bigint) => {
      if (p.status === S.Disengketakan) {
        const tujuan = kini < p.batasPutusan ? "penengah" : "klien";
        this.hak[p[tujuan]] += biaya;
        this.tujuanBiaya[tujuan]++;
      }
      p.status = akhir;
      this.hak[p.freelancer] += freelancer;
      this.hak[p.klien] += p.nilai - freelancer;
      return null;
    };
    switch (fungsi) {
      case "terimaPeranPenengah":
        if (p.siap) return ["PenengahSudahSiap", []];
        p.siap = true;
        return null;
      case "setujuiSyarat":
        if (kini >= p.tenggat) return ["TenggatTerlewat", [BigInt(p.tenggat)]];
        if (!p.siap) return ["PenengahBelumSiap", []];
        p.status = S.Berjalan;
        return null;
      case "batalkanProyek":
        return tutup(S.Dibatalkan, 0n);
      case "serahkanHasil":
        if (kini >= p.tenggat) return ["TenggatTerlewat", [BigInt(p.tenggat)]];
        if (isi === HASH_NOL) return ["HashKosong", []];
        p.status = S.Diserahkan;
        p.hash = isi;
        p.batasTinjau = kini + p.masaTinjau;
        return null;
      case "setujuiHasil":
        if (isi !== p.hash) return ["HashTidakCocok", [p.hash]];
        return tutup(S.Selesai, p.nilai);
      case "klaimSetelahTinjau":
        if (kini < p.batasTinjau) return ["MasaTinjauBelumHabis", [BigInt(p.batasTinjau)]];
        return tutup(S.Selesai, p.nilai);
      case "klaimSetelahTenggat":
        if (kini < p.tenggat) return ["TenggatBelumLewat", [BigInt(p.tenggat)]];
        return tutup(S.Dikembalikan, 0n);
      case "ajukanSengketa":
        if (kini >= p.batasTinjau) return ["MasaTinjauHabis", [BigInt(p.batasTinjau)]];
        if (isi.hash !== p.hash) return ["HashTidakCocok", [p.hash]];
        if (isi.setoran !== biaya) return ["BiayaTidakSesuai", [biaya]];
        p.status = S.Disengketakan;
        p.batasPutusan = kini + p.masaPutusan;
        return null;
      case "putuskanSengketa":
        if (kini >= p.batasPutusan) return ["MasaPutusanHabis", [BigInt(p.batasPutusan)]];
        if (isi > p.nilai) return ["BagianMelebihiNilai", [isi, p.nilai]];
        return tutup(S.Diputus, isi);
      case "bagiRataSengketa":
        if (kini < p.batasPutusan) return ["MasaPutusanBelumHabis", [BigInt(p.batasPutusan)]];
        return tutup(S.DibagiRata, p.nilai / 2n);
    }
    throw new Error(`fungsi tidak dikenal: ${fungsi}`);
  }
}

describe("urutan acak", () => {
  it(`U48 aturan akuntansi benar setelah setiap langkah (seed ${SEED}, ${LANGKAH} langkah)`, async function () {
    this.timeout(120_000);
    const { kontrak, alamat, klien, freelancer, penengah, orangLain, cadangan } = await loadFixture(pasang);
    const akun = [klien, freelancer, penengah, orangLain, cadangan[0]];
    const alamatAkun = akun.map((a) => a.address);
    const pembaca: any = await ethers.deployContract("PembacaSemua");
    const model = new Model(akun.length);
    const acak = pembangkit(SEED);
    const bulat = (min: number, maks: number) => min + Math.floor(acak() * (maks - min + 1));
    const pilih = <T>(isi: readonly T[]): T => isi[bulat(0, isi.length - 1)];
    const hitung: Record<string, { berhasil: number; ditolak: number }> = {};
    const tolakSengketa = new Set<string>();
    let kini = await time.latest();

    /** Aturan akuntansi 4.1 dari data kontrak, lalu cocokkan dengan model. */
    const periksa = async (langkah: string) => {
      const [status, terkunci, hak, saldo] = await pembaca.ringkas(alamat, alamatAkun);
      expect(saldo, langkah).to.equal(terkunci + [...hak].reduce((n: bigint, h: bigint) => n + h, 0n));
      expect([...hak], langkah).to.deep.equal(model.hak);
      expect([...status], langkah).to.deep.equal(model.proyek.map((p) => p.status));
    };
    /** Cocokkan semua kolom satu proyek dengan model. */
    const periksaProyek = async (id: number, langkah: string) => {
      const m = model.proyek[id - 1];
      if (m === undefined) return;
      expect((await kontrak.ambilProyek(id)).toObject(), `${langkah}, proyek ${id}`).to.deep.equal({
        klien: alamatAkun[m.klien], freelancer: alamatAkun[m.freelancer], penengah: alamatAkun[m.penengah],
        nilai: m.nilai, status: m.status, penengahSiap: m.siap, tenggat: BigInt(m.tenggat),
        masaTinjau: BigInt(m.masaTinjau), masaPutusan: BigInt(m.masaPutusan), batasTinjau: BigInt(m.batasTinjau),
        batasPutusan: BigInt(m.batasPutusan), persenBiaya: BigInt(m.persen), hashDeskripsi: HASH_DESKRIPSI, hashHasil: m.hash,
      });
    };

    const kirim = async (fungsi: string, siapa: number, id: number, isi?: any) => {
      await padaWaktu(kini);
      const argumen = fungsi === "tarikSaldo" ? []
        : fungsi === "ajukanSengketa" ? [id, isi.hash, { value: isi.setoran }]
        : isi === undefined ? [id] : [id, isi];
      const tx = (kontrak.connect(akun[siapa]) as any)[fungsi](...argumen);
      const tolak = model.jalankan(fungsi, siapa, id, isi, kini);
      hitung[fungsi] ??= { berhasil: 0, ditolak: 0 };
      if (tolak === null) {
        await tx;
        hitung[fungsi].berhasil++;
      } else {
        await ditolak(tx, kontrak, ...tolak);
        hitung[fungsi].ditolak++;
        if (fungsi === "ajukanSengketa") tolakSengketa.add(tolak[0]);
      }
    };

    const buat = async () => {
      const [k, f, p] = akun.map((_, i) => ({ i, urut: acak() })).sort((x, y) => x.urut - y.urut).map((x) => x.i);
      // Sebagian nilai dan persen sengaja di sekitar batas, supaya BiayaTidakValid ikut teruji.
      const nilai = BigInt(acak() < 0.2 ? bulat(1, 200) : bulat(1, 1_000_000));
      const persen = bulat(0, 21);
      const tenggat = kini + bulat(10 * MENIT, 3 * HARI);
      const [masaTinjau, masaPutusan] = [bulat(2 * MENIT, 2 * HARI), bulat(2 * MENIT, 2 * HARI)];
      await padaWaktu(kini);
      const tx = kontrak.connect(akun[k]).buatProyek(
        akun[f].address, akun[p].address, tenggat, masaTinjau, masaPutusan, persen, HASH_DESKRIPSI, { value: nilai },
      );
      hitung.buatProyek ??= { berhasil: 0, ditolak: 0 };
      if (persen < 1 || persen > 20 || nilai * BigInt(persen) < 100n) {
        await ditolak(tx, kontrak, "BiayaTidakValid");
        hitung.buatProyek.ditolak++;
        return;
      }
      await tx;
      hitung.buatProyek.berhasil++;
      model.proyek.push({
        klien: k, freelancer: f, penengah: p, nilai, status: Status.Dibuat, siap: false, tenggat, masaTinjau, masaPutusan, persen,
        batasTinjau: 0, batasPutusan: 0, hash: HASH_NOL,
      });
    };

    // Fungsi yang masuk akal per status, supaya proyek acak bergerak sampai akhir.
    type Batas = "tenggat" | "batasTinjau" | "batasPutusan";
    const LANJUT: Record<string, [string, "klien" | "freelancer" | "penengah" | null, Batas?][]> = {
      [String(Status.Dibuat)]: [
        ["terimaPeranPenengah", "penengah"], ["terimaPeranPenengah", "penengah"], ["setujuiSyarat", "freelancer"],
        ["setujuiSyarat", "freelancer"], ["setujuiSyarat", "freelancer"], ["batalkanProyek", "klien"],
      ],
      [String(Status.Berjalan)]: [
        ["serahkanHasil", "freelancer"], ["serahkanHasil", "freelancer"], ["klaimSetelahTenggat", "klien", "tenggat"],
      ],
      [String(Status.Diserahkan)]: [
        ["serahkanHasil", "freelancer"], ["setujuiHasil", "klien"], ["klaimSetelahTinjau", "freelancer", "batasTinjau"],
        ["ajukanSengketa", "klien"], ["ajukanSengketa", "klien"], ["ajukanSengketa", "klien"],
      ],
      [String(Status.Disengketakan)]: [
        ["setujuiHasil", "klien", "batasPutusan"], ["putuskanSengketa", "penengah"], ["putuskanSengketa", "penengah"],
        ["bagiRataSengketa", null, "batasPutusan"],
      ],
    };
    const SEMUA = [
      "terimaPeranPenengah", "setujuiSyarat", "batalkanProyek", "serahkanHasil", "setujuiHasil", "klaimSetelahTinjau",
      "klaimSetelahTenggat", "ajukanSengketa", "putuskanSengketa", "bagiRataSengketa",
    ];
    const isiAcak = (fungsi: string, p?: Catatan) => {
      if (fungsi === "serahkanHasil") return pilih([HASH_A, HASH_B, HASH_A, HASH_B, HASH_NOL]);
      if (fungsi === "setujuiHasil") return pilih([p?.hash ?? HASH_A, p?.hash ?? HASH_A, HASH_A]);
      if (fungsi === "ajukanSengketa") {
        const biaya = p === undefined ? 1n : (p.nilai * BigInt(p.persen)) / 100n;
        return {
          hash: pilih([p?.hash ?? HASH_A, p?.hash ?? HASH_A, p?.hash ?? HASH_A, HASH_A]),
          setoran: pilih([biaya, biaya, biaya, biaya, biaya - 1n, biaya + 1n]),
        };
      }
      if (fungsi === "putuskanSengketa") return BigInt(bulat(0, Number(p?.nilai ?? 1n) + 1));
      return undefined;
    };

    for (let n = 1; n <= LANGKAH; n++) {
      kini += bulat(1, 20 * MENIT);
      const terbuka = model.proyek.map((p, i) => ({ p, id: i + 1 })).filter(({ p }) => p.status <= Status.Disengketakan);
      const undian = acak();
      let nama: string;
      let id = 0;
      if (terbuka.length === 0 || (undian < 0.15 && terbuka.length < MAKS_TERBUKA)) {
        nama = "buatProyek";
        await buat();
        id = model.proyek.length;
      } else if (undian < 0.22) {
        nama = "tarikSaldo";
        await kirim(nama, bulat(0, akun.length - 1), 0);
      } else if (undian < 0.4) {
        // Sepenuhnya acak: fungsi, pemanggil, dan ID, termasuk ID yang tidak ada.
        nama = pilih(SEMUA);
        id = bulat(0, model.proyek.length + 1);
        await kirim(nama, bulat(0, akun.length - 1), id, isiAcak(nama, model.proyek[id - 1]));
      } else {
        const dipilih = pilih(terbuka);
        const { p } = dipilih;
        id = dipilih.id;
        const [fungsi, peran, batas] = pilih(LANJUT[String(p.status)]);
        nama = fungsi;
        // Untuk fungsi berbatas waktu, sering melompat ke sekitar batasnya: 1 detik sebelum, tepat, atau sesudah.
        if (batas !== undefined && acak() < 0.6) kini = Math.max(kini, p[batas] + bulat(-1, 1));
        await kirim(fungsi, peran === null ? bulat(0, akun.length - 1) : p[peran], id, isiAcak(fungsi, p));
      }
      await periksa(`langkah ${n} (${nama})`);
      await periksaProyek(id, `langkah ${n} (${nama})`);
    }
    for (let id = 1; id <= model.proyek.length; id++) await periksaProyek(id, "sesudah urutan acak");

    if (process.env.RINCIAN_U48) console.log(JSON.stringify({ seed: SEED, langkah: LANGKAH, proyek: model.proyek.length, tujuanBiaya: model.tujuanBiaya, hitung }, null, 2));
    // Urutan acak harus benar-benar menyentuh semua fungsi dan semua status akhir.
    for (const fungsi of ["buatProyek", ...SEMUA, "tarikSaldo"]) {
      expect(hitung[fungsi]?.berhasil ?? 0, `${fungsi} berhasil`).to.be.greaterThan(0);
      expect(hitung[fungsi]?.ditolak ?? 0, `${fungsi} ditolak`).to.be.greaterThan(0);
    }
    expect([...tolakSengketa]).to.include.members(["HashTidakCocok", "BiayaTidakSesuai"]);
    expect(model.tujuanBiaya.penengah, "biaya ke penengah").to.be.greaterThan(0);
    expect(model.tujuanBiaya.klien, "biaya ke klien").to.be.greaterThan(0);
    for (const akhir of [Status.Selesai, Status.Dibatalkan, Status.Dikembalikan, Status.Diputus, Status.DibagiRata]) {
      expect(model.proyek.some((p) => p.status === akhir), `status akhir ${akhir}`).to.equal(true);
    }

    // Semua proyek yang tersisa bisa ditutup hanya oleh klien, freelancer, atau aturan waktu.
    for (const [i, p] of model.proyek.entries()) {
      const id = i + 1;
      const batas = Math.max(kini, p.tenggat, p.batasTinjau, p.batasPutusan) + 1;
      if (p.status > Status.Disengketakan) continue;
      kini = batas;
      if (p.status === Status.Dibuat) await kirim("batalkanProyek", p.klien, id);
      else if (p.status === Status.Berjalan) await kirim("klaimSetelahTenggat", p.klien, id);
      else if (p.status === Status.Diserahkan) await kirim("klaimSetelahTinjau", p.freelancer, id);
      else await kirim("bagiRataSengketa", p.klien, id);
      await periksa(`penutupan proyek ${id}`);
    }
    for (let i = 0; i < akun.length; i++) {
      kini += 1;
      if (model.hak[i] > 0n) await kirim("tarikSaldo", i, 0);
    }
    await periksa("penarikan terakhir");
    expect(await ethers.provider.getBalance(alamat)).to.equal(0n);
  });
});
