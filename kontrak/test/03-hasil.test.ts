import { expect } from "chai";
import {
  HARI, HASH_A, HASH_B, HASH_NOL, MASA, NILAI, Status,
  berjalan, diserahkan, ditolak, loadFixture, padaWaktu, periksaAkhir, waktuBlok,
} from "./bantu.js";

describe("serahkanHasil", () => {
  it("U18 freelancer menyerahkan hasil", async () => {
    const { kontrak, freelancer, id, tenggat } = await loadFixture(berjalan);
    const waktu = tenggat - 5 * HARI;
    await padaWaktu(waktu);
    await expect(kontrak.connect(freelancer).serahkanHasil(id, HASH_A))
      .to.emit(kontrak, "HasilDiserahkan").withArgs(1n, HASH_A, BigInt(waktu + 259_200));
    const p = await kontrak.ambilProyek(id);
    expect(p.status).to.equal(Status.Diserahkan);
    expect(p.hashHasil).to.equal(HASH_A);
    expect(p.batasTinjau).to.equal(BigInt(waktu + 259_200));
  });

  for (const peran of ["klien", "penengah", "orangLain"] as const) {
    it(`U19 menolak ${peran} yang menyerahkan hasil`, async () => {
      const s = await loadFixture(berjalan);
      await ditolak(s.kontrak.connect(s[peran]).serahkanHasil(s.id, HASH_A), s.kontrak, "BukanFreelancer");
    });
  }
  it("U19 menolak hash hasil kosong", async () => {
    const { kontrak, freelancer, id } = await loadFixture(berjalan);
    await ditolak(kontrak.connect(freelancer).serahkanHasil(id, HASH_NOL), kontrak, "HashKosong");
  });

  it("U20 menerima penyerahan satu detik sebelum tenggat, masa tinjau tetap penuh", async () => {
    const { kontrak, freelancer, id, tenggat } = await loadFixture(berjalan);
    await padaWaktu(tenggat - 1);
    const tx = await kontrak.connect(freelancer).serahkanHasil(id, HASH_A);
    expect(await waktuBlok(tx)).to.equal(BigInt(tenggat - 1));
    const p = await kontrak.ambilProyek(id);
    expect(p.status).to.equal(Status.Diserahkan);
    expect(p.batasTinjau).to.equal(BigInt(tenggat - 1 + 259_200));
  });
  it("U20 menolak penyerahan tepat pada tenggat", async () => {
    const { kontrak, freelancer, id, tenggat } = await loadFixture(berjalan);
    await padaWaktu(tenggat);
    await ditolak(kontrak.connect(freelancer).serahkanHasil(id, HASH_A), kontrak, "TenggatTerlewat", [BigInt(tenggat)]);
  });

  it("U21 menyerahkan ulang sebelum tenggat mengganti hash dan mengulang masa tinjau", async () => {
    const { kontrak, freelancer, id, waktuSerah } = await loadFixture(diserahkan);
    const waktu = waktuSerah + HARI;
    await padaWaktu(waktu);
    await kontrak.connect(freelancer).serahkanHasil(id, HASH_B);
    const p = await kontrak.ambilProyek(id);
    expect(p.status).to.equal(Status.Diserahkan);
    expect(p.hashHasil).to.equal(HASH_B);
    expect(p.batasTinjau).to.equal(BigInt(waktu + 259_200));
    const riwayat = await kontrak.queryFilter(kontrak.filters.HasilDiserahkan(id));
    expect(riwayat.map((e) => [e.args.hashHasil, e.args.batasTinjau])).to.deep.equal([
      [HASH_A, BigInt(waktuSerah + 259_200)],
      [HASH_B, BigInt(waktu + 259_200)],
    ]);
  });
  it("U21 menolak penyerahan ulang setelah tenggat", async () => {
    const { kontrak, freelancer, id, tenggat } = await loadFixture(diserahkan);
    await padaWaktu(tenggat);
    await ditolak(kontrak.connect(freelancer).serahkanHasil(id, HASH_B), kontrak, "TenggatTerlewat", [BigInt(tenggat)]);
  });
});

