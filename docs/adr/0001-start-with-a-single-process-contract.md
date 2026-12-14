# ADR 0001: Start with a single-process location contract

- **Status:** Accepted for the first learning slice
- **Date:** 2026-12-14

## Context

X1 needs an observable end-to-end flow before adding a broker and distributed stores. The important first questions are payload validation, duplicate/reordered events, snapshot-on-reconnect, and slow-subscriber behavior. A local demo also needs to run without cloud credentials.

## Decision

Start with the Go standard library, an in-memory trip store, and Server-Sent Events. Keep the HTTP contract and store boundary small enough to replace in later issues.

## Consequences

- The demo is easy to run and reason about.
- State disappears at restart and cannot be shared across instances.
- The current code is not safe for public deployment: it has no identity or trip authorization.
- Measurements from this version describe only a single process and must not be presented as distributed capacity.

## Revisit when

The first reproducible workload shows a single-process bottleneck, or a feature requires persistence, cross-instance fanout, or consumer replay. Record the measured symptom in the replacement ADR.
