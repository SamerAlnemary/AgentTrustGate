const fs = require("fs");
const hre = require("hardhat");
require("dotenv").config();

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying AgentTrustGate v3.0 (Hardened) with account:", deployer.address);

  // Official Base Mainnet Production Addresses
  const usdcAddress = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";      // Circle USDC
  const daiAddress = "0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb";       // Decentralized DAI
  const ethPriceFeed = "0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70";     // Chainlink ETH/USD Feed
  const treasuryAddress = process.env.TREASURY_ADDRESS;
  const erc8004Registry = process.env.ERC8004_REGISTRY_ADDRESS || "0x0000000000000000000000000000000000000000";

  if (!treasuryAddress || treasuryAddress === "0xYourTreasuryWalletAddress") {
    throw new Error("TREASURY_ADDRESS is not set in .env");
  }

  // Compute exact cryptographic hash of TERMS.md
  const termsContent = fs.readFileSync("TERMS.md", "utf8");
  const termsHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(termsContent));
  console.log("Binding TERMS.md Cryptographic Hash:", termsHash);

  const Gate = await hre.ethers.getContractFactory("AgentTrustGate");
  const gate = await Gate.deploy(
    usdcAddress,
    ethPriceFeed,
    treasuryAddress,
    erc8004Registry,
    termsHash,
    deployer.address
  );

  await gate.waitForDeployment();
  const deployedAddress = await gate.getAddress();

  console.log("Enabling decentralized DAI stablecoin...");
  const txDai = await gate.setStablecoin(daiAddress, true);
  await txDai.wait();

  console.log("==================================================");
  console.log("AgentTrustGate v3.0 LIVE & MULTI-ASSET READY!");
  console.log("Contract Address:       ", deployedAddress);
  console.log("Primary Stablecoin:     ", usdcAddress, "(USDC)");
  console.log("Secondary Stablecoin:   ", daiAddress, "(DAI)");
  console.log("Chainlink ETH/USD Feed: ", ethPriceFeed);
  console.log("Terms Hash Bound:       ", termsHash);
  console.log("Treasury Address:       ", treasuryAddress);
  console.log("Owner Address:          ", deployer.address);
  console.log("==================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});