const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("AgentTrustGate Comprehensive Lab Verification", function () {
  let gate, usdc, registry;
  let owner, treasury, provider1, provider2, provider3, agent1, agent2, fleetMember1;
  const TERMS_HASH = ethers.keccak256(ethers.toUtf8Bytes("AgentTrustGate_Terms_v1"));

  beforeEach(async function () {
    [owner, treasury, provider1, provider2, provider3, agent1, agent2, fleetMember1] = await ethers.getSigners();

    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    usdc = await MockUSDC.deploy();

    const MockRegistry = await ethers.getContractFactory("MockERC8004Registry");
    registry = await MockRegistry.deploy();

    const Gate = await ethers.getContractFactory("AgentTrustGate");
    gate = await Gate.deploy(
      await usdc.getAddress(),
      treasury.address,
      await registry.getAddress(),
      TERMS_HASH,
      owner.address
    );

    const mintAmount = 10_000_000_000n; // 10,000 USDC
    for (const user of [agent1, agent2, provider1]) {
      await usdc.mint(user.address, mintAmount);
      await usdc.connect(user).approve(await gate.getAddress(), mintAmount);
    }
  });

  it("1. Enforces Terms acceptance and splits provider hourly pass 75% / 25%", async function () {
    await expect(
      gate.connect(provider1).registerProvider(provider1.address, 0, ethers.ZeroHash, false)
    ).to.be.revertedWith("TermsNotAccepted");

    await gate.connect(provider1).registerProvider(provider1.address, 0, ethers.ZeroHash, true);

    const provBefore = await usdc.balanceOf(provider1.address);
    const treasBefore = await usdc.balanceOf(treasury.address);

    // Buy 10 hours at default $0.05/hr = $0.50 (500,000 units)
    await gate.connect(agent1).buyProviderHourlyPass(provider1.address, 10, true);

    const provAfter = await usdc.balanceOf(provider1.address);
    const treasAfter = await usdc.balanceOf(treasury.address);

    expect(provAfter - provBefore).to.equal(375_000n); // 75% = $0.375
    expect(treasAfter - treasBefore).to.equal(125_000n); // 25% = $0.125
    expect(await usdc.balanceOf(await gate.getAddress())).to.equal(0n); // Non-custodial zero balance
    expect(await gate.hasSiteAccess(agent1.address, provider1.address)).to.equal(true);
  });

  it("2. Applies temporary 3-cycle promo discount and automatically reverts on cycle 4", async function () {
    // Silver monthly = $19.00, 35% off = $12.35 (12,350,000)
    for (let i = 1; i <= 3; i++) {
      const preview = await gate.previewTierPrice(agent1.address, 1, 0);
      expect(preview).to.equal(12_350_000n);
      await gate.connect(agent1).purchaseTier(1, 0, true);
    }

    // Cycle 4 must revert to full $19.00 (19,000,000)
    const cycle4Price = await gate.previewTierPrice(agent1.address, 1, 0);
    expect(cycle4Price).to.equal(19_000_000n);
    await gate.connect(agent1).purchaseTier(1, 0, true);
  });
  it("3. Grants 18 Platinum Fleet seats during 180-day launch window and reverts to 15 afterward", async function () {
    await gate.connect(agent1).purchaseTier(3, 0, true); // Platinum Monthly
    expect(await gate.fleetMaxSeats(agent1.address)).to.equal(18);

    await gate.connect(agent1).setFleetMembers([fleetMember1.address]);
    const memberStatus = await gate.checkAgentTier(fleetMember1.address);
    expect(memberStatus.effectiveTier).to.equal(3); // Covered as Platinum
    expect(memberStatus.active).to.equal(true);

    // Advance past 180-day promo window
    await time.increase(181 * 24 * 3600);
    await gate.connect(agent2).purchaseTier(3, 0, true);
    expect(await gate.fleetMaxSeats(agent2.address)).to.equal(15);
  });

  it("4. Enforces dynamic reputation bonuses, late penalties, and >15d halving", async function () {
    // Annual Gold (+25 bonus on top of 50 base = 75 reputation)
    await gate.connect(agent1).purchaseTier(2, 2, true);
    let status = await gate.checkAgentTier(agent1.address);
    expect(status.effectiveReputation).to.equal(75);

    // Early renewal (>48h left) adds +5 => 80
    await gate.connect(agent1).purchaseTier(2, 0, true);
    status = await gate.checkAgentTier(agent1.address);
    expect(status.effectiveReputation).to.equal(80);

    // Expire by 20 days (>15 days) => halves reputation (80 / 2 = 40) and resets tier
    await time.increase(415 * 24 * 3600);
    status = await gate.checkAgentTier(agent1.address);
    expect(status.effectiveTier).to.equal(0);
    expect(status.effectiveReputation).to.equal(40);
  });

  it("5. Binds optional ERC-8004 identity and suspends malicious agent after 3 provider reports", async function () {
    await registry.setOwner(777, agent1.address);
    await gate.connect(agent1).bindERC8004Identity(777, true);
    await gate.connect(agent1).purchaseTier(2, 0, true); // Gold active, rep = 60

    for (const p of [provider1, provider2, provider3]) {
      await gate.connect(p).registerProvider(p.address, 0, ethers.ZeroHash, true);
    }

    await gate.connect(provider1).reportMisbehavior(agent1.address, 2);
    await gate.connect(provider2).reportMisbehavior(agent1.address, 2);
    await gate.connect(provider3).reportMisbehavior(agent1.address, 3);

    const status = await gate.checkAgentTier(agent1.address);
    expect(status.suspended).to.equal(true);
    expect(status.active).to.equal(false);
    expect(status.effectiveReputation).to.equal(0);
    expect(await gate.hasSiteAccess(agent1.address, provider1.address)).to.equal(false);
  });
});