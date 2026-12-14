const hre = require("hardhat");
require("dotenv").config();

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying AgentTrustGate v2.0 to Base Mainnet with account:", deployer.address);

  // Official Base Mainnet Production Addresses
  const usdcAddress = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";      // Official Circle USDC on Base
  const ethPriceFeed = "0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70";     // Official Chainlink ETH/USD Feed on Base
  const treasuryAddress = process.env.TREASURY_ADDRESS;
  const erc8004Registry = process.env.ERC8004_REGISTRY_ADDRESS || "0x0000000000000000000000000000000000000000";
  const termsHash = process.env.TERMS_IPFS_HASH || hre.ethers.keccak256(hre.ethers.toUtf8Bytes("AgentTrustGate_Terms_v2"));

  if (!treasuryAddress || treasuryAddress === "0xYourTreasuryWalletAddress") {
    throw new Error("TREASURY_ADDRESS is not set in .env");
  }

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

  console.log("==================================================");
  console.log("AgentTrustGate v2.0 LIVE on Base Mainnet!");
  console.log("Contract Address:       ", deployedAddress);
  console.log("Primary Stablecoin:     ", usdcAddress);
  console.log("Chainlink ETH/USD Feed: ", ethPriceFeed);
  console.log("Treasury Address:       ", treasuryAddress);
  console.log("Owner Address:          ", deployer.address);
  console.log("==================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});