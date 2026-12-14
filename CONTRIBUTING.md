# Contributing to X1

Thanks for helping make X1 a useful, evidence-based systems project. A good contribution improves behavior, measurement, or the clarity of a design decision.

## Before you start

1. Read the [research and design brief](docs/RESEARCH_AND_DESIGN.md) to understand the guarantees and open questions.
2. Check [open issues](https://github.com/0xMudit/x1-realtime-tracking/issues). Comment before starting a large change so work does not collide.
3. For a behavior-changing feature, open or update an issue with the user-visible problem, proposed behavior, edge cases, and acceptance criteria.
4. For architectural changes, add a short decision record under `docs/adr/` describing context, options, decision, and consequences.

## Development workflow

1. Fork the repository and create a focused branch (`feat/...`, `fix/...`, `docs/...`).
2. Keep each pull request focused. Explain what changed, why, and how a reviewer can observe it.
3. Add or update automated coverage for changed behavior. For performance claims, include the workload, environment, command, raw result, and comparison baseline.
4. Run `gofmt` on changed Go files and run the relevant checks before opening a pull request.
5. Do not include credentials, personal location traces, or real user data. Use synthetic routes and fixtures.

For the dashboard, use Node.js 20.9 or later and run `npm install`, `npm run dev`, and `npm run build` from the repository root. Use `go run ./cmd/x1` in a second terminal when working on the Go API. The browser capacity lab is an illustrative workload model; do not report its output as measured service capacity.

## Pull request checklist

- [ ] The issue and acceptance criteria are addressed.
- [ ] API or event-contract changes are documented, including compatibility impact.
- [ ] Failure behavior is described (duplicates, reordering, disconnects, stale data, or overload as relevant).
- [ ] Tests or reproducible measurements cover the changed behavior.
- [ ] Docs, ADRs, and diagrams match the implementation.
- [ ] No secrets or real location data are included.

## Design principles

- Prefer explicit guarantees over “exactly once” claims. Explain delivery, processing, and side-effect semantics separately.
- Preserve event time and receive time; do not treat a phone's wall clock as a trusted ordering source.
- Keep the live serving path separate from expensive historical or analytical queries.
- Optimize for a fresh useful location while making staleness and uncertainty visible.
- Add infrastructure only when an issue, measured limit, or clearly stated requirement justifies it.

## Community expectations

Be respectful and constructive. Follow the [Code of Conduct](CODE_OF_CONDUCT.md). Questions and first-time contributions are welcome; maintainers should help make issues actionable.
