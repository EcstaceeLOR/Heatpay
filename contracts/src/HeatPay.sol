// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title HeatPay funds: money locked to pay outdoor workers before unusual heat.
/// @notice An organisation drafts a fund, adds its workers, then activates it by paying in.
///         Once active, nobody can change the rule, the heat limits, the amount or the workers.
/// @dev Days are whole days since 1 January 1970 (UTC). Temperatures are hundredths of a degree
///      Celsius, so 35.5C is 3550. Worker names and phone numbers must never be sent here.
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
        uint128 balance;
    }

    /// @notice Every heat limit must be at least 35C.
    int16 public constant LOWEST_LIMIT = 3500;
    /// @notice The longest a fund can run.
    uint256 public constant MAX_FUND_DAYS = 366;

    /// @notice The token every fund is paid in.
    IERC20 public immutable TOKEN;
    /// @notice How many funds exist. Fund ids run from 1 to this number.
    uint256 public fundCount;

    mapping(uint256 fundId => Fund) private _funds;
    mapping(uint256 fundId => int16[]) private _limits;
    mapping(uint256 fundId => address[]) private _workers;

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

    error InvalidToken();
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

    constructor(IERC20 token) {
        if (address(token).code.length == 0) revert InvalidToken();
        TOKEN = token;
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
        _funds[fundId] = Fund(msg.sender, Status.Draft, startDay, endDay, city, amountPerWorker, 0);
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
    function today() public view returns (uint256) {
        return block.timestamp / 1 days;
    }

    function _requireDraftOwner(uint256 fundId) private view returns (Fund storage fund) {
        fund = _funds[fundId];
        if (fund.organisation != msg.sender) revert NotOrganisation();
        if (fund.status != Status.Draft) revert WrongStatus(fund.status);
    }
}
