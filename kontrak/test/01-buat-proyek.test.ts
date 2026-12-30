import { expect } from "chai";
import {
  ALAMAT_NOL, HARI, HASH_DESKRIPSI, HASH_NOL, MASA, MENIT, NILAI, PERSEN, Status,
  ditolak, ethers, loadFixture, padaWaktu, pasang, time,
} from "./bantu.js";

type Syarat = {
  freelancer: string; penengah: string; tenggat: number;
  masaTinjau: number; masaPutusan: number; persen: number; hash: string; nilai: bigint;
};

/** Kontrak kosong, syarat baku, dan waktu blok `t0` untuk transaksi pembuatan. */
async function siap() {
  const s = await pasang();
  const t0 = (await time.latest()) + 100;
  const buat = async (ubah: Partial<Syarat> = {}) => {
    const y: Syarat = {
      freelancer: s.freelancer.address, penengah: s.penengah.address, tenggat: t0 + 7 * HARI,
      masaTinjau: MASA, masaPutusan: MASA, persen: PERSEN, hash: HASH_DESKRIPSI, nilai: NILAI, ...ubah,
    };
    await padaWaktu(t0);
    return s.kontrak.connect(s.klien).buatProyek(
      y.freelancer, y.penengah, y.tenggat, y.masaTinjau, y.masaPutusan, y.persen, y.hash, { value: y.nilai },
    );
  };
  return { ...s, t0, buat };
}

