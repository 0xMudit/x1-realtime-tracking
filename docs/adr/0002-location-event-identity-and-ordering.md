# ADR 0002: Location event identity, ordering, and session fencing

- **Status:** Proposed contract for implementation in follow-up work
- **Date:** 2026-12-14
- **Related:** GitHub Issue [#2](https://github.com/0xMudit/x1-realtime-tracking/issues/2)

## What problem does this solve?

Mobile clients retry after timeouts, deliver buffered fixes after reconnect, and may restart with a reset local counter. Device clocks drift. A location endpoint must recognize a retry, preserve event order, and stop a replaced device from overwriting the current trip position.

## What is the event envelope?

The API path identifies the trip. The authenticated session identifies the active producer. A proposed wire envelope is:

```json
{
  "event_id": "01JXEXAMPLE",
  "session_id": "sess_opaque_server_issued",
  "sequence": 42,
  "observed_at": "2026-12-14T10:00:00Z",
  "latitude": 37.7749,
  "longitude": -122.4194,
  "accuracy_m": 8.2,
  "speed_mps": 6.1,
  "heading_deg": 95
}
```

The server adds `received_at` on ingress. `trip_id` comes from `/v1/trips/{tripID}` and is part of the durable event key even though it is not repeated in the body. `session_id` is an opaque server-issued session handle; the server maps it to a monotonically increasing per-trip `session_epoch` and the authorized device. The public API must authenticate the caller before issuing or using a session.

## What defines identity and order?

- **Event identity:** `(trip_id, session_epoch, event_id)`. Event IDs are unique within a session and remain unchanged on retry.
- **Sequence scope:** `sequence` is a positive, strictly increasing integer within one session. A client starts a new session after process restart if it cannot safely persist its counter. A sequence reset is never allowed inside the same session.
- **Authoritative order:** `(session_epoch, sequence)`, assigned/checked by the server. Client `observed_at` and server `received_at` are useful for freshness, diagnostics, and event-time analysis; neither can rewind or advance the authoritative latest position.
- **Handoff:** session activation atomically increments the trip's epoch. Once activated, only that epoch can update latest state. Activating a replacement fences the previous device/session, including its delayed packets.
- **GPS quality:** coordinates and quality fields are validated for range and retained with the accepted fix. Poor accuracy is a quality signal; it must not silently become a precise location.

This contract assumes one active location-producing session per trip. Supporting legitimate concurrent producers would require an explicit merge policy rather than comparing unrelated device sequence counters.

## What should retries and conflicts return?

| Input | Server behavior | Suggested response |
| --- | --- | --- |
| New event ID and next sequence in active session | Accept and advance latest state | `202 Accepted` with epoch, sequence, and `received_at` |
| Same event ID and same canonical payload | Do not apply twice; report idempotent replay | `200 OK` with `duplicate: true` and original acceptance metadata |
| Same event ID with different payload | Reject identity collision | `409 Conflict` (`event_id_payload_conflict`) |
| Different event ID at an already accepted or lower sequence | Reject ambiguous sequence reuse/reordering | `409 Conflict` (`sequence_conflict` or `sequence_stale`) |
| Event from an older session epoch | Reject as fenced, even if its sequence is high | `409 Conflict` (`session_fenced`) |
| Event from a future/unknown session | Reject; never infer a session from event data | `403 Forbidden` or `409 Conflict` (`session_unknown`), finalized with auth layer |

The idempotency record must retain a payload hash and original result, not only a set of event IDs. Its retention must cover the maximum retry window and any supported replay window. Those durations remain configuration decisions to make when durable storage and replay are implemented; after expiry, the API must not claim it can recognize an old retry.

## How do common failure cases behave?

### Timeout followed by retry

Session epoch 7 accepts sequence 42, but the response is lost. The client resends event ID `E42` with the same body. The server returns the original result as an idempotent duplicate and does not fan out a second location event.

### Reordered delivery

Sequence 44 arrives before sequence 43. The server accepts 44 and rejects 43 as stale. The live map remains at 44. If complete history is required, the event log may retain both with their ordering metadata; the latest-state path still does not rewind.

### Clock skew

Sequence 45 arrives with `observed_at` several minutes behind the server clock, but the session is active and the sequence advances. Ordering follows epoch and sequence, not wall time. The response records server `received_at`; the observed time can trigger a clock-quality diagnostic without changing sequence order. Freshness calculations must state which clock boundary they use.

### Device handoff

Device A uses epoch 7. The server activates Device B as epoch 8. A delayed epoch-7 sequence 900 is rejected as fenced; Device B's epoch-8 sequence 1 can become latest. The new epoch, rather than the raw sequence number, prevents the old device from winning.

## How does this compare with the current demo?

The in-memory demo currently deduplicates by event ID, orders by `(device_id, sequence)`, and uses a `recorded_at` age/future validation bound. It does not issue authenticated sessions, compare payload hashes, or fence a replaced device. This is a prototype contract gap, not a guarantee. Implementing session activation and epoch checks is required before describing the API as safe against device replacement.

## Consequences and open decisions

- Stable identity and sequence ordering are independent of unreliable client clocks.
- Session activation requires authenticated trip membership and an atomic per-trip epoch update; this must be designed with the persistence story.
- Retention duration, event ID format, exact duplicate HTTP status, and unknown-session status should be finalized alongside the API version and durable store.
- Multi-writer trips need a new explicit conflict/merge policy.

## References

- [Uber Engineering: H3: Uber's Hexagonal Hierarchical Spatial Index](https://www.uber.com/blog/h3/)
- [Uber Engineering: Real-time Data Infrastructure at Uber](https://arxiv.org/abs/2104.00087) — informs the separation of ingest, stream processing, and serving, not this specific API contract.
