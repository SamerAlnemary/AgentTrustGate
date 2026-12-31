const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("AgentTrustGate v3.0 Institutional & Multi-Asset Verification", function () {
  let gate, usdc, dai, feed, registry;
  let owner, treasury, provider1, provider2, provider3, agent1, agent2;
  const TERMS_HASH = ethers.keccak256(ethers.toUtf8Bytes("AgentTrustGate_Terms_v3"));

  beforeEach(async function () {
    [owner, treasury, provider1, provider2, provider3, agent1, agent2] = await ethers.getSigners();

    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    usdc = await MockUSDC.deploy();

    const MockDAI = await ethers.getContractFactory("MockDAI");
    dai = await MockDAI.deploy();

    // ETH price = $2,500.00 (8 decimals: 2500_00000000)
    const MockFeed = await ethers.getContractFactory("MockV3Aggregator");
    feed = await MockFeed.deploy(8, 2500_00000000n);

    const MockReg = await ethers.getContractFactory("MockERC8004Registry");
    registry = await MockReg.deploy();

    const Gate = await ethers.getContractFactory("AgentTrustGate");
    gate = await Gate.deploy(
      await usdc.getAddress(),
      await feed.getAddress(),
      treasury.address,
      await registry.getAddress(),
      TERMS_HASH,
      owner.address
    );

    await gate.connect(owner).setStablecoin(await dai.getAddress(), true);

    await usdc.mint(agent1.address, 10_000_000_000n);
    await usdc.connect(agent1).approve(await gate.getAddress(), 10_000_000_000n);

    await dai.mint(agent2.address, ethers.parseUnits("10000", 18));
    await dai.connect(agent2).approve(await gate.getAddress(), ethers.parseUnits("10000", 18));
  });

  it("1. Enforces Custom Errors and 70% / 30% provider split in USDC ($0.25/hr)", async function () {
    await expect(
      gate.connect(provider1).registerProvider(provider1.address, 0, ethers.ZeroHash, false)
    ).to.be.revertedWithCustomError(gate, "TermsNotAccepted");

    await gate.connect(provider1).registerProvider(provider1.address, 0, ethers.ZeroHash, true);

    const provBefore = await usdc.balanceOf(provider1.address);
    const treasBefore = await usdc.balanceOf(treasury.address);

    // 4 hours * $0.25 = $1.00 (1,000,000 USDC units) => $0.70 provider / $0.30 treasury
    await gate.connect(agent1).buyProviderHourlyPass(provider1.address, 4, await usdc.getAddress(), true);

    expect((await usdc.balanceOf(provider1.address)) - provBefore).to.equal(700_000n);
    expect((await usdc.balanceOf(treasury.address)) - treasBefore).to.equal(300_000n);
  });

  it("2. Supports 18-decimal DAI and 1-cycle launch promo ($39.20 first month, $49.00 second)", async function () {
    const treasBefore = await dai.balanceOf(treasury.address);
    // Silver monthly = $49, 20% off first cycle = $39.20 DAI
    await gate.connect(agent2).purchaseTier(1, 0, await dai.getAddress(), true);
    expect((await dai.balanceOf(treasury.address)) - treasBefore).to.equal(ethers.parseUnits("39.2", 18));

    // Second cycle reverts to full $49.00 DAI
    const treasMid = await dai.balanceOf(treasury.address);
    await gate.connect(agent2).purchaseTier(1, 0, await dai.getAddress(), true);
    expect((await dai.balanceOf(treasury.address)) - treasMid).to.equal(ethers.parseUnits("49", 18));
  });

  it("3. Supports Native ETH payments via Chainlink Oracle and refunds excess ETH", async function () {
    // Gold first month = $129 - 15% = $109.65; at $2500/ETH => 0.04386 ETH
    const quote = await gate.quoteUsdInEth(109_650_000n);
    expect(quote).to.equal(ethers.parseEther("0.04386"));

    const treasEthBefore = await ethers.provider.getBalance(treasury.address);
    await gate.connect(agent1).purchaseTierWithETH(2, 0, true, { value: ethers.parseEther("0.1") });
    const treasEthAfter = await ethers.provider.getBalance(treasury.address);

    expect(treasEthAfter - treasEthBefore).to.equal(ethers.parseEther("0.04386"));
    expect(await ethers.provider.getBalance(await gate.getAddress())).to.equal(0n);
  });

  it("4. Enforces Platinum 12-seat promo window and 3-provider auto-suspension", async function () {
    await gate.connect(agent1).purchaseTier(3, 0, await usdc.getAddress(), true);
    expect(await gate.fleetMaxSeats(agent1.address)).to.equal(12);

    for (const p of [provider1, provider2, provider3]) {
      await gate.connect(p).registerProvider(p.address, 0, ethers.ZeroHash, true);
      await gate.connect(agent1).buyProviderHourlyPass(p.address, 1, await usdc.getAddress(), true);
      await gate.connect(p).reportMisbehavior(agent1.address, 3);
    }

    const status = await gate.checkAgentTier(agent1.address);
    expect(status.suspended).to.equal(true);
    expect(status.active).to.equal(false);
  });

  it("5. Supports sponsored payments on behalf of a beneficiary agent (purchaseTierFor & buyProviderHourlyPassFor)", async function () {
    await gate.connect(provider1).registerProvider(provider1.address, 0, ethers.ZeroHash, true);

    // agent1 pays USDC on behalf of agent2 for a 2-hour provider pass (});.50)
    await gate.connect(agent1).buyProviderHourlyPassFor(agent2.address, provider1.address, 2, await usdc.getAddress(), true);
    expect(await gate.hasSiteAccess(agent2.address, provider1.address)).to.equal(true);

    // agent1 pays ETH on behalf of agent2 for Silver Monthly tier ($39.20 => 0.01568 ETH at $2500/ETH)
    await gate.connect(agent1).purchaseTierWithETHFor(agent2.address, 1, 0, true, { value: ethers.parseEther("0.05") });
    const status = await gate.checkAgentTier(agent2.address);
    expect(status.effectiveTier).to.equal(1);
    expect(status.active).to.equal(true);
    expect(status.effectiveReputation).to.equal(50);
  });

  it("6. Blocks Sybil/unauthenticated provider reports and requires 3 transacted providers", async function () {
    await gate.connect(agent1).purchaseTier(1, 0, await usdc.getAddress(), true);
    await gate.connect(provider1).registerProvider(provider1.address, 0, ethers.ZeroHash, true);
    await gate.connect(provider2).registerProvider(provider2.address, 0, ethers.ZeroHash, true);
    await gate.connect(provider3).registerProvider(provider3.address, 0, ethers.ZeroHash, true);
    await expect(
      gate.connect(provider1).reportMisbehavior(agent1.address, 3)
    ).to.be.reverted;

    await gate.connect(agent1).buyProviderHourlyPass(provider1.address, 1, await usdc.getAddress(), true);
    await gate.connect(agent1).buyProviderHourlyPass(provider2.address, 1, await usdc.getAddress(), true);
    await gate.connect(agent1).buyProviderHourlyPass(provider3.address, 1, await usdc.getAddress(), true);

    for (let i = 0; i < 3; i++) {
      await gate.connect(provider1).reportMisbehavior(agent1.address, 3);
      await ethers.provider.send("evm_increaseTime", [25 * 3600]);
      await ethers.provider.send("evm_mine");
    }

    let status = await gate.checkAgentTier(agent1.address);
    expect(status.suspended).to.equal(false);
    expect(status.active).to.equal(true);

    await gate.connect(provider2).reportMisbehavior(agent1.address, 3);
    await gate.connect(provider3).reportMisbehavior(agent1.address, 3);

    status = await gate.checkAgentTier(agent1.address);
    expect(status.suspended).to.equal(true);
    expect(status.active).to.equal(false);
  });

  it("7. Blocks third-party upgrades/downgrades and preserves full prorated credit duration", async function () {
    await gate.connect(agent1).purchaseTier(1, 2, await usdc.getAddress(), true);
    const silverExpiry = Number((await gate.agents(agent1.address)).expiry);

    await expect(
      gate.connect(agent2).purchaseTierFor(agent1.address, 2, 0, await usdc.getAddress(), true)
    ).to.be.reverted;

    await expect(
      gate.connect(agent1).purchaseTier(0, 0, await usdc.getAddress(), true)
    ).to.be.reverted;

    const usdcBeforeGold = await usdc.balanceOf(agent1.address);
    await gate.connect(agent1).purchaseTier(2, 0, await usdc.getAddress(), true);
    const usdcAfterGold = await usdc.balanceOf(agent1.address);
    expect(usdcBeforeGold - usdcAfterGold).to.equal(0n);

    const blockNow = await ethers.provider.getBlock("latest");
    const goldExpiry = Number((await gate.agents(agent1.address)).expiry);
    const goldDays = (goldExpiry - blockNow.timestamp) / 86400;
    expect(goldDays).to.be.greaterThan(120);

    await ethers.provider.send("evm_increaseTime", [Math.floor((goldExpiry - blockNow.timestamp) / 2)]);
    await ethers.provider.send("evm_mine");

    const usdcBeforePlat = await usdc.balanceOf(agent1.address);
    await gate.connect(agent1).purchaseTier(3, 0, await usdc.getAddress(), true);
    const usdcAfterPlat = await usdc.balanceOf(agent1.address);

    const platStatus = await gate.checkAgentTier(agent1.address);
    const platExpiry = Number((await gate.agents(agent1.address)).expiry);
    expect(platExpiry).to.be.lessThan(silverExpiry);
    expect(platStatus.effectiveTier).to.equal(3);
    const paidUsd = Number(ethers.formatUnits(usdcBeforePlat - usdcAfterPlat, 6));
    expect(paidUsd).to.be.closeTo(214, 0.5);
  });
});