describe("buatProyek", () => {
  it("U01 membuat proyek dengan nilai baku", async () => {
    const { kontrak, alamat, klien, freelancer, penengah, t0, buat } = await loadFixture(siap);
    const tenggat = BigInt(t0 + 604_800);

    await expect(buat()).to.emit(kontrak, "ProyekDibuat").withArgs(
      1n, klien.address, freelancer.address, penengah.address, NILAI, tenggat, 259_200n, 259_200n, 5n, HASH_DESKRIPSI,
    );

    const p = await kontrak.ambilProyek(1);
    expect(p.toObject()).to.deep.equal({
      klien: klien.address, tenggat, status: Status.Dibuat, penengahSiap: false,
      freelancer: freelancer.address, masaTinjau: 259_200n, masaPutusan: 259_200n,
      penengah: penengah.address, batasTinjau: 0n, batasPutusan: 0n, persenBiaya: 5n,
      nilai: NILAI, hashDeskripsi: HASH_DESKRIPSI, hashHasil: HASH_NOL,
    });
    expect(await kontrak.jumlahProyek()).to.equal(1n);
    expect(await ethers.provider.getBalance(alamat)).to.equal(10_000_000_000_000_000n);
    expect(await kontrak.saldoTarik(klien.address)).to.equal(0n);
    expect(await kontrak.saldoTarik(freelancer.address)).to.equal(0n);
  });

  it("U02 menolak setoran 0", async () => {
    const { kontrak, buat } = await loadFixture(siap);
    await ditolak(buat({ nilai: 0n }), kontrak, "NilaiNol");
  });

  for (const peran of ["freelancer", "penengah"] as const) {
    it(`U03 menolak ${peran} beralamat 0`, async () => {
      const { kontrak, buat } = await loadFixture(siap);
      await ditolak(buat({ [peran]: ALAMAT_NOL }), kontrak, "AlamatTidakValid");
    });
    it(`U03 menolak ${peran} beralamat kontrak ini`, async () => {
      const { kontrak, alamat, buat } = await loadFixture(siap);
      await ditolak(buat({ [peran]: alamat }), kontrak, "AlamatTidakValid");
    });
  }

  it("U04 menolak klien yang juga freelancer", async () => {
    const { kontrak, klien, buat } = await loadFixture(siap);
    await ditolak(buat({ freelancer: klien.address }), kontrak, "PeranGanda");
  });
  it("U04 menolak klien yang juga penengah", async () => {
    const { kontrak, klien, buat } = await loadFixture(siap);
    await ditolak(buat({ penengah: klien.address }), kontrak, "PeranGanda");
  });
  it("U04 menolak freelancer yang juga penengah", async () => {
    const { kontrak, freelancer, buat } = await loadFixture(siap);
    await ditolak(buat({ penengah: freelancer.address }), kontrak, "PeranGanda");
  });

  it("U05 menolak tenggat yang sama dengan waktu blok", async () => {
    const { kontrak, t0, buat } = await loadFixture(siap);
    await ditolak(buat({ tenggat: t0 }), kontrak, "TenggatTidakValid");
  });
  it("U05 menolak tenggat 365 hari + 1 detik", async () => {
    const { kontrak, t0, buat } = await loadFixture(siap);
    await ditolak(buat({ tenggat: t0 + 365 * HARI + 1 }), kontrak, "TenggatTidakValid");
  });
  it("U05 menerima tenggat tepat 365 hari", async () => {
    const { kontrak, t0, buat } = await loadFixture(siap);
    await buat({ tenggat: t0 + 365 * HARI });
    expect((await kontrak.ambilProyek(1)).tenggat).to.equal(BigInt(t0 + 365 * HARI));
    expect(await time.latest()).to.equal(t0);
  });

  for (const masa of ["masaTinjau", "masaPutusan"] as const) {
    it(`U06 menolak ${masa} 2 menit - 1 detik`, async () => {
      const { kontrak, buat } = await loadFixture(siap);
      await ditolak(buat({ [masa]: 2 * MENIT - 1 }), kontrak, "MasaTidakValid");
    });
    it(`U06 menolak ${masa} 30 hari + 1 detik`, async () => {
      const { kontrak, buat } = await loadFixture(siap);
      await ditolak(buat({ [masa]: 30 * HARI + 1 }), kontrak, "MasaTidakValid");
    });
    for (const [nama, detik] of [["2 menit", 2 * MENIT], ["30 hari", 30 * HARI]] as const) {
      it(`U06 menerima ${masa} tepat ${nama}`, async () => {
        const { kontrak, buat } = await loadFixture(siap);
        await buat({ [masa]: detik });
        expect((await kontrak.ambilProyek(1))[masa]).to.equal(BigInt(detik));
      });
    }
  }

  it("U07 menolak hash deskripsi kosong", async () => {
    const { kontrak, buat } = await loadFixture(siap);
    await ditolak(buat({ hash: HASH_NOL }), kontrak, "HashKosong");
  });

  for (const persen of [0, 21]) {
    it(`U54 menolak persen biaya ${persen}`, async () => {
      const { kontrak, buat } = await loadFixture(siap);
      await ditolak(buat({ persen }), kontrak, "BiayaTidakValid");
    });
  }
  for (const persen of [1, 20]) {
    it(`U54 menerima persen biaya ${persen}`, async () => {
      const { kontrak, buat } = await loadFixture(siap);
      await buat({ persen });
      expect((await kontrak.ambilProyek(1)).persenBiaya).to.equal(BigInt(persen));
    });
  }
  it("U54 menolak nilai 99 wei dengan biaya 1%, karena biayanya 0 wei", async () => {
    const { kontrak, buat } = await loadFixture(siap);
    await ditolak(buat({ nilai: 99n, persen: 1 }), kontrak, "BiayaTidakValid");
  });
  it("U54 menerima nilai 100 wei dengan biaya 1%", async () => {
    const { kontrak, buat } = await loadFixture(siap);
    await buat({ nilai: 100n, persen: 1 });
    expect((await kontrak.ambilProyek(1)).nilai).to.equal(100n);
  });

  it("U08 menolak ETH yang dikirim langsung", async () => {
    const { alamat, klien, buat } = await loadFixture(siap);
    await buat();
    await expect(klien.sendTransaction({ to: alamat, value: 1n })).to.revert(ethers);
    expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI);
  });
  it("U08 menolak fungsi yang tidak ada", async () => {
    const { alamat, klien, buat } = await loadFixture(siap);
    await buat();
    await expect(klien.sendTransaction({ to: alamat, value: 1n, data: "0xdeadbeef" })).to.revert(ethers);
    expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI);
  });
});
