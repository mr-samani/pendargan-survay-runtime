# Formula scope contract

The runtime exposes a structured, immutable formula scope through
`createSurveyFormulaScope` in `session/formula-scope.ts`.

## Namespaced shape

- `survey`: survey identity and form GUID.
- `runtime`: active answer instance and repeated-section coordinates.
- `loop.variables`: variables captured for the active loop iteration only.
- `answers.byQuestionId`, `answers.byQuestionUniqueIdPerForm`, and
  `answers.byQuestionSourceId`: answer values, selected option IDs, resolved
  selected-option metadata, and dirty state.
- `questions.byId`, `questions.byUniqueIdPerForm`, and
  `questions.bySourceId`: stable question metadata indexes.

The indexes are separate to prevent an identifier from one namespace from
silently shadowing another. Duplicate keys inside one namespace throw instead
of producing an ambiguous formula scope. All projected records and arrays are
frozen; nested answer values are detached before exposure.

## Compatibility boundary

This is an explicit new scope contract, **not** a declaration that legacy
expression aliases are compatible. The first source-driven reverse-engineering
pass is recorded in [LEGACY-FORMULA-COMPATIBILITY.md](./LEGACY-FORMULA-COMPATIBILITY.md).
It documents the old flat `answerStates` token families, substitution order,
missing-token behavior, `ExpEvaluator` functions, and question-owned global
variable execution. The separate `createLegacyFormulaAnswerStates` adapter projects the verified legacy flat token contract from one immutable answer instance and is now wired through `createSurveyFormulaEvaluator` before parser evaluation. It receives prior-pass visibility when available; the first pass uses definition visibility flags. Its explicit inputs and remaining limits are documented in [LEGACY-FORMULA-COMPATIBILITY.md](./LEGACY-FORMULA-COMPATIBILITY.md). The concrete projector dispatches global-variable answer commands in its fixed-point loop and persists prior results plus Payment/filter overrides per answer instance. A `VoteService`/`QuestionModel` bridge now stores and activates Payment and secondary-filter overrides per answer instance through reactive signals; the live session-to-UI call site, Payment/DynamicAnswer/SkuCount_Dynamic renderers, and actual dynamic-data API reload remain open, as do the real matrix payload shape and evaluator/parser parity. The standalone legacy custom-function library is implemented, but a direct function-valued reactive scope did not work with the installed parser and was removed; parser registration/integration remains a separate task.

Use it with the existing evaluator adapter:

```ts
createSurveyFormulaEvaluator(engine, createSurveyFormulaScopeFactory)
```

Loop-local variables are sourced from the active iteration context supplied by
the session. The factory does not merge them into global engine variables and
does not mutate answer state.