describe("setujuiHasil", () => {
  it("U22 klien menyetujui hasil, ETH belum keluar dari kontrak", async () => {
    const s = await loadFixture(diserahkan);
    await expect(s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A))
      .to.emit(s.kontrak, "HasilDisetujui").withArgs(1n, HASH_A, NILAI, 0n);
    await periksaAkhir(s, Status.Selesai, NILAI, 0n);
    expect((await s.kontrak.ambilProyek(s.id)).nilai).to.equal(NILAI);
  });

  for (const peran of ["freelancer", "penengah", "orangLain"] as const) {
    it(`U23 menolak ${peran} yang menyetujui hasil`, async () => {
      const s = await loadFixture(diserahkan);
      await ditolak(s.kontrak.connect(s[peran]).setujuiHasil(s.id, HASH_A), s.kontrak, "BukanKlien");
    });
  }

  it("U24 menolak hash lama setelah freelancer menyerahkan ulang", async () => {
    const { kontrak, klien, freelancer, id } = await loadFixture(diserahkan);
    await kontrak.connect(freelancer).serahkanHasil(id, HASH_B);
    await ditolak(kontrak.connect(klien).setujuiHasil(id, HASH_A), kontrak, "HashTidakCocok", [HASH_B]);
  });

  it("U25 klien menyetujui setelah masa tinjau habis", async () => {
    const s = await loadFixture(diserahkan);
    await padaWaktu(s.batasTinjau + 1);
    await s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A);
    await periksaAkhir(s, Status.Selesai, NILAI, 0n);
  });
});

describe("klaimSetelahTinjau", () => {
  it("U26 freelancer mengklaim tepat pada batasTinjau", async () => {
    const s = await loadFixture(diserahkan);
    await padaWaktu(s.batasTinjau);
    const tx = s.kontrak.connect(s.freelancer).klaimSetelahTinjau(s.id);
    await expect(tx).to.emit(s.kontrak, "DiklaimSetelahTinjau").withArgs(1n, NILAI);
    expect(await waktuBlok(await tx)).to.equal(BigInt(s.waktuSerah + MASA));
    await periksaAkhir(s, Status.Selesai, NILAI, 0n);
  });
  it("U27 menolak klaim satu detik sebelum batasTinjau", async () => {
    const { kontrak, freelancer, id, batasTinjau } = await loadFixture(diserahkan);
    await padaWaktu(batasTinjau - 1);
    await ditolak(kontrak.connect(freelancer).klaimSetelahTinjau(id), kontrak, "MasaTinjauBelumHabis", [BigInt(batasTinjau)]);
  });
  for (const peran of ["klien", "penengah", "orangLain"] as const) {
    it(`U27 menolak ${peran} yang mengklaim`, async () => {
      const s = await loadFixture(diserahkan);
      await padaWaktu(s.batasTinjau);
      await ditolak(s.kontrak.connect(s[peran]).klaimSetelahTinjau(s.id), s.kontrak, "BukanFreelancer");
    });
  }
});

describe("klaimSetelahTenggat", () => {
  it("U28 klien mengklaim tepat pada tenggat", async () => {
    const s = await loadFixture(berjalan);
    await padaWaktu(s.tenggat);
    const tx = s.kontrak.connect(s.klien).klaimSetelahTenggat(s.id);
    await expect(tx).to.emit(s.kontrak, "DiklaimSetelahTenggat").withArgs(1n, NILAI);
    expect(await waktuBlok(await tx)).to.equal(BigInt(s.tenggat));
    await periksaAkhir(s, Status.Dikembalikan, 0n, NILAI);
  });
  it("U29 menolak klaim satu detik sebelum tenggat", async () => {
    const { kontrak, klien, id, tenggat } = await loadFixture(berjalan);
    await padaWaktu(tenggat - 1);
    await ditolak(kontrak.connect(klien).klaimSetelahTenggat(id), kontrak, "TenggatBelumLewat", [BigInt(tenggat)]);
  });
  for (const peran of ["freelancer", "penengah", "orangLain"] as const) {
    it(`U29 menolak ${peran} yang mengklaim`, async () => {
      const s = await loadFixture(berjalan);
      await padaWaktu(s.tenggat);
      await ditolak(s.kontrak.connect(s[peran]).klaimSetelahTenggat(s.id), s.kontrak, "BukanKlien");
    });
  }
  it("U29 menolak klaim kalau hasil sudah diserahkan lalu tenggat lewat", async () => {
    const { kontrak, klien, id, tenggat } = await loadFixture(diserahkan);
    await padaWaktu(tenggat);
    await ditolak(kontrak.connect(klien).klaimSetelahTenggat(id), kontrak, "StatusTidakSesuai", [Status.Diserahkan]);
  });
});
