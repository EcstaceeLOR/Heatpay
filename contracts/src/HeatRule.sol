// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

/// @title The heat rule's fixed numbers, shared by the contracts and their tests.
/// @dev The rule was tested on archived forecasts: see heatwave-test/README.md.
library HeatRule {
    /// @notice Hot days in a row needed to trigger a payout.
    uint256 internal constant HOT_DAYS = 3;
    /// @notice The hot spell must start at least this many days after the forecast date.
    uint256 internal constant MIN_LEAD_DAYS = 2;
    /// @notice The hot spell must start at most this many days after the forecast date.
    uint256 internal constant MAX_LEAD_DAYS = 5;
    /// @notice A new spell must start more than this many days after the last paid spell ended.
    uint256 internal constant GAP_DAYS = 7;

    /// @notice Whether a spell starting on `startDay` is close enough to the forecast date to count.
    function leadAllowed(uint256 forecastDay, uint256 startDay) internal pure returns (bool) {
        return startDay >= forecastDay + MIN_LEAD_DAYS && startDay <= forecastDay + MAX_LEAD_DAYS;
    }
}
