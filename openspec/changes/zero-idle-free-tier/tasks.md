## Phase 1: Managed ownership

- [x] 1.1 Add durable owner, activation tooling, generation-fenced routing and no obsolete chains.
- [x] 1.2 Run phase build/typecheck/lint and focused unit/integration/e2e.

## Phase 2: Event publication and recovery

- [x] 2.1 Remove SSE recovery scans; add event wakeups, empty preflight and bounded fallback hints.
- [x] 2.2 Run phase build/typecheck/lint and focused unit/integration/e2e.

## Phase 3: Authorization

- [x] 3.1 Reuse verified context and narrow periodic session/scope/eligibility queries.
- [x] 3.2 Run phase build/typecheck/lint and focused unit/integration/e2e.

## Phase 4: Remaining resource paths

- [x] 4.1 Preserve explicit presence expiry, narrow snapshots, completed metrics source-version cache, monitor and pool limits.
- [x] 4.2 Run phase build/typecheck/lint and focused unit/integration/e2e.
- [x] 4.3 Complete final correctness checks and measured/source-derived budgets; record hosted limitations and rollout risks.

## Phase 5: Guarded release activation

- [ ] 5.1 Stage the Production candidate, activate the expected-generation owner from the protected release context, validate it, and promote only the activated candidate.
- [x] 5.2 Add focused release-workflow coverage and run the affected checks.
