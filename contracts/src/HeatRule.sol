// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

/// @title The heat rule: 3 days in a row above the limit, starting 2 to 5 days ahead.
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
    /// @notice Daily highs the rule needs: from 2 to 7 days after the forecast date.
    uint256 internal constant FORECAST_DAYS = MAX_LEAD_DAYS - MIN_LEAD_DAYS + HOT_DAYS;

    /// @notice Find the first hot spell that starts on or after `earliestStart`.
    /// @param forecastDay The date of the forecast.
    /// @param highs Forecast daily highs. The first is for `forecastDay + MIN_LEAD_DAYS`.
    /// @param limits The heat limit for each of the same days. A day is hot only when above it.
    /// @return startDay The first day of the spell, or 0 if there is none.
    function findSpell(
        uint256 forecastDay,
        int16[FORECAST_DAYS] memory highs,
        int16[FORECAST_DAYS] memory limits,
        uint256 earliestStart
    ) internal pure returns (uint256 startDay) {
        uint256 hotInARow;
        for (uint256 i; i < FORECAST_DAYS; ++i) {
            uint256 day = forecastDay + MIN_LEAD_DAYS + i;
            // Days before `earliestStart` cannot be part of a new spell.
            hotInARow = day >= earliestStart && highs[i] > limits[i] ? hotInARow + 1 : 0;
            if (hotInARow == HOT_DAYS) return day + 1 - HOT_DAYS;
        }
    }
}
