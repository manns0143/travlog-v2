# ADR 0004 · The offline outbox covers checklist lines only

**Status:** Accepted · December 2026

## Context

People want to change things with no signal, but every change made offline can clash with a friend's change made online.

## Decision

Queue only checklist line changes (add, tick, edit, delete) while offline. Pins, stops and trips stay online-only, and the app says so.

## Why

- Checklist lines are small and independent. A clash has one clear answer: if the line is gone, drop the change and tell the user.
- Pins and stops need Google lookups and depend on order and dates, so merging offline edits could quietly produce a wrong itinerary.
- Ticking off a packing list in the airport is the most common offline action.

## Consequences

- **Good:** a small, fully tested outbox (folding, in-order replay, conflict reporting) with predictable results.
- **Bad:** you can't add a pin on a plane.

## Revisit when

Users need offline pins. That needs per-field merge rules or version numbers on each record.
