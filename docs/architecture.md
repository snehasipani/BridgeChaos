
# BridgeChaos — System Architecture

## 1. Architecture Overview

BridgeChaos uses two local EVM networks, a mock relayer,
a message-failure simulation engine and an invariant analyzer.

The system is coordinated by a TypeScript backend and can
be controlled through a React dashboard.

## 2. Architecture Diagram

```mermaid
flowchart TD
    U[Developer] --> UI[React Dashboard]
    UI --> API[Node.js Backend API]
    API --> SR[Scenario Runner]
    SR --> FR[Failure Injector]
    SR --> MR[Mock Relayer]

    subgraph A[Chain A - Local EVM Network]
        SC[SourceBridge]
        ST[MockToken]
        SC --> ST
    end

    subgraph B[Chain B - Local EVM Network]
        DC[DestinationBridge]
        VT[Vulnerable Contract]
        SCT[Secure Contract]
    end

    ST --> SC
    SC -->|MessageSent Event| MR
    MR --> MQ[Message Queue]
    MQ --> FR

    FR --> DUP[Duplicate Delivery]
    FR --> DEL[Delayed Delivery]
    FR --> DROP[Dropped Delivery]

    DUP --> DC
    DEL --> DC
    DROP --> DC

    DC --> VT
    DC --> SCT

    SC --> AN[Invariant Analyzer]
    VT --> AN
    SCT --> AN

    FR --> TRACE[Execution Trace]
    MR --> TRACE
    DC --> TRACE

    AN --> REPORT[Report Generator]
    TRACE --> REPORT
    REPORT --> API
    API --> UI
```

## 3. Component Responsibilities

### React Dashboard
- Select a test scenario.
- Start a test.
- Display execution results.
- Show detected invariant violations.

### Node.js Backend
- Receive test requests.
- Start the scenario runner.
- Coordinate the testing components.
- Return results to the dashboard.

### Scenario Runner
- Load the scenario configuration.
- Execute the required test steps.
- Coordinate message delivery.
- Ensure the scenario follows a reproducible sequence.

### Mock Relayer
- Listen for source-chain events.
- Decode message information.
- Add messages to the queue.
- Forward messages for destination-chain processing.

### Failure Injector
- Duplicate: deliver the same message more than once.
- Delay: retain the message until a test-controlled release.
- Drop: leave the message undelivered or deliberately discard it.

### Chain A
- Contains the source contract.
- Locks tokens.
- Creates a message ID.
- Emits a message event.

### Chain B
- Contains the destination contract.
- Processes received messages.
- Includes vulnerable and secure implementations.

### Invariant Analyzer
- Checks message uniqueness.
- Checks token accounting.
- Checks message-processing state.
- Compares expected and observed results.

### Execution Trace
- Records the scenario name.
- Records message IDs.
- Records delivery attempts.
- Records chain and transaction information.
- Records successful and failed operations.

### Report Generator
- Summarizes the executed scenario.
- Identifies failed assertions.
- Shows relevant execution steps.
- Explains expected versus observed behaviour.

## 4. Complete Execution Flow

1. Developer selects a failure scenario in the dashboard.
2. Backend sends the configuration to the scenario runner.
3. Scenario runner initiates a token transfer on Chain A.
4. SourceBridge emits a MessageSent event.
5. MockRelayer reads and decodes the event.
6. The message enters the message queue.
7. FailureInjector applies the selected scenario.
8. The destination contract processes the delivered message.
9. Analyzer reads events and contract state from both chains.
10. Analyzer checks the configured invariants.
11. ExecutionTrace records the relevant operations.
12. ReportGenerator prepares the test result.
13. Backend returns the result to the dashboard.

## 5. Development Architecture

Technology responsibilities:

| Technology | Component |
|---|---|
| Solidity | Source and destination contracts |
| Hardhat 3 | Local blockchain networks and contract tests |
| Viem | Blockchain clients, events and contract interaction |
| TypeScript | Relayer, failure injector, analyzer and backend |
| Node.js | Backend execution |
| React | Dashboard |
| Tailwind CSS | Dashboard styling |

## 6. Local Network Configuration

Chain A:
- Local EVM network.
- SourceBridge deployment.
- MockToken deployment.

Chain B:
- Separate local EVM network.
- VulnerableDestinationBridge deployment.
- SecureDestinationBridge deployment.

The two networks will use separate RPC endpoints,
accounts and deployment addresses.

## 7. Architecture Scope

The hackathon prototype uses a mock relayer rather than
a production cross-chain messaging protocol.

Both blockchain networks will run locally.

The architecture is intended for reproducible testing,
not production bridge operation.
```
