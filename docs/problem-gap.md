
# Problem Gap Analysis — BridgeChaos

## 1. Problem Context

Cross-chain applications depend on interactions between multiple
blockchains and off-chain components such as relayers and solvers.

A failure in message delivery or application state handling can
cause incorrect execution, inconsistent token accounting or
incorrect settlement.

Testing these applications requires consideration of interactions
across chains rather than isolated smart-contract transactions.

## 2. Existing Solutions

- BridgeFuzz investigates cross-chain vulnerability testing,
  including off-chain relayer-related failures.
- IntentFuzz investigates invariant violations in intent-based
  cross-chain bridges.
- LayerZero DevTools provides local multi-chain development
  and testing infrastructure.
- OpenZeppelin Monitor and Forta provide monitoring and
  threat-detection capabilities.

## 3. Identified Overlap

The following capabilities are already present in existing work:

- Cross-chain fuzzing.
- Replay-related invariant testing.
- Multi-chain local testing.
- On-chain monitoring and alerts.
- Detection of cross-chain application vulnerabilities.

These capabilities cannot independently establish BridgeChaos
as a novel contribution.

## 4. Candidate Gap to Investigate

A possible opportunity is a developer-friendly workflow for
configuring and reproducing specific message-delivery scenarios
in local EVM applications.

The proposed workflow would combine:

1. Configurable failure scenarios.
2. Deterministic message execution.
3. Developer-defined application invariants.
4. Transaction-level execution traces.
5. Reproducible failure reports.

## 5. Validation Required

The following questions must be investigated:

- Does BridgeFuzz already provide equivalent deterministic
  scenario configuration and replay?
- Does IntentFuzz support the same workflow for general
  non-intent-based bridge applications?
- Can LayerZero DevTools already perform these tests through
  its existing testing infrastructure?
- Do monitoring tools provide equivalent pre-deployment
  failure simulation?

A feature gap must be supported by evidence from repositories,
documentation, experiments or published research.

## 6. Preliminary Conclusion

The proposed distinction is not yet proven.

BridgeChaos should initially be treated as a focused developer
tool prototype, not as a new cross-chain fuzzing technique.

Its potential contribution is the integration and usability
of configurable failure scenarios, application-specific
assertions and reproducible execution traces.

Further comparison and hands-on experiments are required
before making a novelty claim.
