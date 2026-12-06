# PollQuota compatibility

## Archived behavior

The archived implementation is in `PREVIUOS_SOURCE/app/vote/services/logic.service.ts`:

- `updateFormView` processes active PollQuota formulas on every view update, even when `resultUpdated` is false.
- Formula rows are sorted with false results before true results.
- For a Hide action, the target option receives `fullQuota`, `disabled`, `remainedPercent` and `remainedCount`.
- The quota-full flag is the OR of `reachMaxCount` across all true-result formulas sharing the same `targetKey`.
- The displayed remaining count is the minimum `remainedCount` across those true-result formulas.
- If the current formula is true and the aggregated quota is full, the option is deselected. Single-select answers are cleared when they refer to that option; multi-select answer values are rebuilt from the remaining selected options.

## Rewrite implementation

`projects/vote/src/app/runtime/quota/poll-quota-projection.ts` is a pure projection over immutable definition metadata and the current evaluation results.

- Only active PollQuota/Hide/Answer expressions with successful strict-boolean results are applied.
- False-before-true ordering is stable, preserving the legacy last-write behavior for `remainedPercent`.
- The remaining count is aggregated by `targetKey` using the minimum finite count among true results.
- Quota metadata is projected onto the matching legacy option model.
- Reaching a full quota emits a `toggle-option(false)` command through the active runtime answer instance, so the canonical answer state—not only the view model—is updated.
- Stale quota metadata is cleared before each accepted projection. Failed and non-boolean formula results do not disable options.

## Verification and limits

The focused suite covers maximum reached/deselection, false-result reset, invalid formula results and minimum remaining-count aggregation. CI run [46257372968](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/46257372968) passed the production build and all 557 tests (84 files, one skipped).

Live backend quota round trips and any quota behavior not represented by the archived client contract still require backend fixtures; this document does not claim that those external checks have been performed.
