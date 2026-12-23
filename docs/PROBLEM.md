# Problem Statement

## Problem
Digital banking ledgers often stop at recording transfers and simple threshold alerts. Analysts still have to manually inspect transaction velocity, circular laundering rings, spatial anomalies, and AML policy documents to decide whether an account is risky.

## Users
- **Customers:** View balance, transfer funds, run batch/scheduled payouts, generate monthly statements, and request loans.
- **Admins / AML Analysts:** Monitor liquidity, fraud velocity, spatial impossible-travel alerts, laundering rings, audit logs, pending loans, and account status.

## Goals
1. Harden security and migrate the backend from Node.js/MySQL to Python (FastAPI) and PostgreSQL (`pgvector`) with parity.
2. Add **LedgerSentinel**, an auditable fraud and AML investigation assistant that gathers read-only evidence, checks AML policies with citations, verifies numbers against SQL, and proposes actions for human sign-off.
3. Measure accuracy, relevance, and consistency continuously with a versioned 50–100 case evaluation suite in GitHub Actions.
4. Train and evaluate a baseline fraud ML model on a public dataset using a strict time-based split.

## Out of Scope
- Autonomous money movement, account freezing/deletion, or loan approval by AI agents.
- Processing real customer data or PII.
- Redesigning the existing React UI.
- Real banking rails, card issuing, or regulatory filing integrations.
