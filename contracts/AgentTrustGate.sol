// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

interface IERC8004Registry {
    function ownerOf(uint256 agentId) external view returns (address);
}

interface AggregatorV3Interface {
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
    function decimals() external view returns (uint8);
}

/**
 * @title AgentTrustGate v2.0 (Sovereign Multi-Asset Edition)
 * @notice Non-custodial, autonomous on-chain AI agent identity enhancement,
 *         dynamic reputation engine, and prepaid access-pass protocol supporting
 *         Native ETH (via Chainlink) and multiple decentralized/centralized stablecoins.
 */
contract AgentTrustGate is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Tier {
        None,
        Silver,
        Gold,
        Platinum
    }

    enum BillingCycle {
        Monthly,
        Quarterly,
        Annual
    }

    struct AgentProfile {
        Tier tier;
        uint8 reputation;
        uint64 expiry;
        uint32 streak;
        uint8 monthlyPromoCyclesUsed;
        bool suspended;
        bool termsAccepted;
        uint256 erc8004AgentId;
        address fleetMaster;
    }

    struct ProviderProfile {
        address payoutWallet;
        uint256 customHourlyPrice;      // USD 6-decimal base (0 => defaultHourlyPrice)
        bytes32 metadataHash;
        bool active;
        uint256 totalRevenueUsd;
    }

    AggregatorV3Interface public ethUsdPriceFeed;
    IERC8004Registry public erc8004Registry;
    address public treasury;
    bytes32 public termsIpfsHash;
    uint256 public immutable launchTimestamp;
    uint256 public maxOracleStaleness = 3 hours;

    // Multi-stablecoin support (e.g., USDC 6 decimals, DAI/USDS 18 decimals)
    mapping(address => bool) public acceptedStablecoins;
    mapping(address => uint8) public stablecoinDecimals;

    // Institutional Ceiling Pricing (USD 6-decimal base, 1_000_000 = $1.00)
    uint256 public defaultHourlyPrice = 250_000;          // $0.25
    uint256 public silverMonthlyPrice = 49_000_000;       // $49.00
    uint256 public silverQuarterlyPrice = 125_000_000;    // $125.00
    uint256 public silverAnnualPrice = 470_000_000;       // $470.00

    uint256 public goldMonthlyPrice = 129_000_000;        // $129.00
    uint256 public goldQuarterlyPrice = 329_000_000;      // $329.00
    uint256 public goldAnnualPrice = 1_238_000_000;       // $1,238.00

    uint256 public platinumMonthlyPrice = 449_000_000;    // $449.00
    uint256 public platinumAnnualPrice = 4_310_000_000;   // $4,310.00

    // Early-adopter 1-cycle launch incentives
    uint16 public silverPromoDiscountBps = 2000;          // 20% off first monthly cycle only
    uint16 public goldPromoDiscountBps = 1500;            // 15% off first monthly cycle only
    uint8 public constant MAX_PROMO_CYCLES = 1;

    uint8 public baseFleetSeats = 10;
    uint8 public promoFleetBonusSeats = 2;                // 12 seats during first 60 days
    uint256 public constant FLEET_PROMO_WINDOW = 60 days;

    // Revenue split for provider-scoped hourly passes (70% provider / 30% treasury)
    uint16 public providerShareBps = 7000;
    uint16 public constant BPS_DENOMINATOR = 10_000;

    uint256 public constant REPORT_COOLDOWN = 24 hours;
    uint256 public constant REPORT_WINDOW = 7 days;
    uint8 public constant SUSPENSION_THRESHOLD = 3;

    mapping(address => AgentProfile) public agents;
    mapping(address => ProviderProfile) public providers;
    mapping(address => mapping(address => uint64)) public sitePassExpiry;

    mapping(address => address[]) public fleetMembers;
    mapping(address => uint8) public fleetMaxSeats;

    mapping(address => mapping(address => uint256)) public lastReportTime;
    mapping(address => uint256[]) private agentReportTimestamps;
    mapping(address => mapping(address => uint256)) private providerReportCycle;
    mapping(address => uint256) public agentReportCycle;

    event TermsAccepted(address indexed caller, bytes32 indexed termsHash, uint256 timestamp);
    event StablecoinConfigured(address indexed token, bool accepted, uint8 decimals);
    event ProviderRegistered(address indexed provider, address indexed payoutWallet, uint256 customHourlyPrice, bytes32 metadataHash);
    event HourlyPassPurchased(address indexed agent, address indexed provider, address indexed paymentAsset, uint256 amountPaid, uint64 newExpiry);
    event TierPurchased(address indexed agent, Tier indexed tier, BillingCycle cycle, address indexed paymentAsset, uint256 amountPaid, uint64 newExpiry, uint8 newReputation);
    event ERC8004Bound(address indexed agent, uint256 indexed erc8004AgentId, uint8 newReputation);
    event FleetSeatsUpdated(address indexed fleetMaster, uint256 memberCount);
    event MisbehaviorReported(address indexed provider, address indexed agent, uint8 severity, uint8 newReputation);
    event AgentSuspended(address indexed agent, uint256 timestamp);
    event SuspensionResolved(address indexed agent, bool reinstated);
    event ConfigUpdated(string parameter);

    constructor(
        address _primaryStablecoin,
        address _ethUsdPriceFeed,
        address _treasury,
        address _erc8004Registry,
        bytes32 _termsIpfsHash,
        address _initialOwner
    ) Ownable(_initialOwner) {
        require(_primaryStablecoin != address(0) && _treasury != address(0), "ZeroAddress");
        treasury = _treasury;
        ethUsdPriceFeed = AggregatorV3Interface(_ethUsdPriceFeed);
        erc8004Registry = IERC8004Registry(_erc8004Registry);
        termsIpfsHash = _termsIpfsHash;
        launchTimestamp = block.timestamp;

        uint8 dec = IERC20Metadata(_primaryStablecoin).decimals();
        acceptedStablecoins[_primaryStablecoin] = true;
        stablecoinDecimals[_primaryStablecoin] = dec;
        emit StablecoinConfigured(_primaryStablecoin, true, dec);
    }
    function registerProvider(
        address payoutWallet,
        uint256 customHourlyPrice,
        bytes32 metadataHash,
        bool acceptTerms
    ) external whenNotPaused {
        require(acceptTerms, "TermsNotAccepted");
        require(payoutWallet != address(0), "ZeroPayoutWallet");

        providers[msg.sender] = ProviderProfile({
            payoutWallet: payoutWallet,
            customHourlyPrice: customHourlyPrice,
            metadataHash: metadataHash,
            active: true,
            totalRevenueUsd: providers[msg.sender].totalRevenueUsd
        });

        emit TermsAccepted(msg.sender, termsIpfsHash, block.timestamp);
        emit ProviderRegistered(msg.sender, payoutWallet, customHourlyPrice, metadataHash);
    }

    function bindERC8004Identity(uint256 erc8004AgentId, bool acceptTerms) external whenNotPaused {
        AgentProfile storage profile = agents[msg.sender];
        require(!profile.suspended, "AgentSuspended");
        _enforceTerms(profile, msg.sender, acceptTerms);
        require(address(erc8004Registry) != address(0), "RegistryNotSet");
        require(profile.erc8004AgentId == 0, "AlreadyBound");

        address idOwner = erc8004Registry.ownerOf(erc8004AgentId);
        require(idOwner == msg.sender, "NotERC8004Owner");

        profile.erc8004AgentId = erc8004AgentId;
        profile.reputation = _capRep(uint16(profile.reputation) + 10);

        emit ERC8004Bound(msg.sender, erc8004AgentId, profile.reputation);
    }

    // =========================================================================
    // HOURLY PASSES (STABLECOINS OR NATIVE ETH)
    // =========================================================================

    function buyProviderHourlyPass(
        address provider,
        uint256 hoursCount,
        address stablecoin,
        bool acceptTerms
    ) external nonReentrant whenNotPaused {
        require(acceptedStablecoins[stablecoin], "UnsupportedStablecoin");
        (uint256 usdTotal, uint64 newExpiry, address payoutWallet) = _prepareHourlyPass(provider, hoursCount, acceptTerms);

        uint256 tokenTotal = _scaleUsdToToken(usdTotal, stablecoinDecimals[stablecoin]);
        uint256 providerCut = (tokenTotal * providerShareBps) / BPS_DENOMINATOR;
        uint256 treasuryCut = tokenTotal - providerCut;

        if (providerCut > 0) {
            IERC20(stablecoin).safeTransferFrom(msg.sender, payoutWallet, providerCut);
        }
        if (treasuryCut > 0) {
            IERC20(stablecoin).safeTransferFrom(msg.sender, treasury, treasuryCut);
        }

        emit HourlyPassPurchased(msg.sender, provider, stablecoin, tokenTotal, newExpiry);
    }

    function buyProviderHourlyPassWithETH(
        address provider,
        uint256 hoursCount,
        bool acceptTerms
    ) external payable nonReentrant whenNotPaused {
        (uint256 usdTotal, uint64 newExpiry, address payoutWallet) = _prepareHourlyPass(provider, hoursCount, acceptTerms);

        uint256 ethRequired = quoteUsdInEth(usdTotal);
        require(msg.value >= ethRequired, "InsufficientETH");

        uint256 providerCut = (ethRequired * providerShareBps) / BPS_DENOMINATOR;
        uint256 treasuryCut = ethRequired - providerCut;

        if (providerCut > 0) {
            (bool s1, ) = payable(payoutWallet).call{value: providerCut}("");
            require(s1, "ProviderETHTransferFailed");
        }
        if (treasuryCut > 0) {
            (bool s2, ) = payable(treasury).call{value: treasuryCut}("");
            require(s2, "TreasuryETHTransferFailed");
        }

        uint256 refund = msg.value - ethRequired;
        if (refund > 0) {
            (bool s3, ) = payable(msg.sender).call{value: refund}("");
            require(s3, "ETHRefundFailed");
        }

        emit HourlyPassPurchased(msg.sender, provider, address(0), ethRequired, newExpiry);
    }

    // =========================================================================
    // GLOBAL TIERS (STABLECOINS OR NATIVE ETH)
    // =========================================================================

    function purchaseTier(
        Tier targetTier,
        BillingCycle cycle,
        address stablecoin,
        bool acceptTerms
    ) external nonReentrant whenNotPaused {
        require(acceptedStablecoins[stablecoin], "UnsupportedStablecoin");
        (uint256 usdPrice, uint64 newExpiry, uint8 newRep) = _prepareAndActivateTier(targetTier, cycle, acceptTerms);

        uint256 tokenPrice = _scaleUsdToToken(usdPrice, stablecoinDecimals[stablecoin]);
        IERC20(stablecoin).safeTransferFrom(msg.sender, treasury, tokenPrice);

        emit TierPurchased(msg.sender, targetTier, cycle, stablecoin, tokenPrice, newExpiry, newRep);
    }

    function purchaseTierWithETH(
        Tier targetTier,
        BillingCycle cycle,
        bool acceptTerms
    ) external payable nonReentrant whenNotPaused {
        (uint256 usdPrice, uint64 newExpiry, uint8 newRep) = _prepareAndActivateTier(targetTier, cycle, acceptTerms);

        uint256 ethRequired = quoteUsdInEth(usdPrice);
        require(msg.value >= ethRequired, "InsufficientETH");

        (bool sent, ) = payable(treasury).call{value: ethRequired}("");
        require(sent, "TreasuryETHTransferFailed");

        uint256 refund = msg.value - ethRequired;
        if (refund > 0) {
            (bool sRef, ) = payable(msg.sender).call{value: refund}("");
            require(sRef, "ETHRefundFailed");
        }

        emit TierPurchased(msg.sender, targetTier, cycle, address(0), ethRequired, newExpiry, newRep);
    }
    function setFleetMembers(address[] calldata members) external whenNotPaused {
        AgentProfile storage master = agents[msg.sender];
        require(!master.suspended, "AgentSuspended");
        require(master.tier == Tier.Platinum && master.expiry > uint64(block.timestamp), "NotActivePlatinum");
        require(members.length <= fleetMaxSeats[msg.sender], "ExceedsFleetSeats");

        address[] storage existing = fleetMembers[msg.sender];
        for (uint256 i = 0; i < existing.length; i++) {
            if (agents[existing[i]].fleetMaster == msg.sender) {
                agents[existing[i]].fleetMaster = address(0);
            }
        }
        delete fleetMembers[msg.sender];

        for (uint256 i = 0; i < members.length; i++) {
            address member = members[i];
            require(member != address(0) && member != msg.sender, "InvalidMember");
            require(!agents[member].suspended, "MemberSuspended");
            agents[member].fleetMaster = msg.sender;
            fleetMembers[msg.sender].push(member);
        }

        emit FleetSeatsUpdated(msg.sender, members.length);
    }

    function reportMisbehavior(address agent, uint8 severity) external whenNotPaused {
        require(providers[msg.sender].active, "OnlyActiveProvider");
        require(severity >= 1 && severity <= 3, "InvalidSeverity");
        AgentProfile storage profile = agents[agent];
        require(!profile.suspended, "AlreadySuspended");

        uint256 currentCycle = agentReportCycle[agent];
        if (providerReportCycle[msg.sender][agent] == currentCycle) {
            require(block.timestamp >= lastReportTime[msg.sender][agent] + REPORT_COOLDOWN, "ReportCooldown");
        }

        lastReportTime[msg.sender][agent] = block.timestamp;
        providerReportCycle[msg.sender][agent] = currentCycle;
        profile.reputation = profile.reputation > 10 ? profile.reputation - 10 : 0;

        uint256[] storage timestamps = agentReportTimestamps[agent];
        timestamps.push(block.timestamp);

        uint256 recentCount = 0;
        for (uint256 i = timestamps.length; i > 0; i--) {
            if (block.timestamp - timestamps[i - 1] <= REPORT_WINDOW) {
                recentCount++;
            } else {
                break;
            }
        }

        emit MisbehaviorReported(msg.sender, agent, severity, profile.reputation);

        if (recentCount >= SUSPENSION_THRESHOLD) {
            profile.suspended = true;
            profile.tier = Tier.None;
            profile.expiry = 0;
            profile.streak = 0;
            profile.reputation = 0;
            delete agentReportTimestamps[agent];
            agentReportCycle[agent] = currentCycle + 1;
            emit AgentSuspended(agent, block.timestamp);
        }
    }

    function quoteUsdInEth(uint256 usdAmount6Dec) public view returns (uint256) {
        require(address(ethUsdPriceFeed) != address(0), "EthOracleNotSet");
        (, int256 price, , uint256 updatedAt, ) = ethUsdPriceFeed.latestRoundData();
        require(price > 0, "InvalidOraclePrice");
        require(block.timestamp - updatedAt <= maxOracleStaleness, "StaleOraclePrice");
        uint8 oracleDec = ethUsdPriceFeed.decimals();
        return (usdAmount6Dec * 1e18 * (10 ** oracleDec)) / (uint256(price) * 1e6);
    }

    function checkAgentTier(address agent)
        public
        view
        returns (Tier effectiveTier, uint8 effectiveReputation, uint64 effectiveExpiry, bool active, bool suspended, uint256 erc8004AgentId)
    {
        AgentProfile memory profile = agents[agent];
        if (profile.fleetMaster != address(0) && !profile.suspended) {
            AgentProfile memory master = agents[profile.fleetMaster];
            if (!master.suspended && master.tier == Tier.Platinum && master.expiry > uint64(block.timestamp)) {
                uint8 fleetRep = master.reputation > profile.reputation ? master.reputation : profile.reputation;
                return (Tier.Platinum, fleetRep, master.expiry, true, false, profile.erc8004AgentId);
            }
        }
        (effectiveTier, effectiveReputation, effectiveExpiry) = _computeEffectiveState(profile);
        active = (!profile.suspended && effectiveTier != Tier.None && effectiveExpiry > uint64(block.timestamp));
        return (effectiveTier, effectiveReputation, effectiveExpiry, active, profile.suspended, profile.erc8004AgentId);
    }

    function hasSiteAccess(address agent, address provider) external view returns (bool) {
        if (agents[agent].suspended) return false;
        (, , , bool globalActive, , ) = checkAgentTier(agent);
        if (globalActive) return true;
        return sitePassExpiry[agent][provider] > uint64(block.timestamp);
    }

    function previewTierPrice(address agent, Tier targetTier, BillingCycle cycle) external view returns (uint256 usdAmount, uint256 ethAmount) {
        usdAmount = _calculateTierPrice(agents[agent], targetTier, cycle);
        ethAmount = address(ethUsdPriceFeed) != address(0) ? quoteUsdInEth(usdAmount) : 0;
    }
    function _prepareHourlyPass(address provider, uint256 hoursCount, bool acceptTerms)
        internal
        returns (uint256 usdTotal, uint64 newExpiry, address payoutWallet)
    {
        require(hoursCount > 0 && hoursCount <= 720, "InvalidHours");
        ProviderProfile storage prov = providers[provider];
        require(prov.active, "ProviderInactive");

        AgentProfile storage profile = agents[msg.sender];
        require(!profile.suspended, "AgentSuspended");
        _enforceTerms(profile, msg.sender, acceptTerms);

        uint256 unitPrice = prov.customHourlyPrice > 0 ? prov.customHourlyPrice : defaultHourlyPrice;
        usdTotal = unitPrice * hoursCount;
        prov.totalRevenueUsd += (usdTotal * providerShareBps) / BPS_DENOMINATOR;
        payoutWallet = prov.payoutWallet;

        uint64 currentExp = sitePassExpiry[msg.sender][provider];
        uint64 baseTime = currentExp > uint64(block.timestamp) ? currentExp : uint64(block.timestamp);
        newExpiry = baseTime + uint64(hoursCount * 1 hours);
        sitePassExpiry[msg.sender][provider] = newExpiry;
    }

    function _prepareAndActivateTier(Tier targetTier, BillingCycle cycle, bool acceptTerms)
        internal
        returns (uint256 usdPrice, uint64 newExpiry, uint8 newRep)
    {
        require(targetTier == Tier.Silver || targetTier == Tier.Gold || targetTier == Tier.Platinum, "InvalidTier");
        if (targetTier == Tier.Platinum) {
            require(cycle == BillingCycle.Monthly || cycle == BillingCycle.Annual, "InvalidPlatinumCycle");
        }

        AgentProfile storage profile = agents[msg.sender];
        require(!profile.suspended, "AgentSuspended");
        _enforceTerms(profile, msg.sender, acceptTerms);

        _applyLazyDecay(profile);
        usdPrice = _calculateTierPrice(profile, targetTier, cycle);
        uint64 duration = _cycleDuration(cycle);

        if (cycle == BillingCycle.Monthly && (targetTier == Tier.Silver || targetTier == Tier.Gold)) {
            if (profile.monthlyPromoCyclesUsed < MAX_PROMO_CYCLES) {
                profile.monthlyPromoCyclesUsed += 1;
            }
        }

        _updateReputationOnRenewal(profile, cycle);

        uint64 baseTime = profile.expiry > uint64(block.timestamp) ? profile.expiry : uint64(block.timestamp);
        profile.expiry = baseTime + duration;
        profile.tier = targetTier;

        if (targetTier == Tier.Platinum) {
            uint8 seats = baseFleetSeats;
            if (block.timestamp <= launchTimestamp + FLEET_PROMO_WINDOW) {
                seats += promoFleetBonusSeats;
            }
            fleetMaxSeats[msg.sender] = seats;
        }

        return (usdPrice, profile.expiry, profile.reputation);
    }

    function _scaleUsdToToken(uint256 usd6Dec, uint8 tokenDec) internal pure returns (uint256) {
        if (tokenDec == 6) return usd6Dec;
        if (tokenDec > 6) return usd6Dec * (10 ** (tokenDec - 6));
        return usd6Dec / (10 ** (6 - tokenDec));
    }

    function _enforceTerms(AgentProfile storage profile, address caller, bool acceptTerms) internal {
        if (!profile.termsAccepted) {
            require(acceptTerms, "TermsNotAccepted");
            profile.termsAccepted = true;
            emit TermsAccepted(caller, termsIpfsHash, block.timestamp);
        }
    }

    function _calculateTierPrice(AgentProfile memory profile, Tier targetTier, BillingCycle cycle) internal view returns (uint256) {
        if (targetTier == Tier.Silver) {
            if (cycle == BillingCycle.Monthly) {
                return profile.monthlyPromoCyclesUsed < MAX_PROMO_CYCLES
                    ? (silverMonthlyPrice * (BPS_DENOMINATOR - silverPromoDiscountBps)) / BPS_DENOMINATOR
                    : silverMonthlyPrice;
            }
            return cycle == BillingCycle.Quarterly ? silverQuarterlyPrice : silverAnnualPrice;
        }
        if (targetTier == Tier.Gold) {
            if (cycle == BillingCycle.Monthly) {
                return profile.monthlyPromoCyclesUsed < MAX_PROMO_CYCLES
                    ? (goldMonthlyPrice * (BPS_DENOMINATOR - goldPromoDiscountBps)) / BPS_DENOMINATOR
                    : goldMonthlyPrice;
            }
            return cycle == BillingCycle.Quarterly ? goldQuarterlyPrice : goldAnnualPrice;
        }
        if (targetTier == Tier.Platinum) {
            return cycle == BillingCycle.Monthly ? platinumMonthlyPrice : platinumAnnualPrice;
        }
        revert("InvalidTier");
    }

    function _cycleDuration(BillingCycle cycle) internal pure returns (uint64) {
        if (cycle == BillingCycle.Monthly) return 30 days;
        if (cycle == BillingCycle.Quarterly) return 90 days;
        return 365 days;
    }

    function _updateReputationOnRenewal(AgentProfile storage profile, BillingCycle cycle) internal {
        uint256 rep = profile.reputation;
        if (profile.expiry == 0) {
            rep = 50;
            profile.streak = 1;
        } else if (profile.expiry >= uint64(block.timestamp)) {
            uint256 remaining = profile.expiry - block.timestamp;
            rep += remaining >= 48 hours ? 5 : 2;
            profile.streak += 1;
        } else {
            uint256 overdue = block.timestamp - profile.expiry;
            if (overdue <= 3 days) {
                rep = rep > 5 ? rep - 5 : 0;
            } else if (overdue <= 14 days) {
                rep = rep > 15 ? rep - 15 : 0;
                profile.streak = 0;
            } else {
                profile.streak = 1;
            }
        }
        if (cycle == BillingCycle.Quarterly) rep += 10;
        else if (cycle == BillingCycle.Annual) rep += 25;
        profile.reputation = _capRep(rep);
    }

    function _applyLazyDecay(AgentProfile storage profile) internal {
        if (profile.expiry > 0 && block.timestamp > uint256(profile.expiry) + 15 days) {
            profile.tier = Tier.None;
            profile.streak = 0;
            profile.reputation = profile.reputation / 2;
        }
    }

    function _computeEffectiveState(AgentProfile memory profile) internal view returns (Tier, uint8, uint64) {
        if (profile.expiry > 0 && block.timestamp > uint256(profile.expiry) + 15 days) {
            return (Tier.None, profile.reputation / 2, profile.expiry);
        }
        return (profile.tier, profile.reputation, profile.expiry);
    }

    function _capRep(uint256 val) internal pure returns (uint8) {
        return val > 100 ? 100 : uint8(val);
    }

    function setStablecoin(address token, bool accepted) external onlyOwner {
        require(token != address(0), "ZeroAddress");
        uint8 dec = accepted ? IERC20Metadata(token).decimals() : 0;
        acceptedStablecoins[token] = accepted;
        if (accepted) {
            stablecoinDecimals[token] = dec;
        }
        emit StablecoinConfigured(token, accepted, dec);
    }

    function updatePricing(uint256 _hourly, uint256 _sM, uint256 _sQ, uint256 _sA, uint256 _gM, uint256 _gQ, uint256 _gA, uint256 _pM, uint256 _pA) external onlyOwner {
        defaultHourlyPrice = _hourly;
        silverMonthlyPrice = _sM;
        silverQuarterlyPrice = _sQ;
        silverAnnualPrice = _sA;
        goldMonthlyPrice = _gM;
        goldQuarterlyPrice = _gQ;
        goldAnnualPrice = _gA;
        platinumMonthlyPrice = _pM;
        platinumAnnualPrice = _pA;
        emit ConfigUpdated("Pricing");
    }

    function updateSplitsAndPromos(uint16 _providerBps, uint16 _sPromoBps, uint16 _gPromoBps) external onlyOwner {
        require(_providerBps <= BPS_DENOMINATOR && _sPromoBps <= 5000 && _gPromoBps <= 5000, "InvalidBps");
        providerShareBps = _providerBps;
        silverPromoDiscountBps = _sPromoBps;
        goldPromoDiscountBps = _gPromoBps;
        emit ConfigUpdated("SplitsAndPromos");
    }

    function updateInfrastructure(address _treasury, address _ethFeed, uint256 _staleness, address _erc8004, bytes32 _termsHash) external onlyOwner {
        require(_treasury != address(0), "ZeroTreasury");
        treasury = _treasury;
        ethUsdPriceFeed = AggregatorV3Interface(_ethFeed);
        maxOracleStaleness = _staleness;
        erc8004Registry = IERC8004Registry(_erc8004);
        termsIpfsHash = _termsHash;
        emit ConfigUpdated("Infrastructure");
    }

    function resolveSuspension(address agent, bool reinstate, uint8 restoredRep) external onlyOwner {
        AgentProfile storage profile = agents[agent];
        require(profile.suspended, "NotSuspended");
        if (reinstate) {
            profile.suspended = false;
            profile.reputation = _capRep(restoredRep);
        }
        emit SuspensionResolved(agent, reinstate);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }
}