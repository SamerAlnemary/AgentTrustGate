// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Address} from "@openzeppelin/contracts/utils/Address.sol";

/// Minimal interface for optional ERC-8004 agent identity ownership verification.
interface IERC8004Registry {
    /// @notice Executes protocol state transition or read-only query.
    function ownerOf(uint256 agentId) external view returns (address);
}

/// Chainlink decentralized price feed interface for real-time ETH/USD quoting.
interface AggregatorV3Interface {
    /// @notice Executes protocol state transition or read-only query.
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);

    /// @notice Executes protocol state transition or read-only query.

    function decimals() external view returns (uint8);
}

/// @title AgentTrustGate v3.0 (Hardened Institutional Edition)
/// @author Samer Alnemari
/// @notice Non-custodial, autonomous on-chain AI agent identity enhancement, dynamic reputation engine, and multi-asset HTTP 402 access protocol.
/// @dev Strictly non-custodial: zero third-party funds are retained in contract storage.
/// Non-custodial, autonomous on-chain AI agent identity enhancement, dynamic reputation engine,
/// and multi-asset prepaid access-pass protocol on Base Mainnet.
contract AgentTrustGate is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Address for address payable;

    error ZeroAddress();
    error TermsNotAccepted();
    error AgentIsSuspended();
    error RegistryNotConfigured();
    error IdentityAlreadyBound();
    error NotERC8004Owner();
    error InvalidHoursCount();
    error ProviderNotActive();
    error UnsupportedStablecoin();
    error InsufficientEthSent();
    error InvalidTierSelection();
