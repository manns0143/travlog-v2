# ADR 0007 · Route lines are cached for 30 days

**Status:** Accepted · December 2026

## Context

Drawing each day's road lines needs a Routes API call per day. The same days are viewed many times by everyone on the trip.

## Decision

Store each computed road line in MongoDB, keyed by its start, end and stops in between, for 30 days, with a TTL index removing it afterwards. A failed or empty result is kept for 1 day, so a broken route isn't retried on every view. Changing a stop changes the key, so the line is computed fresh.

## Why 30 days

Google's terms allow caching latitude and longitude values for up to 30 days. We read a road line, which is a list of coordinates, as falling under that allowance. This is our interpretation, and a stricter reading would mean not caching lines at all.

## Consequences

- **Good:** opening a trip normally costs no Google calls, and everyone sees the same lines.
- **Bad:** if a road changes, the line can be up to 30 days out of date.
