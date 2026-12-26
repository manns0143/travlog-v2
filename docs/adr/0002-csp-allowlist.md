# ADR 0002 · A Content Security Policy allowlist that Google Maps can live with

**Status:** Accepted · December 2026

## Context

A strict policy (nonces, no `unsafe-inline` or `unsafe-eval`) is the ideal. But the Google Maps JavaScript API injects inline styles and evaluates code, and the web app is a static site with no server to add a fresh nonce to each page.

## Decision

Send an allowlist policy from Render's headers: only our API, Google Maps and Fonts, Firebase sign-in and Sentry may load or connect. Keep `unsafe-inline` and `unsafe-eval` for scripts, because Maps needs them. Block framing, plugins and other sites' forms.
Before enforcing it, we ran it in Report-Only mode and clicked through every screen with zero violations.

## Consequences

- **Good:** scripts and data can only come from known places. Grade A on securityheaders.com.
- **Bad:** the inline allowance weakens protection against injected scripts. We rely on Angular's automatic escaping for that.

## Revisit when

Google Maps supports a strict CSP without `unsafe-eval`, or the web app moves to a server that can add nonces.
