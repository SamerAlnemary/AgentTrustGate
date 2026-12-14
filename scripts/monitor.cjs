require("dotenv").config();
const { ethers } = require("ethers");

async function checkFullMetrics() {
  const provider = new ethers.JsonRpcProvider(process.env.BASE_RPC_URL);
  const contractAddr = "0xc2C00b0Fa75DEBA670D0905b5E4f855dd077138e";
  const treasuryAddr = "0xA7c147465b05221d5D544b525E9eAe4fE3310f7e";
  const usdcAddr = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
  const daiAddr = "0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb";

  const usdc = new ethers.Contract(usdcAddr, ["function balanceOf(address) view returns (uint256)"], provider);
  const dai = new ethers.Contract(daiAddr, ["function balanceOf(address) view returns (uint256)"], provider);
  const gate = new ethers.Contract(contractAddr, [
    "function acceptedStablecoins(address) view returns (bool)",
    "function paused() view returns (bool)",
    "function quoteUsdInEth(uint256) view returns (uint256)"
  ], provider);

  const currentBlock = await provider.getBlockNumber();
  const usdcBal = await usdc.balanceOf(treasuryAddr);
  const daiBal = await dai.balanceOf(treasuryAddr);
  const ethBal = await provider.getBalance(treasuryAddr);
  const isPaused = await gate.paused();
  const usdcActive = await gate.acceptedStablecoins(usdcAddr);
  const daiActive = await gate.acceptedStablecoins(daiAddr);
  const ethQuoteFor100Usd = await gate.quoteUsdInEth(100_000_000n);

  console.log("==========================================================");
  console.log("   AgentTrustGate Live Protocol & Treasury Dashboard");
  console.log("   Base Mainnet Block #" + currentBlock);
  console.log("==========================================================");
  console.log("[PROTOCOL STATUS]");
  console.log("  Contract Status:      " + (isPaused ? "PAUSED" : "ACTIVE & LIVE"));
  console.log("  USDC Accepted:        " + usdcActive);
  console.log("  DAI Accepted:         " + daiActive);
  console.log("  Chainlink Quote $100: " + Number(ethers.formatEther(ethQuoteFor100Usd)).toFixed(6) + " ETH");
  console.log("----------------------------------------------------------");
  console.log("[TREASURY BALANCES]");
  console.log("  USDC Balance:         " + ethers.formatUnits(usdcBal, 6) + " USDC");
  console.log("  DAI Balance:          " + ethers.formatUnits(daiBal, 18) + " DAI");
  console.log("  ETH Balance:          " + ethers.formatEther(ethBal) + " ETH");
  console.log("==========================================================");
  console.log("  Full Event History: https://basescan.org" + contractAddr + "#events");
}

checkFullMetrics().catch(console.error);