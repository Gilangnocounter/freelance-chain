import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import hardhatToolboxMochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { configVariable, defineConfig } from "hardhat/config";

// Kunci hanya dibaca dari kontrak/.env, yang tidak pernah di-commit. Private key dipakai di scripts/pustaka.ts.
const berkasEnv = fileURLToPath(new URL(".env", import.meta.url));
if (existsSync(berkasEnv)) process.loadEnvFile(berkasEnv);

// Build cakupan berisi kode tambahan. scripts/laporan.ts memberinya folder sendiri supaya tidak tercampur.
const ruang = process.env.RUANG_BUILD;

export default defineConfig({
  plugins: [hardhatToolboxMochaEthers],
  paths: ruang === undefined ? {} : { cache: `cache/${ruang}/cache`, artifacts: `cache/${ruang}/artifacts` },
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "cancun",
    },
  },
  networks: {
    // Sepolia sudah memakai Glamsterdam. Aturan yang sama di sini: HARDFORK=amsterdam (masih percobaan di Hardhat 3.25).
    default: { type: "edr-simulated", hardfork: process.env.HARDFORK ?? "osaka" },
    sepolia: {
      type: "http",
      chainType: "l1",
      chainId: 11155111,
      url: configVariable("SEPOLIA_RPC_URL"),
    },
  },
  verify: {
    etherscan: { apiKey: configVariable("ETHERSCAN_API_KEY") },
  },
});
