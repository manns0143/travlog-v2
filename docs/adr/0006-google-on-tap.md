# ADR 0006 · Expensive Google calls happen only on tap

**Status:** Accepted · December 2026

## Context

Photos, reviews and opening hours, and full text search, are Google's most expensive calls, with the smallest free allowances (around 1,000 a month). Autocomplete is cheap when it uses session tokens.

## Decision

- Search shows Google suggestions automatically, but only after 3 letters and a pause in typing, using session tokens.
- "More results from Google" (full text search) runs only when tapped.
- Photos, reviews and hours load only when tapped ("Show photos, reviews and hours"), including inside Add a pin.

## Consequences

- **Good:** the allowance goes on places people actually look at. About 25 detail views per person per day is plenty for a trip.
- **Bad:** one extra tap to see photos and reviews.
