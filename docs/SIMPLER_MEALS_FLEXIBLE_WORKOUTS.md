# Simpler meals and flexible workouts

## Implementation plan

- Simplify daily meal entry: diary first, one Add food entry point, short guided steps and optional planning details.
- Make saved workout plans visible on Home, support choosing another plan without losing an in-progress session, and expose add/remove actions with retained workout history.
- Add explicitly timed cardio choices to workout plans and record duration without requiring strength reps or weight.
- Reproduce completion and plan failures in local regression tests, fix confirmed defects, and make remaining setup/network errors actionable.
- Validate pure logic, production build, database ownership/finalization/concurrency and responsive UI with synthetic data. Push a review branch/PR; no merge or remote database changes.

One default plan remains for automatic next-workout selection. Users may keep multiple saved plans and choose a different one from Home; only one workout runs at a time.

## Verification and review

Pending implementation.
