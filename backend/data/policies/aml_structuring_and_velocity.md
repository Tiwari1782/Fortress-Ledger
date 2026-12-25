# AML Policy — Structuring & Velocity Indicators (Synthetic)

## Section 4.2 — Structuring (Smurfing)
Multiple cash or account-to-account transfers placed just below the $10,000 reporting threshold within a short window (for example, 24 to 72 hours) may indicate deliberate evasion of reporting controls.

## Section 4.3 — Rapid Transfer Velocity
Accounts executing more than 10 outbound transfers inside a 60-minute window or exceeding $50,000 in hourly outbound volume require analyst review.

## Required Action
Agents must NEVER freeze accounts or move funds autonomously. Queue a `FLAG_FOR_ANALYST_REVIEW` proposal for a human administrator with transaction counts and masked account references.