error CannotDowngradeActiveTier();
    error InvalidPlatinumCycle();
    error NotActivePlatinumMaster();
    error ExceedsFleetSeatLimit();
    error InvalidFleetMember();
    error MemberIsSuspended();
    error OnlyActiveProvider();
    error InvalidSeverityLevel();
    error AgentAlreadySuspended();
    error ReportCooldownActive();
    error OracleNotConfigured();
    error InvalidOraclePrice();
    error StaleOraclePrice();
    error InvalidBpsValue();
    error PromoDiscountTooHigh();
    error InvalidPriceBounds();
    error InvalidStalenessWindow();
    error AgentNotSuspended();
    error UnauthorizedTierUpgrade();
    error UnauthorizedReporter();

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
        uint256 lastPaidUsd;
        uint64 lastDuration;
    }

    struct ProviderProfile {
        address payoutWallet;
        uint256 customHourlyPrice;
        bytes32 metadataHash;
        bool active;
        uint256 totalRevenueUsd;
    }

    AggregatorV3Interface public ethUsdPriceFeed;
    IERC8004Registry public erc8004Registry;
    /// @notice Protocol configuration or state storage variable.
    address public treasury;
    /// @notice Protocol configuration or state storage variable.
    bytes32 public termsIpfsHash;
    /// @notice Protocol configuration or state storage variable.
    uint256 public immutable launchTimestamp;
    /// @notice Protocol configuration or state storage variable.
    uint256 public maxOracleStaleness = 3 hours;

    /// @notice Protocol configuration or state storage variable.

    mapping(address => bool) public acceptedStablecoins;
    /// @notice Protocol configuration or state storage variable.
    mapping(address => uint8) public stablecoinDecimals;

    /// @notice Protocol configuration or state storage variable.

    uint256 public defaultHourlyPrice = 250_000;
    /// @notice Protocol configuration or state storage variable.
    uint256 public silverMonthlyPrice = 49_000_000;
    /// @notice Protocol configuration or state storage variable.
    uint256 public silverQuarterlyPrice = 125_000_000;
    /// @notice Protocol configuration or state storage variable.
    uint256 public silverAnnualPrice = 470_000_000;

    /// @notice Protocol configuration or state storage variable.

    uint256 public goldMonthlyPrice = 129_000_000;
    /// @notice Protocol configuration or state storage variable.
    uint256 public goldQuarterlyPrice = 329_000_000;
    /// @notice Protocol configuration or state storage variable.
    uint256 public goldAnnualPrice = 1_238_000_000;

    /// @notice Protocol configuration or state storage variable.

    uint256 public platinumMonthlyPrice = 449_000_000;
    /// @notice Protocol configuration or state storage variable.
    uint256 public platinumAnnualPrice = 4_310_000_000;

    /// @notice Protocol configuration or state storage variable.

    uint16 public silverPromoDiscountBps = 2000;
    /// @notice Protocol configuration or state storage variable.
    uint16 public goldPromoDiscountBps = 1500;
    /// @notice Protocol configuration or state storage variable.
    uint8 public constant MAX_PROMO_CYCLES = 1;

    /// @notice Protocol configuration or state storage variable.

    uint8 public baseFleetSeats = 10;
    /// @notice Protocol configuration or state storage variable.
    uint8 public promoFleetBonusSeats = 2;
    /// @notice Protocol configuration or state storage variable.
    uint256 public constant FLEET_PROMO_WINDOW = 60 days;

    /// @notice Protocol configuration or state storage variable.

    uint16 public providerShareBps = 7000;
    /// @notice Protocol configuration or state storage variable.
    uint16 public constant BPS_DENOMINATOR = 10_000;

    /// @notice Protocol configuration or state storage variable.

    uint256 public constant REPORT_COOLDOWN = 24 hours;
    /// @notice Protocol configuration or state storage variable.
    uint256 public constant REPORT_WINDOW = 7 days;
    /// @notice Protocol configuration or state storage variable.
    uint8 public constant SUSPENSION_THRESHOLD = 3;

    /// @notice Protocol configuration or state storage variable.

    mapping(address => AgentProfile) public agents;
    /// @notice Protocol configuration or state storage variable.
    mapping(address => ProviderProfile) public providers;
    mapping(address => mapping(address => uint64)) public sitePassExpiry;

    /// @notice Protocol configuration or state storage variable.

    mapping(address => address[]) public fleetMembers;
    /// @notice Protocol configuration or state storage variable.
    mapping(address => uint8) public fleetMaxSeats;

    mapping(address => mapping(address => uint256)) public lastReportTime;
    mapping(address => uint256[]) private agentReportTimestamps;
    mapping(address => address[]) private agentReportProviders;
    mapping(address => mapping(address => uint256)) private providerReportCycle;
    /// @notice Protocol configuration or state storage variable.
    mapping(address => uint256) public agentReportCycle;

    event TermsAccepted(address indexed caller, bytes32 indexed termsHash, uint256 timestamp);
    event ProviderRegistered(address indexed provider, address indexed payoutWallet, uint256 customHourlyPrice, bytes32 metadataHash);
    event StablecoinConfigured(address indexed token, bool accepted, uint8 decimals);
    event HourlyPassPurchased(address indexed agent, address indexed provider, address indexed paymentAsset, uint256 amountPaid, uint64 newExpiry);
    event TierPurchased(address indexed agent, Tier indexed tier, BillingCycle cycle, address indexed paymentAsset, uint256 amountPaid, uint64 newExpiry, uint8 newReputation);
    event ERC8004Bound(address indexed agent, uint256 indexed erc8004AgentId, uint8 newReputation);
    event FleetSeatsUpdated(address indexed fleetMaster, uint256 memberCount);
    event MisbehaviorReported(address indexed provider, address indexed agent, uint8 severity, uint8 newReputation);
    event AgentSuspended(address indexed agent, uint256 timestamp);
    event SuspensionResolved(address indexed agent, bool reinstated);
    event ConfigUpdated(string indexed parameter);
    constructor(
        address _primaryStablecoin,
        address _ethUsdPriceFeed,
        address _treasury,
        address _erc8004Registry,
        bytes32 _termsIpfsHash,
        address _initialOwner
    ) Ownable(_initialOwner) {
        if (_primaryStablecoin == address(0) || _treasury == address(0) || _initialOwner == address(0)) {
            revert ZeroAddress();
        }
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

    /// @notice Executes protocol state transition or read-only query.

    function registerProvider(
        address payoutWallet,
        uint256 customHourlyPrice,
        bytes32 metadataHash,
        bool acceptTerms
    ) external whenNotPaused {
        if (!acceptTerms) revert TermsNotAccepted();
        if (payoutWallet == address(0)) revert ZeroAddress();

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

    /// @notice Executes protocol state transition or read-only query.

    function bindERC8004Identity(uint256 erc8004AgentId, bool acceptTerms) external whenNotPaused {
        AgentProfile storage profile = agents[msg.sender];
        if (profile.suspended) revert AgentIsSuspended();
        _enforceTerms(profile, msg.sender, acceptTerms);
        if (address(erc8004Registry) == address(0)) revert RegistryNotConfigured();
        if (profile.erc8004AgentId != 0) revert IdentityAlreadyBound();

        address idOwner = erc8004Registry.ownerOf(erc8004AgentId);
        if (idOwner != msg.sender) revert NotERC8004Owner();

        profile.erc8004AgentId = erc8004AgentId;
        profile.reputation = _capRep(uint16(profile.reputation) + 10);

        emit ERC8004Bound(msg.sender, erc8004AgentId, profile.reputation);
    }

    /// @notice Executes protocol state transition or read-only query.

    function buyProviderHourlyPass(
        address provider,
        uint256 hoursCount,
        address stablecoin,
        bool acceptTerms
    ) external nonReentrant whenNotPaused {
        if (!acceptedStablecoins[stablecoin]) revert UnsupportedStablecoin();
        (uint256 usdTotal, uint64 newExpiry, address payoutWallet) = _prepareHourlyPass(msg.sender, provider, hoursCount, acceptTerms);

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

    /// @notice Executes protocol state transition or read-only query.

    function buyProviderHourlyPassWithETH(
        address provider,
        uint256 hoursCount,
        bool acceptTerms
    ) external payable nonReentrant whenNotPaused {
        (uint256 usdTotal, uint64 newExpiry, address payoutWallet) = _prepareHourlyPass(msg.sender, provider, hoursCount, acceptTerms);

        uint256 ethRequired = quoteUsdInEth(usdTotal);
        if (msg.value < ethRequired) revert InsufficientEthSent();

        uint256 providerCut = (ethRequired * providerShareBps) / BPS_DENOMINATOR;
        uint256 treasuryCut = ethRequired - providerCut;
        uint256 refund = msg.value - ethRequired;

        if (providerCut > 0) {
            payable(payoutWallet).sendValue(providerCut);
        }
        if (treasuryCut > 0) {
            payable(treasury).sendValue(treasuryCut);
        }
        if (refund > 0) {
            payable(msg.sender).sendValue(refund);
        }

        emit HourlyPassPurchased(msg.sender, provider, address(0), ethRequired, newExpiry);
    }

    /// @notice Executes protocol state transition or read-only query.

    function purchaseTier(
        Tier targetTier,
        BillingCycle cycle,
        address stablecoin,
        bool acceptTerms
    ) external nonReentrant whenNotPaused {
        if (!acceptedStablecoins[stablecoin]) revert UnsupportedStablecoin();
        (uint256 usdPrice, uint64 newExpiry, uint8 newRep) = _prepareAndActivateTier(msg.sender, targetTier, cycle, acceptTerms);

        uint256 tokenPrice = _scaleUsdToToken(usdPrice, stablecoinDecimals[stablecoin]);
        if (tokenPrice > 0) IERC20(stablecoin).safeTransferFrom(msg.sender, treasury, tokenPrice);

        emit TierPurchased(msg.sender, targetTier, cycle, stablecoin, tokenPrice, newExpiry, newRep);
    }

    /// @notice Executes protocol state transition or read-only query.

    function purchaseTierWithETH(
        Tier targetTier,
        BillingCycle cycle,
        bool acceptTerms
    ) external payable nonReentrant whenNotPaused {
        (uint256 usdPrice, uint64 newExpiry, uint8 newRep) = _prepareAndActivateTier(msg.sender, targetTier, cycle, acceptTerms);

        uint256 ethRequired = quoteUsdInEth(usdPrice);
        if (msg.value < ethRequired) revert InsufficientEthSent();

        uint256 refund = msg.value - ethRequired;
        if (ethRequired > 0) payable(treasury).sendValue(ethRequired);

        if (refund > 0) {
            payable(msg.sender).sendValue(refund);
        }

        emit TierPurchased(msg.sender, targetTier, cycle, address(0), ethRequired, newExpiry, newRep);
    }

    /// @notice Purchases an hourly provider pass on behalf of a specific beneficiary agent using an accepted stablecoin.
    function buyProviderHourlyPassFor(
        address beneficiaryAgent,
        address provider,
        uint256 hoursCount,
        address stablecoin,
        bool acceptTerms
    ) external nonReentrant whenNotPaused {
        if (!acceptedStablecoins[stablecoin]) revert UnsupportedStablecoin();
        (uint256 usdTotal, uint64 newExpiry, address payoutWallet) = _prepareHourlyPass(beneficiaryAgent, provider, hoursCount, acceptTerms);

        uint256 tokenTotal = _scaleUsdToToken(usdTotal, stablecoinDecimals[stablecoin]);
        uint256 providerCut = (tokenTotal * providerShareBps) / BPS_DENOMINATOR;
        uint256 treasuryCut = tokenTotal - providerCut;

        if (providerCut > 0) IERC20(stablecoin).safeTransferFrom(msg.sender, payoutWallet, providerCut);
        if (treasuryCut > 0) IERC20(stablecoin).safeTransferFrom(msg.sender, treasury, treasuryCut);

        emit HourlyPassPurchased(beneficiaryAgent, provider, stablecoin, tokenTotal, newExpiry);
    }

    /// @notice Purchases an hourly provider pass on behalf of a specific beneficiary agent using Native ETH.
    function buyProviderHourlyPassWithETHFor(
        address beneficiaryAgent,
        address provider,
        uint256 hoursCount,
        bool acceptTerms
    ) external payable nonReentrant whenNotPaused {
        (uint256 usdTotal, uint64 newExpiry, address payoutWallet) = _prepareHourlyPass(beneficiaryAgent, provider, hoursCount, acceptTerms);

        uint256 ethRequired = quoteUsdInEth(usdTotal);
        if (msg.value < ethRequired) revert InsufficientEthSent();

        uint256 providerCut = (ethRequired * providerShareBps) / BPS_DENOMINATOR;
        uint256 treasuryCut = ethRequired - providerCut;
        uint256 refund = msg.value - ethRequired;

        if (providerCut > 0) payable(payoutWallet).sendValue(providerCut);
        if (treasuryCut > 0) payable(treasury).sendValue(treasuryCut);
        if (refund > 0) payable(msg.sender).sendValue(refund);

        emit HourlyPassPurchased(beneficiaryAgent, provider, address(0), ethRequired, newExpiry);
    }

    /// @notice Purchases or renews a global tier on behalf of a specific beneficiary agent using an accepted stablecoin.
    function purchaseTierFor(
        address beneficiaryAgent,
        Tier targetTier,
        BillingCycle cycle,
        address stablecoin,
        bool acceptTerms
    ) external nonReentrant whenNotPaused {
        if (!acceptedStablecoins[stablecoin]) revert UnsupportedStablecoin();
        (uint256 usdPrice, uint64 newExpiry, uint8 newRep) = _prepareAndActivateTier(beneficiaryAgent, targetTier, cycle, acceptTerms);

        uint256 tokenPrice = _scaleUsdToToken(usdPrice, stablecoinDecimals[stablecoin]);
        if (tokenPrice > 0) IERC20(stablecoin).safeTransferFrom(msg.sender, treasury, tokenPrice);

        emit TierPurchased(beneficiaryAgent, targetTier, cycle, stablecoin, tokenPrice, newExpiry, newRep);
    }

    /// @notice Purchases or renews a global tier on behalf of a specific beneficiary agent using Native ETH.
    function purchaseTierWithETHFor(
        address beneficiaryAgent,
        Tier targetTier,
        BillingCycle cycle,
        bool acceptTerms
    ) external payable nonReentrant whenNotPaused {
        (uint256 usdPrice, uint64 newExpiry, uint8 newRep) = _prepareAndActivateTier(beneficiaryAgent, targetTier, cycle, acceptTerms);

        uint256 ethRequired = quoteUsdInEth(usdPrice);
        if (msg.value < ethRequired) revert InsufficientEthSent();

        uint256 refund = msg.value - ethRequired;
        if (ethRequired > 0) payable(treasury).sendValue(ethRequired);
        if (refund > 0) payable(msg.sender).sendValue(refund);

        emit TierPurchased(beneficiaryAgent, targetTier, cycle, address(0), ethRequired, newExpiry, newRep);
    }

    /// @notice Executes protocol state transition or read-only query.
    function setFleetMembers(address[] calldata members) external whenNotPaused {
        AgentProfile storage master = agents[msg.sender];
        if (master.suspended) revert AgentIsSuspended();
        if (master.tier != Tier.Platinum || master.expiry <= uint64(block.timestamp)) {
            revert NotActivePlatinumMaster();
        }
        uint256 newLen = members.length;
        if (newLen > fleetMaxSeats[msg.sender]) revert ExceedsFleetSeatLimit();

        address[] storage existing = fleetMembers[msg.sender];
        uint256 oldLen = existing.length;
        for (uint256 i = 0; i < oldLen; ) {
            address oldMember = existing[i];
            if (agents[oldMember].fleetMaster == msg.sender) {
                agents[oldMember].fleetMaster = address(0);
            }
            unchecked { ++i; }
        }
        delete fleetMembers[msg.sender];

        for (uint256 i = 0; i < newLen; ) {
            address member = members[i];
            if (member == address(0) || member == msg.sender) revert InvalidFleetMember();
            if (agents[member].suspended) revert MemberIsSuspended();
            agents[member].fleetMaster = msg.sender;
            fleetMembers[msg.sender].push(member);
            unchecked { ++i; }
        }

        emit FleetSeatsUpdated(msg.sender, newLen);
    }

    /// @notice Executes protocol state transition or read-only query.

    function reportMisbehavior(address agent, uint8 severity) external whenNotPaused {
        if (!providers[msg.sender].active) revert OnlyActiveProvider();
        if (sitePassExpiry[agent][msg.sender] == 0) revert UnauthorizedReporter();
        if (severity == 0 || severity > 3) revert InvalidSeverityLevel();
        AgentProfile storage profile = agents[agent];
        if (profile.suspended) revert AgentAlreadySuspended();

        uint256 currentCycle = agentReportCycle[agent];
        if (providerReportCycle[msg.sender][agent] == currentCycle) {
            if (block.timestamp < lastReportTime[msg.sender][agent] + REPORT_COOLDOWN) {
                revert ReportCooldownActive();
            }
        }

        lastReportTime[msg.sender][agent] = block.timestamp;
        providerReportCycle[msg.sender][agent] = currentCycle;
        profile.reputation = profile.reputation > 10 ? profile.reputation - 10 : 0;

        uint256[] storage timestamps = agentReportTimestamps[agent];
        address[] storage reporters = agentReportProviders[agent];
        timestamps.push(block.timestamp);
        reporters.push(msg.sender);

        address[] memory uniqueReporters = new address[](SUSPENSION_THRESHOLD);
        uint256 uniqueCount = 0;
        uint256 len = timestamps.length;
        for (uint256 i = len; i > 0; ) {
            if (block.timestamp - timestamps[i - 1] <= REPORT_WINDOW) {
                address rep = reporters[i - 1];
                bool seen = false;
                for (uint256 k = 0; k < uniqueCount; ) {
                    if (uniqueReporters[k] == rep) {
                        seen = true;
                        break;
                    }
                    unchecked { ++k; }
                }
                if (!seen) {
                    uniqueReporters[uniqueCount] = rep;
                    unchecked { ++uniqueCount; }
                    if (uniqueCount >= SUSPENSION_THRESHOLD) {
                        break;
                    }
                }
            } else {
                break;
            }
            unchecked { --i; }
        }

        emit MisbehaviorReported(msg.sender, agent, severity, profile.reputation);

        if (uniqueCount >= SUSPENSION_THRESHOLD) {
            profile.suspended = true;
            profile.tier = Tier.None;
            delete agentReportTimestamps[agent];
            delete agentReportProviders[agent];
            agentReportCycle[agent] += 1;
            emit AgentSuspended(agent, block.timestamp);
        }
    }

    /// @notice Executes protocol state transition or read-only query.

    function quoteUsdInEth(uint256 usdAmount6Dec) public view returns (uint256) {
        if (address(ethUsdPriceFeed) == address(0)) revert OracleNotConfigured();
        (, int256 price, , uint256 updatedAt, ) = ethUsdPriceFeed.latestRoundData();
        if (price <= 0) revert InvalidOraclePrice();
        if (block.timestamp - updatedAt > maxOracleStaleness) revert StaleOraclePrice();
        uint8 oracleDec = ethUsdPriceFeed.decimals();
        return (usdAmount6Dec * 1e18 * (10 ** oracleDec)) / (uint256(price) * 1e6);
    }

    /// @notice Executes protocol state transition or read-only query.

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

    /// @notice Executes protocol state transition or read-only query.

    function hasSiteAccess(address agent, address provider) external view returns (bool) {
        if (agents[agent].suspended) return false;
        (, , , bool globalActive, , ) = checkAgentTier(agent);
        if (globalActive) return true;
        return sitePassExpiry[agent][provider] > uint64(block.timestamp);
    }

    /// @notice Executes protocol state transition or read-only query.

    function previewTierPrice(address agent, Tier targetTier, BillingCycle cycle) external view returns (uint256 usdAmount, uint256 ethAmount) {
        usdAmount = _calculateTierPrice(agents[agent], targetTier, cycle);
        ethAmount = address(ethUsdPriceFeed) != address(0) ? quoteUsdInEth(usdAmount) : 0;
    }
    /// @notice Executes protocol state transition or read-only query.
    function _prepareHourlyPass(address beneficiaryAgent, address provider, uint256 hoursCount, bool acceptTerms)
        internal
        returns (uint256 usdTotal, uint64 newExpiry, address payoutWallet)
    {
        if (hoursCount == 0 || hoursCount > 720) revert InvalidHoursCount();
        ProviderProfile storage prov = providers[provider];
        if (!prov.active) revert ProviderNotActive();

        if (beneficiaryAgent == address(0)) revert ZeroAddress();
        AgentProfile storage profile = agents[beneficiaryAgent];
        if (profile.suspended) revert AgentIsSuspended();
        _enforceTerms(profile, msg.sender, acceptTerms);

        uint256 unitPrice = prov.customHourlyPrice > 0 ? prov.customHourlyPrice : defaultHourlyPrice;
        usdTotal = unitPrice * hoursCount;
        prov.totalRevenueUsd += (usdTotal * providerShareBps) / BPS_DENOMINATOR;
        payoutWallet = prov.payoutWallet;

        uint64 currentExp = sitePassExpiry[beneficiaryAgent][provider];
        uint64 baseTime = currentExp > uint64(block.timestamp) ? currentExp : uint64(block.timestamp);
        newExpiry = baseTime + uint64(hoursCount * 1 hours);
        sitePassExpiry[beneficiaryAgent][provider] = newExpiry;
    }

    /// @notice Executes protocol state transition or read-only query.

    function _prepareAndActivateTier(address beneficiaryAgent, Tier targetTier, BillingCycle cycle, bool acceptTerms)
        internal
        returns (uint256 usdPrice, uint64 newExpiry, uint8 newRep)
    {
        if (beneficiaryAgent == address(0)) revert ZeroAddress();
        if (targetTier != Tier.Silver && targetTier != Tier.Gold && targetTier != Tier.Platinum) revert InvalidTierSelection();
        if (targetTier == Tier.Platinum && cycle != BillingCycle.Monthly && cycle != BillingCycle.Annual) revert InvalidPlatinumCycle();

        AgentProfile storage profile = agents[beneficiaryAgent];
        if (profile.suspended) revert AgentIsSuspended();
        _enforceTerms(profile, msg.sender, acceptTerms);

        _applyLazyDecay(profile);
        bool hasActiveSub = profile.expiry > uint64(block.timestamp) && profile.tier != Tier.None;
        if (hasActiveSub && targetTier < profile.tier) {
            revert CannotDowngradeActiveTier();
        }
        if (hasActiveSub && targetTier > profile.tier && msg.sender != beneficiaryAgent) {
            revert UnauthorizedTierUpgrade();
        }

        uint256 cycleBasePrice = _baseTierPrice(profile, targetTier, cycle);
        usdPrice = _calculateTierPrice(profile, targetTier, cycle);
        uint64 duration = _cycleDuration(cycle);

        if (cycle == BillingCycle.Monthly && (targetTier == Tier.Silver || targetTier == Tier.Gold)) {
            if (profile.monthlyPromoCyclesUsed < MAX_PROMO_CYCLES) profile.monthlyPromoCyclesUsed += 1;
        }

        _updateReputationOnRenewal(profile, cycle);

        uint64 nowTs = uint64(block.timestamp);
        if (hasActiveSub && targetTier > profile.tier) {
            // Upgrading to a higher tier applies prorated credit; any excess credit converts into proportional duration
            uint256 credit = 0;
            if (profile.lastDuration > 0 && profile.lastPaidUsd > 0) {
                uint256 remSec = uint256(profile.expiry - nowTs);
                credit = (profile.lastPaidUsd * remSec) / uint256(profile.lastDuration);
            }
            uint64 grantedDuration = duration;
            uint256 recordedValue = cycleBasePrice;
            if (credit > cycleBasePrice && cycleBasePrice > 0) {
                grantedDuration = uint64((credit * uint256(duration)) / cycleBasePrice);
                if (grantedDuration < duration) grantedDuration = duration;
                recordedValue = credit;
            }
            profile.expiry = nowTs + grantedDuration;
            profile.lastPaidUsd = recordedValue;
            profile.lastDuration = grantedDuration;
        } else if (hasActiveSub) {
            // Extending same tier accumulates remaining value across the extended window
            uint256 remCredit = 0;
            if (profile.lastDuration > 0 && profile.lastPaidUsd > 0) {
                uint256 remSec = uint256(profile.expiry - nowTs);
                remCredit = (profile.lastPaidUsd * remSec) / uint256(profile.lastDuration);
            }
            profile.expiry = profile.expiry + duration;
            profile.lastPaidUsd = remCredit + usdPrice;
            profile.lastDuration = profile.expiry - nowTs;
        } else {
            profile.expiry = nowTs + duration;
            profile.lastPaidUsd = usdPrice;
            profile.lastDuration = duration;
        }
        profile.tier = targetTier;

        if (targetTier == Tier.Platinum) {
            uint8 seats = baseFleetSeats;
            if (block.timestamp <= launchTimestamp + FLEET_PROMO_WINDOW) seats += promoFleetBonusSeats;
            fleetMaxSeats[beneficiaryAgent] = seats;
        }

        return (usdPrice, profile.expiry, profile.reputation);
    }

    /// @notice Executes protocol state transition or read-only query.

    function _scaleUsdToToken(uint256 usd6Dec, uint8 tokenDec) internal pure returns (uint256) {
        if (tokenDec == 6) return usd6Dec;
        if (tokenDec > 6) return usd6Dec * (10 ** (tokenDec - 6));
        return usd6Dec / (10 ** (6 - tokenDec));
    }

    /// @notice Executes protocol state transition or read-only query.

    function _enforceTerms(AgentProfile storage profile, address caller, bool acceptTerms) internal {
        if (!profile.termsAccepted) {
            if (!acceptTerms) revert TermsNotAccepted();
            profile.termsAccepted = true;
            emit TermsAccepted(caller, termsIpfsHash, block.timestamp);
        }
    }

    /// @notice Executes protocol state transition or read-only query.

    function _baseTierPrice(AgentProfile memory profile, Tier targetTier, BillingCycle cycle) internal view returns (uint256) {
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
        revert InvalidTierSelection();
    }

    function _calculateTierPrice(AgentProfile memory profile, Tier targetTier, BillingCycle cycle) internal view returns (uint256) {
        uint256 basePrice = _baseTierPrice(profile, targetTier, cycle);
        uint64 nowTs = uint64(block.timestamp);
        if (profile.expiry > nowTs && profile.tier != Tier.None && targetTier > profile.tier && profile.lastDuration > 0 && profile.lastPaidUsd > 0) {
            uint256 remainingSeconds = uint256(profile.expiry - nowTs);
            uint256 proratedCredit = (profile.lastPaidUsd * remainingSeconds) / uint256(profile.lastDuration);
            return proratedCredit >= basePrice ? 0 : (basePrice - proratedCredit);
        }
        return basePrice;
    }

    /// @notice Executes protocol state transition or read-only query.

    function _cycleDuration(BillingCycle cycle) internal pure returns (uint64) {
        if (cycle == BillingCycle.Monthly) return 30 days;
        if (cycle == BillingCycle.Quarterly) return 90 days;
        return 365 days;
    }

    /// @notice Executes protocol state transition or read-only query.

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

    /// @notice Executes protocol state transition or read-only query.

    function _applyLazyDecay(AgentProfile storage profile) internal {
        if (profile.expiry > 0 && block.timestamp > uint256(profile.expiry) + 15 days) {
            profile.tier = Tier.None;
            profile.streak = 0;
            profile.reputation = profile.reputation / 2;
        }
    }

    /// @notice Executes protocol state transition or read-only query.

    function _computeEffectiveState(AgentProfile memory profile) internal view returns (Tier, uint8, uint64) {
        if (profile.expiry > 0 && block.timestamp > uint256(profile.expiry) + 15 days) {
            return (Tier.None, profile.reputation / 2, profile.expiry);
        }
        return (profile.tier, profile.reputation, profile.expiry);
    }

    /// @notice Executes protocol state transition or read-only query.

    function _capRep(uint256 val) internal pure returns (uint8) {
        return val > 100 ? 100 : uint8(val);
    }

    /// @notice Executes protocol state transition or read-only query.

    function setStablecoin(address token, bool accepted) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        uint8 dec = accepted ? IERC20Metadata(token).decimals() : 0;
        acceptedStablecoins[token] = accepted;
        if (accepted) stablecoinDecimals[token] = dec;
        emit StablecoinConfigured(token, accepted, dec);
    }

    /// @notice Executes protocol state transition or read-only query.

    function updatePricing(uint256 _hourly, uint256 _sM, uint256 _sQ, uint256 _sA, uint256 _gM, uint256 _gQ, uint256 _gA, uint256 _pM, uint256 _pA) external onlyOwner {
        if (_hourly == 0 || _sM == 0 || _sQ == 0 || _sA == 0 || _gM == 0 || _gQ == 0 || _gA == 0 || _pM == 0 || _pA == 0) revert InvalidPriceBounds();
        if (_hourly > 10_000_000 || _pA > 100_000_000_000) revert InvalidPriceBounds();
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

    /// @notice Executes protocol state transition or read-only query.

    function updateSplitsAndPromos(uint16 _providerBps, uint16 _sPromoBps, uint16 _gPromoBps) external onlyOwner {
        if (_providerBps > BPS_DENOMINATOR) revert InvalidBpsValue();
        if (_sPromoBps > 5000 || _gPromoBps > 5000) revert PromoDiscountTooHigh();
        providerShareBps = _providerBps;
        silverPromoDiscountBps = _sPromoBps;
        goldPromoDiscountBps = _gPromoBps;
        emit ConfigUpdated("SplitsAndPromos");
    }

    /// @notice Executes protocol state transition or read-only query.

    function updateInfrastructure(address _treasury, address _ethFeed, uint256 _staleness, address _erc8004, bytes32 _termsHash) external onlyOwner {
        if (_treasury == address(0)) revert ZeroAddress();
        if (_staleness < 5 minutes || _staleness > 24 hours) revert InvalidStalenessWindow();
        treasury = _treasury;
        ethUsdPriceFeed = AggregatorV3Interface(_ethFeed);
        maxOracleStaleness = _staleness;
        erc8004Registry = IERC8004Registry(_erc8004);
        termsIpfsHash = _termsHash;
        emit ConfigUpdated("Infrastructure");
    }

    /// @notice Executes protocol state transition or read-only query.

    function resolveSuspension(address agent, bool reinstate, uint8 restoredRep) external onlyOwner {
        AgentProfile storage profile = agents[agent];
        if (!profile.suspended) revert AgentNotSuspended();
        if (reinstate) {
            profile.suspended = false;
            profile.reputation = _capRep(restoredRep);
        }
        emit SuspensionResolved(agent, reinstate);
    }

    /// @notice Executes protocol state transition or read-only query.

    function pause() external onlyOwner { _pause(); }
    /// @notice Executes protocol state transition or read-only query.
    function unpause() external onlyOwner { _unpause(); }
}