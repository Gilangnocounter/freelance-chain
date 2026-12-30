import { expect } from "chai";
import { artifacts } from "hardhat";
import { Interface, Wallet } from "ethers";
import { kirim } from "../scripts/kirim.js";
import { NILAI, Status, dibuat, ethers, loadFixture, networkHelpers } from "./bantu.js";

const FUNGSI_51 = [
  "ambilProyek(uint256 id) view",
  "ajukanSengketa(uint256 id, bytes32 hashHasil) payable",
  "bagiRataSengketa(uint256 id) nonpayable",
  "batalkanProyek(uint256 id) nonpayable",
  "buatProyek(address freelancer, address penengah, uint40 tenggat, uint32 masaTinjau, uint32 masaPutusan, uint8 persenBiaya, bytes32 hashDeskripsi) payable",
  "jumlahProyek() view",
  "klaimSetelahTenggat(uint256 id) nonpayable",
  "klaimSetelahTinjau(uint256 id) nonpayable",
  "putuskanSengketa(uint256 id, uint256 bagianFreelancer) nonpayable",
  "saldoTarik(address ) view",
  "serahkanHasil(uint256 id, bytes32 hashHasil) nonpayable",
  "setujuiHasil(uint256 id, bytes32 hashHasil) nonpayable",
  "setujuiSyarat(uint256 id) nonpayable",
  "tarikSaldo() nonpayable",
  "terimaPeranPenengah(uint256 id) nonpayable",
];
const EVENT_53 = [
  "DiklaimSetelahTenggat(uint256 indexed id, uint256 nilai)",
  "DiklaimSetelahTinjau(uint256 indexed id, uint256 nilai)",
  "HasilDiserahkan(uint256 indexed id, bytes32 indexed hashHasil, uint40 batasTinjau)",
  "HasilDisetujui(uint256 indexed id, bytes32 indexed hashHasil, uint256 nilai, uint256 biayaPenengah)",
  "PenengahSiap(uint256 indexed id, address indexed penengah)",
  "ProyekDibatalkan(uint256 indexed id, uint256 nilai)",
  "ProyekDibuat(uint256 id, address indexed klien, address indexed freelancer, address indexed penengah, uint256 nilai, uint40 tenggat, uint32 masaTinjau, uint32 masaPutusan, uint8 persenBiaya, bytes32 hashDeskripsi)",
  "SaldoDitarik(address indexed penerima, uint256 nominal)",
  "SengketaDiajukan(uint256 indexed id, uint40 batasPutusan, uint256 biaya)",
  "SengketaDibagiRata(uint256 indexed id, uint256 bagianFreelancer, uint256 bagianKlien, address pemanggil)",
  "SengketaDiputus(uint256 indexed id, uint256 bagianFreelancer, uint256 bagianKlien, uint256 biayaPenengah)",
  "SyaratDisetujui(uint256 indexed id, address indexed freelancer)",
];
const ERROR_54 = [
  "AlamatTidakValid()", "BagianMelebihiNilai(uint256 bagian, uint256 nilai)", "BiayaTidakSesuai(uint256 wajib)", "BiayaTidakValid()", "BukanFreelancer()", "BukanKlien()",
  "BukanPenengah()", "HashKosong()", "HashTidakCocok(bytes32 tercatat)", "MasaPutusanBelumHabis(uint40 batasPutusan)",
  "MasaPutusanHabis(uint40 batasPutusan)", "MasaTidakValid()", "MasaTinjauBelumHabis(uint40 batasTinjau)",
  "MasaTinjauHabis(uint40 batasTinjau)", "NilaiNol()", "PenengahBelumSiap()", "PenengahSudahSiap()", "PeranGanda()",
  "ProyekTidakAda(uint256 id)", "ReentrancyGuardReentrantCall()", "SaldoKosong()", "StatusTidakSesuai(uint8 sekarang)",
  "TenggatBelumLewat(uint40 tenggat)", "TenggatTerlewat(uint40 tenggat)", "TenggatTidakValid()", "TransferGagal()",
];

describe("antarmuka kontrak", () => {
  const baca = async () => (await artifacts.readArtifact("FreelanceChain")).abi as readonly any[];
  const tulis = (abi: readonly any[], jenis: string) =>
    abi.filter((x) => x.type === jenis).map((x) => {
      const isi = x.inputs.map((i: any) => `${i.type}${i.indexed ? " indexed" : ""} ${i.name}`).join(", ");
      return `${x.name}(${isi})${jenis === "function" ? ` ${x.stateMutability}` : ""}`;
    });

  it("U50 ABI hanya memuat fungsi di 5.1, tanpa fungsi pemilik", async () => {
    expect(tulis(await baca(), "function")).to.have.members(FUNGSI_51);
  });
  it("U50 putuskanSengketa tidak punya parameter alamat", async () => {
    const putus = (await baca()).find((x) => x.name === "putuskanSengketa");
    expect(putus.inputs.map((i: any) => i.type)).to.deep.equal(["uint256", "uint256"]);
  });
  it("U50 hanya buatProyek dan ajukanSengketa yang menerima ETH", async () => {
    const bayar = (await baca()).filter((x) => x.stateMutability === "payable").map((x) => x.name);
    expect(bayar).to.have.members(["buatProyek", "ajukanSengketa"]);
  });
  it("U50 event dan error persis 5.3 dan 5.4", async () => {
    const abi = await baca();
    expect(tulis(abi, "event")).to.have.members(EVENT_53);
    expect(tulis(abi, "error")).to.have.members(ERROR_54);
  });
  it("U50 tanpa receive, fallback, dan constructor berparameter", async () => {
    const abi = await baca();
    expect(abi.filter((x) => x.type === "receive" || x.type === "fallback")).to.deep.equal([]);
    expect(abi.filter((x) => x.type === "constructor").flatMap((x) => x.inputs)).to.deep.equal([]);
  });
});

describe("transaksi yang ditolak", () => {
  it("U51 masuk blok dengan status 0, tanpa log, dan alasannya terbaca", async () => {
    const { kontrak, alamat, id } = await loadFixture(dibuat);
    const asing = Wallet.createRandom().connect(ethers.provider as any);
    await networkHelpers.setBalance(asing.address, 10n ** 18n);

    const data = kontrak.interface.encodeFunctionData("batalkanProyek", [id]);
    const hasil = await kirim(asing, { to: alamat, data, gasLimit: 300_000n }, kontrak.interface as unknown as Interface);

    const receipt = (await ethers.provider.getTransactionReceipt(hasil.hash))!;
    expect(receipt.status).to.equal(0);
    expect(receipt.logs.length).to.equal(0);
    expect(receipt.from).to.equal(asing.address);
    expect(hasil.receipt.hash).to.equal(receipt.hash);
    expect(hasil.alasan).to.equal("BukanKlien()");
    expect((await kontrak.ambilProyek(id)).status).to.equal(Status.Dibuat);
    expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI);
  });
  it("U51 transaksi yang berhasil tidak punya alasan penolakan", async () => {
    const { kontrak, alamat, klien } = await loadFixture(dibuat);
    const asing = Wallet.createRandom().connect(ethers.provider as any);
    await networkHelpers.setBalance(asing.address, 10n ** 18n);
    const hasil = await kirim(asing, { to: klien.address, value: 1n }, kontrak.interface as unknown as Interface);
    expect(hasil.receipt.status).to.equal(1);
    expect(hasil.alasan).to.equal(null);
    expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI);
  });
});
