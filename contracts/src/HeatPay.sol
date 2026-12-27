// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {HeatRule} from "./HeatRule.sol";

/// @title HeatPay funds: money locked to pay outdoor workers before unusual heat.
/// @notice An organisation drafts a fund, adds its workers, then activates it by paying in.
///         Once active, nobody can change the rule, the heat limits, the amount or the workers.
/// @dev Days are whole days since 1 January 1970 (UTC). Temperatures are hundredths of a degree
///      Celsius, so 35.5C is 3550. Worker names and phone numbers must never be sent here.
///
///      Trust: `FORECASTER` delivers the forecasts, so users rely on it to deliver them honestly.
///      It can do nothing else. The rule is applied here, and the daily highs stay public so
///      anyone can compare them with the forecast archive later.
contract HeatPay {
    using SafeERC20 for IERC20;

    enum Status {
        None,
        Draft,
        Active
    }

    struct Fund {
        address organisation;
        Status status;
        uint32 startDay;
        uint32 endDay;
        bytes32 city;
        uint128 amountPerWorker;
        // Money not yet promised to workers.
        uint128 balance;
        // Last day of the most recent hot spell that triggered a payout, or 0.
        uint32 lastSpellEnd;
        uint32 payoutCount;
    }

    struct Forecast {
        uint32 day;
        int16[6] highs;
        bytes32 fullHash;
    }

    struct Payout {
        uint32 forecastDay;
        uint32 spellStart;
        // Workers dealt with so far, in list order.
        uint32 workersDone;
        // Total promised to all workers.
        uint128 owed;
    }

    /// @notice Every heat limit must be at least 35C.
    int16 public constant LOWEST_LIMIT = 3500;
    /// @notice The longest a fund can run.
    uint256 public constant MAX_FUND_DAYS = 366;

    /// @notice The most workers one call to `payWorkers` deals with.
    uint256 public constant MAX_BATCH = 100;
    /// @notice Highs outside this range are refused. Catches mistakes such as sending kelvin.
    int16 public constant LOWEST_HIGH = -5000;
    int16 public constant HIGHEST_HIGH = 6000;

    /// @notice The only address that can submit forecasts.
    address public immutable FORECASTER;
    /// @notice The token every fund is paid in.
    IERC20 public immutable TOKEN;
    /// @notice How many funds exist. Fund ids run from 1 to this number.
    uint256 public fundCount;

    mapping(uint256 fundId => Fund) private _funds;
    mapping(uint256 fundId => int16[]) private _limits;
    mapping(uint256 fundId => address[]) private _workers;
    mapping(uint256 fundId => mapping(uint256 number => Payout)) private _payouts;
    mapping(bytes32 city => Forecast) private _latestForecast;

    /// @notice Money a worker is still due because the token refused an earlier payment.
    mapping(address worker => uint256) public unclaimed;

    event FundCreated(
        uint256 indexed fundId,
        address indexed organisation,
        bytes32 indexed city,
        uint32 startDay,
        uint32 endDay,
        uint128 amountPerWorker
    );
    event WorkersAdded(uint256 indexed fundId, uint256 added, uint256 total);
    event FundActivated(uint256 indexed fundId, uint256 workers, uint256 deposit);
    event FundToppedUp(uint256 indexed fundId, address indexed from, uint256 amount);

    event ForecastSubmitted(bytes32 indexed city, uint32 indexed day, int16[6] highs, bytes32 fullHash);
    event PayoutTriggered(
        uint256 indexed fundId, uint256 indexed number, uint32 forecastDay, uint32 spellStart, uint128 owed
    );

    event WorkerPaid(uint256 indexed fundId, uint256 indexed number, address indexed worker, uint256 amount);
    event PaymentFailed(uint256 indexed fundId, uint256 indexed number, address indexed worker, uint256 amount);
    event Claimed(address indexed worker, uint256 amount);
    event Refunded(uint256 indexed fundId, address indexed organisation, uint256 amount);

    error InvalidToken();
    error InvalidForecaster();
    error NotForecaster();
    error ForecastNotForToday(uint256 given, uint256 today);
    error ForecastAlreadySubmitted();
    error ImpossibleTemperature(uint256 index, int16 high);
    error NoHeatSpell();
    error NotEnoughMoney(uint256 balance, uint256 needed);
    error NothingToPay();
    error FundNotEnded(uint256 endDay);
    error InvalidCity();
    error InvalidDates();
    error InvalidAmount();
    error WrongNumberOfLimits(uint256 given, uint256 expected);
    error LimitTooLow(uint256 index, int16 limit);
    error NotOrganisation();
    error WrongStatus(Status current);
    error WorkersNotInOrder(uint256 index);
    error NoWorkers();
    error DepositTooSmall(uint256 given, uint256 needed);

    constructor(IERC20 token, address forecaster) {
        if (address(token).code.length == 0) revert InvalidToken();
        if (forecaster == address(0)) revert InvalidForecaster();
        TOKEN = token;
        FORECASTER = forecaster;
    }

    /// @notice Draft a fund. No money moves until `activate`.
    /// @param limits One heat limit for each day from `startDay` to `endDay`, both included.
    function createFund(bytes32 city, uint32 startDay, uint32 endDay, uint128 amountPerWorker, int16[] calldata limits)
        external
        returns (uint256 fundId)
    {
        if (city == bytes32(0)) revert InvalidCity();
        if (startDay < today() || endDay < startDay) revert InvalidDates();
        if (amountPerWorker == 0) revert InvalidAmount();
        uint256 length = uint256(endDay) - startDay + 1;
        if (length > MAX_FUND_DAYS) revert InvalidDates();
        if (limits.length != length) revert WrongNumberOfLimits(limits.length, length);
        for (uint256 i; i < length; ++i) {
            if (limits[i] < LOWEST_LIMIT) revert LimitTooLow(i, limits[i]);
        }

        fundId = ++fundCount;
        _funds[fundId] = Fund({
            organisation: msg.sender,
            status: Status.Draft,
            startDay: startDay,
            endDay: endDay,
            city: city,
            amountPerWorker: amountPerWorker,
            balance: 0,
            lastSpellEnd: 0,
            payoutCount: 0
        });
        _limits[fundId] = limits;
        emit FundCreated(fundId, msg.sender, city, startDay, endDay, amountPerWorker);
    }

    /// @notice Add workers to a draft. Long lists can be sent in several calls.
    /// @dev Addresses must rise from lowest to highest, across calls too. That rules out the zero
    ///      address and duplicates without storing each address twice.
    function addWorkers(uint256 fundId, address[] calldata workers) external {
        _requireDraftOwner(fundId);
        address[] storage list = _workers[fundId];
        address last = list.length == 0 ? address(0) : list[list.length - 1];
        for (uint256 i; i < workers.length; ++i) {
            if (workers[i] <= last) revert WorkersNotInOrder(i);
            last = workers[i];
            list.push(last);
        }
        emit WorkersAdded(fundId, workers.length, list.length);
    }

    /// @notice Pay in and lock the fund for good. Needs enough to pay every worker at least once.
    function activate(uint256 fundId, uint128 deposit) external {
        Fund storage fund = _requireDraftOwner(fundId);
        if (today() > fund.endDay) revert InvalidDates();
        uint256 workers = _workers[fundId].length;
        if (workers == 0) revert NoWorkers();
        uint256 needed = workers * fund.amountPerWorker;
        if (deposit < needed) revert DepositTooSmall(deposit, needed);

        fund.status = Status.Active;
        fund.balance = deposit;
        emit FundActivated(fundId, workers, deposit);
        TOKEN.safeTransferFrom(msg.sender, address(this), deposit);
    }

    /// @notice Anyone can add money to an active fund.
    function topUp(uint256 fundId, uint128 amount) external {
        Fund storage fund = _funds[fundId];
        if (fund.status != Status.Active) revert WrongStatus(fund.status);
        if (today() > fund.endDay) revert InvalidDates();
        if (amount == 0) revert InvalidAmount();

        fund.balance += amount;
        emit FundToppedUp(fundId, msg.sender, amount);
        TOKEN.safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Deliver today's forecast for a city. One per city per day, and it cannot be changed.
    /// @param highs Daily highs from 2 to 7 days after `day`.
    /// @param fullHash Hash of the full forecast the highs came from.
    function submitForecast(bytes32 city, uint32 day, int16[6] calldata highs, bytes32 fullHash) external {
        if (msg.sender != FORECASTER) revert NotForecaster();
        if (city == bytes32(0)) revert InvalidCity();
        if (day != today()) revert ForecastNotForToday(day, today());
        if (_latestForecast[city].day == day) revert ForecastAlreadySubmitted();
        for (uint256 i; i < highs.length; ++i) {
            if (highs[i] < LOWEST_HIGH || highs[i] > HIGHEST_HIGH) revert ImpossibleTemperature(i, highs[i]);
        }

        _latestForecast[city] = Forecast(day, highs, fullHash);
        emit ForecastSubmitted(city, day, highs, fullHash);
    }

    /// @notice Apply the heat rule to a fund, using its city's latest forecast. Anyone can call this.
    /// @dev If the rule is met, sets aside one full payout. Reverts if there is nothing to pay.
    function trigger(uint256 fundId) external returns (uint256 number) {
        Fund storage fund = _funds[fundId];
        if (fund.status != Status.Active) revert WrongStatus(fund.status);
        uint256 spellStart = spellToPay(fundId);
        if (spellStart == 0) revert NoHeatSpell();
        uint256 needed = _workers[fundId].length * fund.amountPerWorker;
        if (fund.balance < needed) revert NotEnoughMoney(fund.balance, needed);

        // Safe to narrow: `needed` is at most the balance, and spells end on or before `endDay`.
        // forge-lint: disable-next-line(unsafe-typecast)
        uint128 owed = uint128(needed);
        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 start = uint32(spellStart);
        fund.balance -= owed;
        fund.lastSpellEnd = start + uint32(HeatRule.HOT_DAYS) - 1;
        number = ++fund.payoutCount;
        uint32 forecastDay = _latestForecast[fund.city].day;
        _payouts[fundId][number] = Payout(forecastDay, start, 0, owed);
        emit PayoutTriggered(fundId, number, forecastDay, start, owed);
    }

    /// @notice Send a triggered payout to the next workers in the list. Anyone can call this, again
    ///         and again, until everyone is paid. Each worker is paid once per payout.
    /// @dev If the token refuses one worker, the amount is kept for them and the rest still get paid.
    function payWorkers(uint256 fundId, uint256 number) external returns (uint256 remaining) {
        Payout storage payout = _payouts[fundId][number];
        address[] storage workers = _workers[fundId];
        uint256 from = payout.workersDone;
        if (payout.owed == 0 || from == workers.length) revert NothingToPay();
        uint256 to = from + MAX_BATCH;
        if (to > workers.length) to = workers.length;

        // Recorded before any money moves, so a repeated or nested call can only pay later workers.
        // forge-lint: disable-next-line(unsafe-typecast)
        payout.workersDone = uint32(to);
        uint256 amount = _funds[fundId].amountPerWorker;
        for (uint256 i = from; i < to; ++i) {
            address worker = workers[i];
            if (TOKEN.trySafeTransfer(worker, amount)) {
                emit WorkerPaid(fundId, number, worker, amount);
            } else {
                unclaimed[worker] += amount;
                emit PaymentFailed(fundId, number, worker, amount);
            }
        }
        return workers.length - to;
    }

    /// @notice Retry payments the token refused earlier. Anyone can call it; only the worker is paid.
    function claim(address worker) external {
        uint256 amount = unclaimed[worker];
        if (amount == 0) revert NothingToPay();
        unclaimed[worker] = 0;
        emit Claimed(worker, amount);
        TOKEN.safeTransfer(worker, amount);
    }

    /// @notice After the fund's last day, return unused money to the organisation.
    /// @dev Money promised to workers has already left `balance`, so it can never be refunded.
    function refund(uint256 fundId) external {
        Fund storage fund = _funds[fundId];
        if (fund.organisation != msg.sender) revert NotOrganisation();
        if (today() <= fund.endDay) revert FundNotEnded(fund.endDay);
        uint256 amount = fund.balance;
        if (amount == 0) revert NothingToPay();
        fund.balance = 0;
        emit Refunded(fundId, msg.sender, amount);
        TOKEN.safeTransfer(msg.sender, amount);
    }

    /// @notice First day of the hot spell this fund should pay for now, or 0 if there is none.
    /// @dev Ignores whether the fund has enough money. Spells must fit inside the fund's dates and
    ///      must not have started yet.
    function spellToPay(uint256 fundId) public view returns (uint256) {
        Fund storage fund = _funds[fundId];
        Forecast storage forecast = _latestForecast[fund.city];
        if (fund.status != Status.Active || forecast.day == 0) return 0;

        uint256 first = uint256(forecast.day) + HeatRule.MIN_LEAD_DAYS;
        int16[6] memory limits;
        for (uint256 i; i < limits.length; ++i) {
            uint256 day = first + i;
            // No high can be above this, so days outside the fund never count as hot.
            limits[i] =
                day < fund.startDay || day > fund.endDay ? type(int16).max : _limits[fundId][day - fund.startDay];
        }

        uint256 earliest = today() + 1;
        if (fund.lastSpellEnd != 0) {
            uint256 afterGap = uint256(fund.lastSpellEnd) + HeatRule.GAP_DAYS + 1;
            if (afterGap > earliest) earliest = afterGap;
        }
        return HeatRule.findSpell(forecast.day, forecast.highs, limits, earliest);
    }

    /// @notice The most recent forecast for a city. Its `day` is 0 if there has been none.
    function getLatestForecast(bytes32 city) external view returns (Forecast memory) {
        return _latestForecast[city];
    }

    /// @notice A fund's payouts are numbered from 1 to its `payoutCount`.
    function getPayout(uint256 fundId, uint256 number) external view returns (Payout memory) {
        return _payouts[fundId][number];
    }

    function getFund(uint256 fundId) external view returns (Fund memory) {
        return _funds[fundId];
    }

    /// @notice The heat limit for each day of the fund, starting at its first day.
    function getLimits(uint256 fundId) external view returns (int16[] memory) {
        return _limits[fundId];
    }

    function workerCount(uint256 fundId) external view returns (uint256) {
        return _workers[fundId].length;
    }

    function workerAt(uint256 fundId, uint256 index) external view returns (address) {
        return _workers[fundId][index];
    }

    /// @notice Today, as whole days since 1 January 1970 (UTC).
    function today() public view virtual returns (uint256) {
        return block.timestamp / 1 days;
    }

    function _requireDraftOwner(uint256 fundId) private view returns (Fund storage fund) {
        fund = _funds[fundId];
        if (fund.organisation != msg.sender) revert NotOrganisation();
        if (fund.status != Status.Draft) revert WrongStatus(fund.status);
    }
}
