// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentTrustGate} from "../../contracts/AgentTrustGate.sol";
import {MockUSDC, MockDAI, MockV3Aggregator, MockERC8004Registry} from "../../contracts/mocks/TestMocks.sol";

contract AgentTrustGateHandler is Test {
    AgentTrustGate public gate;
    MockUSDC public usdc;
    MockDAI public dai;
    address public provider;

    constructor(AgentTrustGate _gate, MockUSDC _usdc, MockDAI _dai, address _provider) {
        gate = _gate;
        usdc = _usdc;
        dai = _dai;
        provider = _provider;
    }

    function fuzzBuyHourlyUSDC(address buyer, uint256 hoursCount) external {
        vm.assume(buyer != address(0) && buyer != address(gate));
        hoursCount = bound(hoursCount, 1, 720);
        uint256 cost = hoursCount * 250_000;

        usdc.mint(buyer, cost);
        vm.startPrank(buyer);
        usdc.approve(address(gate), cost);
        gate.buyProviderHourlyPass(provider, hoursCount, address(usdc), true);
        vm.stopPrank();
    }

    function fuzzBuyHourlyETH(address buyer, uint256 hoursCount) external {
        vm.assume(buyer != address(0) && buyer != address(gate) && buyer.code.length == 0);
        hoursCount = bound(hoursCount, 1, 720);
        uint256 usdCost = hoursCount * 250_000;
        uint256 ethRequired = gate.quoteUsdInEth(usdCost);

        vm.deal(buyer, ethRequired + 1 ether);
        vm.prank(buyer);
        gate.buyProviderHourlyPassWithETH{value: ethRequired + 0.01 ether}(provider, hoursCount, true);
    }

    function fuzzPurchaseTierDAI(address buyer, uint8 tierRaw, uint8 cycleRaw) external {
        vm.assume(buyer != address(0) && buyer != address(gate));
        AgentTrustGate.Tier targetTier = AgentTrustGate.Tier(bound(tierRaw, 1, 3));
        AgentTrustGate.BillingCycle cycle = AgentTrustGate.BillingCycle(bound(cycleRaw, 0, 2));

        (uint256 usdCost, ) = gate.previewTierPrice(buyer, targetTier, cycle);
        uint256 daiCost = usdCost * 1e12;

        dai.mint(buyer, daiCost);
        vm.startPrank(buyer);
        dai.approve(address(gate), daiCost);
        gate.purchaseTier(targetTier, cycle, address(dai), true);
        vm.stopPrank();
    }
}

