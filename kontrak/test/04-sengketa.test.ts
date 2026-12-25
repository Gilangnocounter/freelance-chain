import { expect } from "chai";
import {
  HARI, HASH_A, HASH_B, NILAI, Status,
  bawaKe, buatBaku, dibuat, diserahkan, disengketakan, ditolak, loadFixture, padaWaktu, pasang, periksaAkhir, waktuBlok,
} from "./bantu.js";

describe("ajukanSengketa", () => {
  it("U30 klien bersengketa satu detik sebelum batasTinjau", async () => {
    const { kontrak, klien, id, batasTinjau } = await loadFixture(diserahkan);
    await padaWaktu(batasTinjau - 1);
    const batasPutusan = BigInt(batasTinjau - 1 + 259_200);
    await expect(kontrak.connect(klien).ajukanSengketa(id))
      .to.emit(kontrak, "SengketaDiajukan").withArgs(1n, batasPutusan);
    const p = await kontrak.ambilProyek(id);
    expect(p.status).to.equal(Status.Disengketakan);
    expect(p.batasPutusan).to.equal(batasPutusan);
  });
  it("U31 menolak sengketa tepat pada batasTinjau", async () => {
    const { kontrak, klien, id, batasTinjau } = await loadFixture(diserahkan);
    await padaWaktu(batasTinjau);
    await ditolak(kontrak.connect(klien).ajukanSengketa(id), kontrak, "MasaTinjauHabis", [BigInt(batasTinjau)]);
  });
  for (const peran of ["freelancer", "penengah", "orangLain"] as const) {
    it(`U31 menolak ${peran} yang bersengketa`, async () => {
      const s = await loadFixture(diserahkan);
      await ditolak(s.kontrak.connect(s[peran]).ajukanSengketa(s.id), s.kontrak, "BukanKlien");
    });
  }
  it("U31 menolak sengketa kedua", async () => {
    const { kontrak, klien, id } = await loadFixture(disengketakan);
    await ditolak(kontrak.connect(klien).ajukanSengketa(id), kontrak, "StatusTidakSesuai", [Status.Disengketakan]);
  });
  it("U21 menolak penyerahan ulang saat sengketa", async () => {
    const { kontrak, freelancer, id } = await loadFixture(disengketakan);
    await ditolak(
      kontrak.connect(freelancer).serahkanHasil(id, HASH_B), kontrak, "StatusTidakSesuai", [Status.Disengketakan],
    );
  });
  it("U25 klien menyetujui hasil saat sengketa", async () => {
    const s = await loadFixture(disengketakan);
    expect((await s.kontrak.ambilProyek(s.id)).status).to.equal(Status.Disengketakan);
    await expect(s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A))
      .to.emit(s.kontrak, "HasilDisetujui").withArgs(1n, HASH_A, NILAI);
    await periksaAkhir(s, Status.Selesai, NILAI, 0n);
  });
});

describe("putuskanSengketa", () => {
  const putusan = [
    ["0", 0n, 10_000_000_000_000_000n],
    ["sebagian", 6_000_000_000_000_000n, 4_000_000_000_000_000n],
    ["seluruh nilai", 10_000_000_000_000_000n, 0n],
  ] as const;
  for (const [nama, bagianFreelancer, bagianKlien] of putusan) {
    it(`U32 penengah memutus ${nama} untuk freelancer`, async () => {
      const s = await loadFixture(disengketakan);
      await expect(s.kontrak.connect(s.penengah).putuskanSengketa(s.id, bagianFreelancer))
        .to.emit(s.kontrak, "SengketaDiputus").withArgs(1n, bagianFreelancer, bagianKlien);
      await periksaAkhir(s, Status.Diputus, bagianFreelancer, bagianKlien);
    });
  }

  it("U33 menolak bagian melebihi nilai 1 wei", async () => {
    const { kontrak, penengah, id } = await loadFixture(disengketakan);
    await ditolak(
      kontrak.connect(penengah).putuskanSengketa(id, 10_000_000_000_000_001n), kontrak,
      "BagianMelebihiNilai", [10_000_000_000_000_001n, 10_000_000_000_000_000n],
    );
  });

  for (const peran of ["klien", "freelancer", "orangLain"] as const) {
    it(`U34 menolak ${peran} yang memutus`, async () => {
      const s = await loadFixture(disengketakan);
      await ditolak(s.kontrak.connect(s[peran]).putuskanSengketa(s.id, 0n), s.kontrak, "BukanPenengah");
    });
  }
  it("U34 menolak penengah proyek lain", async () => {
    const { kontrak, klien, freelancer, cadangan, id } = await loadFixture(disengketakan);
    const penengahLain = cadangan[0];
    const lain = await buatBaku(kontrak, klien, freelancer, penengahLain);
    await kontrak.connect(penengahLain).terimaPeranPenengah(lain.id);
    await ditolak(kontrak.connect(penengahLain).putuskanSengketa(id, 0n), kontrak, "BukanPenengah");
  });

  for (const [nama, status] of Object.entries(Status)) {
    if (status === Status.TidakAda || status === Status.Disengketakan) continue;
    it(`U35 menolak putusan pada status ${nama}`, async () => {
      const s = await loadFixture(dibuat);
      await bawaKe(s, status);
      await ditolak(s.kontrak.connect(s.penengah).putuskanSengketa(s.id, 0n), s.kontrak, "StatusTidakSesuai", [status]);
    });
  }

  it("U36 menerima putusan satu detik sebelum batasPutusan", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.batasPutusan - 1);
    const tx = await s.kontrak.connect(s.penengah).putuskanSengketa(s.id, NILAI);
    expect(await waktuBlok(tx)).to.equal(BigInt(s.waktuSengketa + 3 * HARI - 1));
    await periksaAkhir(s, Status.Diputus, NILAI, 0n);
  });
  it("U36 menolak putusan tepat pada batasPutusan", async () => {
    const { kontrak, penengah, id, batasPutusan } = await loadFixture(disengketakan);
    await padaWaktu(batasPutusan);
    await ditolak(
      kontrak.connect(penengah).putuskanSengketa(id, NILAI), kontrak, "MasaPutusanHabis", [BigInt(batasPutusan)],
    );
  });
});

describe("bagiRataSengketa", () => {
  it("U37 orang lain membagi rata 101 wei tepat pada batasPutusan", async () => {
    const awal = await loadFixture(pasang);
    const { kontrak, klien, freelancer, penengah, orangLain } = awal;
    const s = { ...awal, ...(await buatBaku(kontrak, klien, freelancer, penengah, 101n)) };
    await bawaKe(s, Status.Disengketakan);
    const { batasPutusan } = await kontrak.ambilProyek(s.id);
    await padaWaktu(batasPutusan);
    const tx = kontrak.connect(orangLain).bagiRataSengketa(s.id);
    await expect(tx).to.emit(kontrak, "SengketaDibagiRata").withArgs(1n, 50n, 51n, orangLain.address);
    expect(await waktuBlok(await tx)).to.equal(batasPutusan);
    await periksaAkhir(s, Status.DibagiRata, 50n, 51n);
    expect(await kontrak.saldoTarik(orangLain.address)).to.equal(0n);
  });
  it("U38 menolak pembagian rata satu detik sebelum batasPutusan", async () => {
    const { kontrak, orangLain, id, batasPutusan } = await loadFixture(disengketakan);
    await padaWaktu(batasPutusan - 1);
    await ditolak(
      kontrak.connect(orangLain).bagiRataSengketa(id), kontrak, "MasaPutusanBelumHabis", [BigInt(batasPutusan)],
    );
  });
});
