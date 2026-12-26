# ADR 0005 · Every Google call goes through the API, with atomic caps

**Status:** Accepted · December 2026

## Context

The project must never cost money, and must never lock the group out. Google bills per call beyond a free monthly allowance for each kind of call. A key in the browser can be copied and abused.

## Decision

- Only the API holds the Google server key. The browser's Maps key is handed out by the API and counted.
- Before every Google call, the API adds 1 to a per-user daily counter and a global monthly counter in a single atomic database update, which succeeds only while the counter is below its cap.
- Monthly caps sit at 90% of each free allowance, leaving a safety margin. Daily caps stop one person from using up the month.

## Why atomic

A "read, check, then write" sequence lets two requests at the same moment both pass the last free slot. A conditional `findOneAndUpdate` makes the check and the increment one step.

## Consequences

- **Good:** the bill can't pass ₹0 even under abuse, and hitting a cap disables only that feature.
- **Bad:** each Google call costs an extra database write, which is small next to Google's own latency.
