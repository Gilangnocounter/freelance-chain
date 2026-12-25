import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import hardhatToolboxMochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { configVariable, defineConfig } from "hardhat/config";

// Kunci hanya dibaca dari kontrak/.env, yang tidak pernah di-commit.
const berkasEnv = fileURLToPath(new URL(".env", import.meta.url));
if (existsSync(berkasEnv)) process.loadEnvFile(berkasEnv);

export default defineConfig({
  plugins: [hardhatToolboxMochaEthers],
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "cancun",
    },
  },
  networks: {
    sepolia: {
      type: "http",
      chainType: "l1",
      chainId: 11155111,
      url: configVariable("SEPOLIA_RPC_URL"),
      accounts: [
        configVariable("KUNCI_DEPLOYER"),
        configVariable("KUNCI_KLIEN_UJI"),
        configVariable("KUNCI_FREELANCER_UJI"),
        configVariable("KUNCI_PENENGAH_UJI"),
      ],
    },
  },
  verify: {
    etherscan: { apiKey: configVariable("ETHERSCAN_API_KEY") },
  },
});
