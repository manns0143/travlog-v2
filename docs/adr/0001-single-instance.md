# ADR 0001 · One API instance, in-memory rate limits and live rooms

**Status:** Accepted · December 2026

## Context

Travlog serves a handful of friends on Render's free tier, which runs one instance. Rate limiting and Socket.IO rooms both need shared state if there's ever more than one server.

## Decision

Keep that state in the API's own memory: a fixed-window rate limiter per IP, and Socket.IO's default in-memory rooms. No Redis.

## Consequences

- **Good:** nothing extra to run or pay for, and fast, simple, easy to test.
- **Bad:** a restart resets the rate-limit counters. A second instance would see only its own counters and its own sockets, so live updates would reach only half the users.

## Revisit when

We need more than one instance. Then add a Redis store for the rate limiter and the Socket.IO Redis adapter, both of which plug in without changing the routes.
