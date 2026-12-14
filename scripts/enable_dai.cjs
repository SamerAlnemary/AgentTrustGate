require("dotenv").config();
const { ethers } = require("ethers");

async function enableDai() {
  const provider = new ethers.JsonRpcProvider(process.env.BASE_RPC_URL);
  const wallet = new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, provider);
  const contractAddr = "0xc2C00b0Fa75DEBA670D0905b5E4f855dd077138e";
  const daiAddr = "0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb";

  const abi = [
    "function setStablecoin(address token, bool accepted) external",
    "function acceptedStablecoins(address) view returns (bool)",
    "function stablecoinDecimals(address) view returns (uint8)"
  ];

  const gate = new ethers.Contract(contractAddr, abi, wallet);
  console.log("Enabling decentralized DAI on AgentTrustGate...");
  const tx = await gate.setStablecoin(daiAddr, true);
  console.log("Transaction sent:", tx.hash);
  await tx.wait();

  const isAccepted = await gate.acceptedStablecoins(daiAddr);
  const dec = await gate.stablecoinDecimals(daiAddr);
  console.log("[SUCCESS] DAI accepted:", isAccepted, "| Decimals:", Number(dec));
}

enableDai().catch(console.error);