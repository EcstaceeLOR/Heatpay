// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {HeatPay} from "./HeatPay.sol";

/// @title HeatPay with a calendar that can be set to a past day
/// @notice Only for replaying past events with test money. Everything except the calendar is
///         HeatPay itself, unchanged. In HeatPay the date comes from the network and nobody can
///         change it.
contract ReplayHeatPay is HeatPay {
    uint256 private _day;

    event CalendarSet(uint256 day);

    error NotInThePast(uint256 day);

    constructor(IERC20 token, address forecaster) HeatPay(token, forecaster) {}

    /// @notice Set the calendar. It only takes days that are over, so a replay can never pass for
    ///         something happening now.
    function setToday(uint256 day) external {
        if (msg.sender != FORECASTER) revert NotForecaster();
        if (day == 0 || day >= super.today()) revert NotInThePast(day);
        _day = day;
        emit CalendarSet(day);
    }

    /// @inheritdoc HeatPay
    function today() public view override returns (uint256) {
        return _day;
    }
}