contract AgentTrustGateTest is Test {
    AgentTrustGate public gate;
    MockUSDC public usdc;
    MockDAI public dai;
    MockV3Aggregator public priceFeed;
    MockERC8004Registry public registry;
    AgentTrustGateHandler public handler;

    address public owner = address(this);
    address public treasury = makeAddr("treasury");
    address public provider = makeAddr("provider");
    address public payoutWallet = makeAddr("payoutWallet");
    address public agent1 = makeAddr("agent1");
    address public agent2 = makeAddr("agent2");

    int256 constant INITIAL_ETH_PRICE = 2500e8;

    function setUp() public {
        usdc = new MockUSDC();
        dai = new MockDAI();
        priceFeed = new MockV3Aggregator(8, INITIAL_ETH_PRICE);
        registry = new MockERC8004Registry();

        gate = new AgentTrustGate(address(usdc), address(priceFeed), treasury, address(registry), keccak256("TERMS_V3"), owner);
        gate.setStablecoin(address(dai), true);
        gate.updateInfrastructure(treasury, address(priceFeed), 1 hours, address(registry), keccak256("TERMS_V3"));

        vm.prank(provider);
        gate.registerProvider(payoutWallet, 0, keccak256("PROVIDER_META"), true);

        handler = new AgentTrustGateHandler(gate, usdc, dai, provider);
        targetContract(address(handler));
    }

    function test_BindERC8004Identity() public {
        registry.mint(agent1, 42);

        vm.prank(agent1);
        gate.bindERC8004Identity(42, true);

        (, , , , , uint256 boundId) = gate.checkAgentTier(agent1);
        assertEq(boundId, 42);
    }

    function test_RevertBindERC8004IfNotOwner() public {
        registry.mint(agent2, 42);

        vm.prank(agent1);
        vm.expectRevert(AgentTrustGate.NotERC8004Owner.selector);
        gate.bindERC8004Identity(42, true);
    }

    function test_BuyHourlyPassWithUSDC_Splits70_30() public {
        uint256 hoursCount = 10;
        uint256 totalCost = 2_500_000;

        usdc.mint(agent1, totalCost);
        vm.startPrank(agent1);
        usdc.approve(address(gate), totalCost);
        gate.buyProviderHourlyPass(provider, hoursCount, address(usdc), true);
        vm.stopPrank();

        assertEq(usdc.balanceOf(payoutWallet), 1_750_000);
        assertEq(usdc.balanceOf(treasury), 750_000);
        assertEq(usdc.balanceOf(address(gate)), 0);
        assertTrue(gate.hasSiteAccess(agent1, provider));
    }

    function test_BuyHourlyPassWithETH_RefundsExcess() public {
        uint256 hoursCount = 5;
        uint256 usdCost = 1_250_000;
        uint256 exactEth = gate.quoteUsdInEth(usdCost);
        uint256 sentEth = exactEth + 0.5 ether;

        vm.deal(agent1, 2 ether);
        uint256 balBefore = agent1.balance;

        vm.prank(agent1);
        gate.buyProviderHourlyPassWithETH{value: sentEth}(provider, hoursCount, true);

        assertEq(balBefore - agent1.balance, exactEth);
        assertEq(address(gate).balance, 0);
        assertTrue(gate.hasSiteAccess(agent1, provider));
    }

    function test_PurchasePlatinumAndManageFleet() public {
        (uint256 usdCost, ) = gate.previewTierPrice(agent1, AgentTrustGate.Tier.Platinum, AgentTrustGate.BillingCycle.Monthly);
        uint256 daiCost = usdCost * 1e12;

        dai.mint(agent1, daiCost);
        vm.startPrank(agent1);
        dai.approve(address(gate), daiCost);
        gate.purchaseTier(AgentTrustGate.Tier.Platinum, AgentTrustGate.BillingCycle.Monthly, address(dai), true);

        address[] memory fleet = new address[](1);
        fleet[0] = agent2;
        gate.setFleetMembers(fleet);
        vm.stopPrank();

        assertTrue(gate.hasSiteAccess(agent1, provider));
        assertTrue(gate.hasSiteAccess(agent2, provider));
        assertEq(dai.balanceOf(address(gate)), 0);
    }

    function test_MisbehaviorSuspensionAndReputationPenalty() public {
        (uint256 usdCost, ) = gate.previewTierPrice(agent1, AgentTrustGate.Tier.Gold, AgentTrustGate.BillingCycle.Monthly);
        usdc.mint(agent1, usdCost);

        vm.startPrank(agent1);
        usdc.approve(address(gate), usdCost);
        gate.purchaseTier(AgentTrustGate.Tier.Gold, AgentTrustGate.BillingCycle.Monthly, address(usdc), true);
        vm.stopPrank();

        vm.warp(block.timestamp + 25 hours);
        vm.prank(provider);
        gate.reportMisbehavior(agent1, 3);

        (, uint8 repAfter, , , bool suspendedFirst, ) = gate.checkAgentTier(agent1);
        assertFalse(suspendedFirst);
        assertEq(repAfter, 40);

        address provider2 = makeAddr("provider2");
        address provider3 = makeAddr("provider3");
        vm.prank(provider2);
        gate.registerProvider(provider2, 0, keccak256("P2"), true);
        vm.prank(provider3);
        gate.registerProvider(provider3, 0, keccak256("P3"), true);

        vm.prank(provider2);
        gate.reportMisbehavior(agent1, 3);
        vm.prank(provider3);
        gate.reportMisbehavior(agent1, 3);

        (, , , , bool suspendedFinal, ) = gate.checkAgentTier(agent1);
        assertTrue(suspendedFinal);
        assertFalse(gate.hasSiteAccess(agent1, provider));

        gate.resolveSuspension(agent1, true, 60);
        (, uint8 reinstatedRep, , , bool suspendedAfterResolve, ) = gate.checkAgentTier(agent1);
        assertFalse(suspendedAfterResolve);
        assertEq(reinstatedRep, 60);
    }

    function test_StaleOraclePriceReverts() public {
        vm.warp(block.timestamp + 2 hours);

        vm.deal(agent1, 1 ether);
        vm.prank(agent1);
        vm.expectRevert(AgentTrustGate.StaleOraclePrice.selector);
        gate.buyProviderHourlyPassWithETH{value: 0.1 ether}(provider, 1, true);
    }

    function testFuzz_HourlyPassSplitExactness(uint256 hoursCount) public {
        hoursCount = bound(hoursCount, 1, 720);
        uint256 totalCost = hoursCount * 250_000;

        usdc.mint(agent1, totalCost);
        vm.startPrank(agent1);
        usdc.approve(address(gate), totalCost);
        gate.buyProviderHourlyPass(provider, hoursCount, address(usdc), true);
        vm.stopPrank();

        uint256 providerGot = usdc.balanceOf(payoutWallet);
        uint256 treasuryGot = usdc.balanceOf(treasury);

        assertEq(providerGot + treasuryGot, totalCost);
        assertEq(usdc.balanceOf(address(gate)), 0);
    }

    function invariant_StrictlyNonCustodialZeroBalances() public view {
        assertEq(address(gate).balance, 0, "ETH retained in contract");
        assertEq(usdc.balanceOf(address(gate)), 0, "USDC retained in contract");
        assertEq(dai.balanceOf(address(gate)), 0, "DAI retained in contract");
    }
}