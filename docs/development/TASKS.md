# Task board
Update this file in every milestone commit. A task is Done only when its stated scope and tests pass. Partial work is explicitly recorded below; host-dependent features must not be marked supported before end-to-end integration and parity tests pass.

## Phase 0 — discovery

- [x] **DISC-001** Confirm source strategy; original source ZIP is a behavior reference and is not copied into the rewrite.
- [ ] **DISC-002** Inventory all question types and their original renderers.
- [ ] **DISC-003** Trace complete answer mutation and submission paths; capture golden serialized payloads.
- [x] **DISC-004** Identify legacy SectionLoop expression target and section target-key mapping.
- [x] **DISC-005** Verify section-loop counter, navigation, repeated answer snapshot, and variable-snapshot behavior.
- [x] **DISC-006** Extract per-question serialization behavior from the original ConverterDataService.
- [ ] **PERF-001** Establish runtime and memory baselines.
  - Partial: CI run 46128065393 passed the versioned small/medium/large benchmark. It records cold compile, warm full evaluation, full projector and one-answer propagation p50/p95/p99 plus noisy retained-heap deltas. The first sample is documented in BENCHMARKS.md; browser timings, repeated runs and representative production fixtures remain open.

## Phase 1 — definition compiler

- [x] **CORE-001** Define immutable domain types.
- [x] **CORE-002** Build DTO-to-domain adapter with validation/diagnostics.
- [x] **CORE-003** Compile expression sources and dependency metadata.

## Phase 2 — evaluation

- [x] **GRAPH-001** Build typed dependency graph and cycle diagnostics.
- [x] **GRAPH-002** Implement full-recalculation reference evaluator.
- [x] **GRAPH-003** Implement dirty-node incremental evaluator.
- [x] **GRAPH-004** Add seeded differential tests; 100 updates compared against the full oracle.

## Phase 3 — runtime state and flow

- [x] **STATE-001** Define immutable answer state and atomic input commands.
- [x] **STATE-002** Define action commands for InsideForm Answer Select/UnSelect.
- [x] **VIS-001** Implement pure visibility projection for InsideForm Question/Answer Show/Hide.
- [x] **FLOW-001** Implement section-per-page and question-per-page projections.
- [x] **FLOW-002** Implement bounded SectionLoop runtime and loop-aware flow pages.
- [x] **VALID-001** Implement shared scalar validation and FileUpload answer validation.
  - Implemented rules and exact boundaries are documented in CURRENT-STATUS.md; upload answer validation does not prove the browser upload lifecycle is complete.

## Phase 4 — runtime, renderers and integration

### Runtime and formula compatibility

- [x] **SESSION-001** Implement session controller and concrete projector.
  - Session owns page navigation and atomic answer batches. Concrete projector evaluates formulas through an injected scope adapter, applies supported Select/UnSelect actions to a fixed point, and builds visibility, validation, and flow projections.
  - Safety: bounded pass count, answer-state cycle detection, evaluator exception handling, and stale-projection rejection. Backward navigation reactivates the correct loop iteration and recomputes its projection.
- [ ] **SESSION-002** Complete legacy formula scope aliases and parser semantics. A focused parser regression now verifies the archived MathJS loose-equality contract (`1 == "1"` and `1 != "1"`) against the real `FormulaEngineService`; CI [47616519507](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47616519507) passed with 87 test files / 587 passed / 1 skipped. This proves the equality operator behavior in isolation, not complete normalization/evaluation parity. Partial: the archived `cleanUpFormula`/`sanitizeFormula` preprocessing is source-ported and unit-tested; query-parameter normalization defaults to the legacy normalizer; `prepareLegacyFormulaExpression` emits normalized text plus dependency tokens; source-ordered immutable global-variable plans consume normalized expressions and dependency tokens while retaining prior results; the production compiler now registers the archived `random`, `endsWith`, `startsWith`, `contains` and `avgWeakData` functions before parsing (one registration per FormulaEngineService instance, with deterministic string/aggregate functions marked pure); an actual FormulaEngineService parser test evaluates all five functions. CI run [47525529263](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47525529263) passed production build and 87 test files / 582 tests / 1 skipped. Remaining: production formula preprocessing/parser semantics, captured-expression differential fixtures, complete alias/property-access/missing-value behavior and real payload verification.
  - Partial: immutable namespaced scope factory, selected-option metadata, active loop variables, flat legacy token adapter, global-variable evaluation/effect planning and question-walk compatibility are implemented. Production evaluator parity, parser function registration, complete alias/property-access/missing-value semantics and real payload verification remain open.
- [x] **SESSION-003** Implement runtime session coordinator, renderer event bus/adapter, and host-side session bridge.
  - Integration remains partial: VoteComponent lifecycle must invoke the bridge after answer hydration and synchronize accepted session transitions with VoteService.
- [ ] **SESSION-004** Complete live Angular session lifecycle integration, including restore-before-subscribe ordering, active-instance synchronization and repeated-loop UI tests.

### Renderer registry and UI parity

- [x] **RENDER-001** Replace weak renderer map with typed lazy registry.
- [x] **RENDER-002** Add in-flight loader cache and parallel required-type loading.
- [x] **RENDER-003a** Add canonical event publishing for UniqueSelect, MultiSelect and shared ScalarAnswer renderer.
  - Scalar coverage: ShortText, LongText, Numeric, Date, Time, Email, Phone, Mobile, NationalCode and PostalCode. Dedicated legacy masks/validators, browser parity and other renderer families remain open.
- [x] **RENDER-003** Migrate the supported generic renderer families with registry coverage. All 42 generated question types are exhaustively classified: 39 concrete lazy renderers are loaded by tests; FileUpload, VoiceRecord and Payment are explicitly host-integrated and remain outside the generic registry. New enum values fail the exhaustive classification test until assigned.
- [x] **RENDER-004a** Connect DynamicAnswer and SkuCount_Dynamic renderers to reactive runtime effects and the dynamic-data request lifecycle.
  - Live VoteComponent registration, instance-scoped refresh requests, cancellation and authenticated Angular transport are implemented; live API/browser parity remains part of E2E-001.
- [ ] **RENDER-004b** Complete Payment host integration and parity; keep it out of the generic supported-renderer registry until all gates pass.
  - Partial: PaymentQuestionRuntime, the four archived HTTP endpoints, ConfirmPayment=8, ABP error handling, ordered partial save, prior-question locks, responsive host UI, timer, synchronous popup reservation/fallback link, manual refresh/cancel, and canonical server-GUID answer bridge are connected. The charged amount is preserved in the canonical answer and serialized payload. SignalR now has a concrete `@microsoft/signalr@10.0.11` provider with cookie credentials, optional access-token factory, initial-start retries, automatic reconnect, lifecycle callbacks, deduplicated subscriptions and teardown. Notifications reject empty correlation IDs and pass through a bounded, concurrency-safe event gate; failed consumers are retryable. Live gateway and browser parity remain open. Latest CI [46144548901](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/46144548901): production build and source-map attribution artifact upload succeeded; 68 test files / 465 tests / 1 skipped. The 1.008 MB hard-build allowance is temporary; the 500 kB warning remains active. See PAYMENT-QUESTION.md.
- [ ] **RENDER-005** Complete remaining source-verified renderer families.
  - Partial (2026-12-06): DynamicAnswer is now supported inside the RetailAudit product editor through the shared authenticated autocomplete controller, including restore, expression-filter refresh, search, selection, optional clearing and required identity validation. FileUpload, VoiceRecord, Payment and OpenPopUpSection remain unsupported specifically inside the product editor; HtmlFrame, RecordsOtherForms and Captcha are now supported with sanitized display, preloaded dynamic-option selection and server-token validation respectively; visible unsupported child types disable Save and never fall back to a generic input. Product-scoped FileUpload and VoiceRecord facade adapters are now implemented over SurveyFileUploadCoordinator, including per-product file answer projection, voice submission references, and guards against cross-product retry/cancel/remove. Unit tests cover isolation and successful upload projection. Partial only: RetailAudit.html/RetailAudit.ts are not yet wired to these adapters, and product save/restore plus payload integration remains open. Payment and OpenPopUpSection still need their own scoped host adapters.
  - Submission regression coverage: nested Group/Matrix/Matrix_Dynamic containers flatten in source order; hidden descendants are omitted; unknown restored children absent from the compiled definition fail closed with `RETAIL_AUDIT_CHILD_NOT_IN_DEFINITION`. CI run [47613990580](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47613990580) passed production build, bundle attribution, unit tests and opt-in runtime benchmarks. This is serializer fixture coverage, not live backend round-trip verification. Matrix_Dynamic, RetailAudit, RecordsOtherForms, Group, popup-section, HtmlFrame, Chart, Location and BotDetect Captcha now have registered or host-connected implementations. Chart currently uses an accessible bar/data-table view rather than full legacy Highcharts type parity; Location has manual/GPS coordinates but not the archived map dialog; Captcha uses the BotDetect script/validation endpoint but has no browser challenge E2E. RetailAudit product-local formula isolation, child global-variable persistence, visibility/EndForm, specialized numeric/choice/Matrix cell controls, image-backed Emoji options, configured Star/Like/Heart Rating behavior with the archived 0–100 default range, static SkuCount child rows with the legacy SelectedSkuItem shape, manual Location child coordinate validation, image-backed UniqueSelectWithImageOptions/MultiSelectWithImageOptions, and canonical scalar validation for required child answers are implemented. Remaining: additional specialized child renderers and Chart/Location visual parity; unknown child question types with nested descendants now fail closed rather than being exposed as generic text inputs; browser checks (the latter remain deferred by owner direction).
  - Partial: Matrix_Dynamic has a source-verified row-major layout projector, responsive semantic table renderer, explicit Matrix_Radio/Matrix_Checkbox/Matrix_MultiNumeric/Matrix_MultiShortText cell renderers, row/column visibility and archived pixel widths. Layout validation now rejects non-positive/unreasonable column counts, missing/duplicate child identities and incomplete rows rather than rendering shifted cells. Matrix container questions remain answerless while required leaf cells validate individually; Matrix_MultiNumeric bounds are enforced. Formula-driven option-title interpolation is now projected from immutable definition text through reactive AnswerModel title signals and consumed by the shared/choice renderers. HasPriority child editing now preserves answer order, supports move-up/down controls and validates the configured maximum selection count. Exact visual parity and browser parity remain open; nested Matrix descendants have restore-to-submit fixtures preserving product record IDs; see MATRIX-DYNAMIC.md.
- [ ] **RENDER-006** Add browser-level renderer parity tests; do not register host-dependent placeholders as supported.

### File and voice transfer

- [x] **UPLOAD-001** Define transport-independent FileUploadRuntime state machine (progress snapshots, retries, cancellation, stale-callback protection and required server file IDs).
- [x] **UPLOAD-002** Implement tus-js-client adapter behavior (resume, legacy PATCH content type, retry classification, progress and response-header mapping).
- [x] **UPLOAD-003** Implement browser MediaRecorder capture engine (permission, format selection, duration, cancellation and track cleanup).
- [x] **UPLOAD-004** Map completed FileUpload/VoiceRecord transfers into canonical answer arrays and legacy voice metadata.
- [x] **UPLOAD-005** Add survey-aware upload coordinator (per-question/per-selected-file tokens, legacy constraints, answer merge and voice token path).
- [x] **UPLOAD-006** Add fail-closed submission readiness checks for pending/failed/cancelled uploads and required voice metadata.
- [x] **UPLOAD-007** Add Angular host composition root, per-survey coordinator, canonical answer bridge, lifecycle methods and submission readiness hook; scope uploads to repeated-section answer instances.
- [x] **UPLOAD-008** Add and wire tus-js-client with the configured TUS transport, CDN endpoint, token/metadata handling and host composition.
  - tus-js-client 4.3.1 is installed and lazy-loaded; the host uses the archived FileStorage_CDN route.
- [x] **UPLOAD-009** Implement FileUpload host UI: file picker, immutable progress, retry, cancel, remove and validation feedback.
- [x] **UPLOAD-010** Implement VoiceRecord host UI and connect browser recording output to the shared upload coordinator.
- [ ] **UPLOAD-011** Run browser integration tests against the configured live upload service: resume, cancellation, retry/error bodies, metadata, token refresh, repeated sections, restore and final submission.
- [ ] **UPLOAD-012** Verify recorded MIME/codec playback compatibility, visual audio preview and supported hybrid bridges (Xamarin/KBrowser).
  - Host transport and controls are implemented, but do not claim production upload/voice parity until live CDN/browser tests and playback/device checks (UPLOAD-011/012) pass.

### API, persistence and submission

- [ ] **API-001** Complete legacy answer/submission adapter.
  - Partial: verified question serializer families, repeated-section envelope, variablesLastValue merge, top-level CreateVoterWithDetailsDto metadata builder, Matrix cell-answer serialization, and source-verified RetailAudit final/temporary/partial row expansion are implemented. RetailAudit required-child validation now reuses the canonical scalar rules for email/mobile/phone/national-code/date/mask/decimal precision and validates visible selected options; recursive Matrix/Group restoration and flatten-on-submit remain covered. Remaining: generated DTO schema parity and live save orchestration; complete final/temporary/partial payload goldens are covered by API-006.
- [x] **API-002** Build top-level CreateVoterWithDetailsDto metadata projection.
  - Local compatibility extensions now preserve legacy fileId and dynamicDataRecordId string/number. Verify these extensions against backend OpenAPI before regenerating service proxies.
- [ ] **API-003** Complete saved-answer restore from GetVoterFullDetail/temporary-save DTOs.
  - Progress: VotingService now unwraps ABP result envelopes before generated DTO hydration for edit, detail and reserved-GUID restore endpoints; direct DTO responses remain compatible and failed envelopes preserve backend diagnostics. The archived service result contract is now represented in the rewrite. Live backend fixtures and remaining DTO parity are still open.
  - Partial: supported question families, repeated loop instances, one-based backend loop indexes, popup filled state, elapsedTime, RetailAudit child reconstruction (including arbitrarily nested Matrix/Group descendants with cycle protection), three-level restore-to-submit RetailAudit fixture, and VoiceRecord file-detail hydration are implemented. Additional RetailAudit restore fixtures now cover deleted child definitions, hidden/inactive/EndForm required children and distinct internal IDs for duplicate product records. Live backend saved-response golden verification remains open.
- [ ] **API-004** Complete temporary/full/partial-payment save orchestration. VoteComponent now exposes final submit and poll-policy-gated temporary save controls through RuntimeSubmissionCoordinator; Payment partial-save ordering and RetailAudit row conversion remain covered by tests. Complete final/temporary/partial JSON goldens exist. Live backend save/restore round trips and submit-result navigation remain open.
- [ ] **API-005** Verify quotas, remaining post-submit actions, dynamic-answer filters and submission response handling against the archived application and backend contracts. Accepted final and partial-payment saves now trigger best-effort ExpressionTracker payloads from canonical proposed actions; structured ABP message/details/code/validationErrors are surfaced to the host. Exact PollQuota option disabling, remaining-count aggregation and canonical deselection are implemented; KBrowser final-save cleanup and numeric voice fileId serialization are implemented; the Xamarin native start/stop adapter is wired into VoteComponent through the authenticated HttpClient interceptor, and full voice-token preservation is covered by unit tests; live mobile/backend verification remains open.
  - Partial: EndForm/SubmitForm boundaries remain covered. Accepted final and partial-payment saves trigger best-effort ExpressionTracker payloads from canonical proposed actions; structured ABP message/details/code/validationErrors are shown to the host. Final acceptance now navigates to a dedicated submit-result route with tracking code/message, return-to-form action and HTTP(S)-only redirect normalization that preserves incoming query parameters. PollQuota projection follows the archived false-before-true ordering, target-key aggregation, minimum remaining count and answer deselection contract. KBrowser final-save cleanup and numeric voice fileId serialization are implemented; Xamarin live-device verification and live backend response verification remain open; its host-integrated start/stop adapter and token contract are implemented and unit-tested.
- [x] **API-006** Add golden tests for complete final, temporary and partial-payment payloads, plus restore-to-resubmit round trips. Full CreateVoterWithDetailsDto JSON goldens now cover final metadata, incomplete temporary save and partial-payment registration; existing restore-to-submit fixtures cover nested RetailAudit/Matrix descendants and product IDs. Backend round-trip remains under API-004.

### Performance, quality and rollout

- [ ] **PERF-002** Compare bundle and runtime metrics against a recorded baseline.
  - The initial bundle is currently about 505.2 kB; the 500 kB warning remains active. The hard production-build ceiling is temporarily 1.008 MB (6 kB above the previous 1 MB cap) so CI can complete while the pre-existing and SignalR-related initial-bundle delta is tracked under PERF-002. Do not mark bundle optimization complete from this threshold adjustment.
  - CI run 46128065393 successfully generated and uploaded the source-map attribution report. The initial bundle is 966.00 kB raw / 246.15 kB estimated transfer; the 430.33 kB unnamed chunk has candidate source associations with Angular Core debug-node, Luxon and ngx-exp-parser. Import-edge tracing and measured optimization remain open; source-content byte counts are not exact retained bytes.
- [x] **PERF-003** Index immutable question/option aliases for Select/UnSelect action resolution.
  - Definition-scoped WeakMap indexes preserve first-match behavior for duplicate aliases. CI passed production build and 60 test files / 374 tests (run 46127175859). Focused synthetic benchmark: 2,000 questions / 8,000 options / 1,500 actions; p50 16.17 ms linear vs 1.40 ms indexed (11.55x median ratio). This is not a whole-runtime speedup.
- [x] **PERF-004** Reuse immutable definition indexes in visibility target resolution and section membership grouping.
  - Question/option first-match semantics and multi-section alias membership are regression-tested; CI passed production build and 60 test files / 377 tests (run 46127388932).
- [ ] **E2E-001** Run full survey fixture suite in a real browser, including new survey, Edit restore, temporary restore/cancel, repeated SectionLoop navigation/backtracking, dynamic-data isolation and final/partial/temporary submit. Existing fake-transport Vitest coverage is not browser E2E; requirements and environment gates are in BROWSER-E2E.md.
- [ ] **A11Y-001** Validate keyboard, screen reader, focus, contrast and RTL/LTR.
- [ ] **ROLLOUT-001** Define feature flag and rollback strategy.

## Execution order — next milestones

The project owner explicitly deferred bundle import-chain tracing, Chromium E2E setup and live CDN/Voice verification. Keep PERF-002, E2E-001 and UPLOAD-011/012 open; do not treat them as completed.

1. Complete API-004/005 remaining work: verify the integrated Xamarin recorder on a real hybrid device, then complete live backend save/restore/ExpressionTracker round trips. KBrowser final-save cleanup, numeric voice fileId serialization and source-aligned PollQuota projection are implemented.
2. Finish remaining RetailAudit specialized child renderers and nested restore/edit/submit fixtures; preserve product-local formula and answer isolation. Reactive Matrix option-title interpolation is implemented.
3. Complete exact Chart type visuals and Location map dialog only when required runtime/provider contracts are approved; current accessible/data-entry fallbacks remain functional.
4. Finish legacy formula parser/function/scope parity (SESSION-002), retaining the full evaluator as the production oracle.
5. Continue host FileUpload/VoiceRecord renderer parity when CDN/device staging is reopened. Keep Chromium E2E, live CDN/Voice staging and import-chain tracing deferred per owner direction.

For implementation details and latest evidence, see ../ai/CURRENT-STATUS.md and ../ai/NEXT-STEPS.md. Update this board in the same commit as every milestone; never mark work Done solely because an abstraction or placeholder exists.

## Runtime hardening — 2026-12-05

- Corrected the RetailAudit dynamic-autocomplete test fixture to inject the API origin, matching the generated QuestionDataService contract (API_BASE_URL + /api/services/app/QuestionData/...). The prior /api test base duplicated the API prefix and caused a false CI failure.
- Hardened Location answer parsing: require latitude and longitude, reject empty coordinate tokens and reject more than three components; omitted/empty zoom continues to default to 18.
- Added regression cases for empty latitude/longitude, extra coordinate components and the generated V2 endpoint path.
- The initial failure was isolated to the stale endpoint assertion and fixed in the test fixture. - Verified by [GitHub Actions run 47509522442](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47509522442): production build, bundle attribution, runtime profiles and all tests passed — 87 test files, 578 tests passed, 1 skipped.

## RetailAudit image-choice controls — 2026-12-05

- Added image-backed option rendering for UniqueSelectWithImageOptions and MultiSelectWithImageOptions inside the RetailAudit child editor. Single-select and multi-select interactions keep the existing canonical selectedOptionIds/answer serialization shape.
- Added accessible pressed-state buttons, lazy image loading, responsive wrapping, and optional-answer clearing. Existing Emoji-specific presentation remains separate.
- Added regression coverage for image URL projection, single/multi selection state and child-tree validation. Browser visual parity remains unverified and is still covered by the existing deferred browser-E2E gate.


## Legacy formula token-pipeline fixtures — 2026-12-06

- Added source-derived regression fixtures for legacy space-split dependency tokens (including duplicate dependencies and `#`/`@` prefix stripping), exact-case answer-token replacement, all-occurrence replacement, missing-token-to-null behavior, and the archived replacement behavior inside space-delimited quoted text.
- These tests exercise the compatibility adapter against the archived `LogicService.replaceFormulaValues` and `formula.helper.ts` contracts. They do not yet prove complete `cleanUpFormula` + evaluator parity or expressionCaseSensitive mode parity.
- Verified by [GitHub Actions run 47617705348](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47617705348): production build and bundle attribution passed; 87 test files passed, 591 tests passed and 1 was skipped; opt-in runtime benchmarks completed successfully.

## Exact legacy formula normalization fixture — 2026-12-06

- Added an exact output assertion for the archived normalizer's representative expression `@Q1.Number>=10&&@Q2.Number<20||[%Amount%]==0`, including normalized operators, global-variable placeholder and legacy leading/trailing whitespace.
- Verified by [GitHub Actions run 47617816950](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47617816950): production build and bundle attribution passed; 87 test files passed, 592 tests passed and 1 was skipped; opt-in runtime benchmarks completed successfully.


## Legacy wrapped answer-token substitution fixtures — 2026-12-06

- Added regression fixtures for wrapped `[%Global%]` and `{{Question.Record.Data.field}}` tokens across tabs/newlines, plus replacement fragments containing JavaScript replacement metacharacters such as `$&`. The runtime intentionally uses callback-based replacement so answer data is not reinterpreted as `String.replace` replacement syntax; this is a safety hardening, not byte-for-byte reproduction of that legacy edge case.
- Verified by [GitHub Actions run 47618487714](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47618487714): production build, bundle attribution, unit tests and opt-in runtime benchmarks passed — 87 test files, 594 tests passed, 1 skipped.
- Further source inspection found an evaluator parity blocker: archived `ExpEvaluator` has two modes selected by `expressionCaseSensitive` (JavaScript `new Function` vs MathJS with loose equality and operator/`math.` normalization). The current `ngx-exp-parser` evaluator does not model both modes; for example its string-based equality returns false for `true == 1`, while JavaScript loose equality returns true. Keep SESSION-002 open and retain the archived evaluator as the production oracle until this is addressed with differential fixtures.


## Formula engine loose-equality correction opened upstream — 2026-12-06

- The concrete `true == 1` mismatch was traced to both `EvaluatorService` and `BytecodeEvaluator` in the separately maintained `mr-samani/ExpParser` repository. Opened draft PR [ExpParser #3](https://github.com/mr-samani/ExpParser/pull/3), commit `f572c9128b96ec73180c33ed69a023567e0a98da`, to use JavaScript abstract equality for `==` / `!=` in both execution paths and add integration assertions through `FormulaEngineService.eval()`.
- The updated ExpParser PR head [5bad072](https://github.com/mr-samani/ExpParser/commit/5bad072ad4b4da53bcc9ffb6685be0e5833784c9) adds a direct AST-evaluator assertion as well as the FormulaEngineService/bytecode assertions. Its CI [47619591603](https://github.com/mr-samani/ExpParser/actions/runs/47619591603) passed the library build, all 16 unit tests and Angular demo build. The consumer runtime still resolves npm `ngx-exp-parser@1.0.2`; the fix is not integrated or released yet. Do not claim the survey runtime now has this correction.
- Next: validate the ExpParser PR CI, merge/release through the library's normal owner-controlled process, update the consumer dependency/lockfile, then add a survey-runtime integration fixture that proves the corrected behavior on the installed package. The separate JavaScript-vs-MathJS `expressionCaseSensitive` execution-mode parity remains unresolved.

- Consumer regression CI after the documentation update also passed: [run 47619548511](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47619548511), 87 test files, 594 passed and 1 skipped. This verifies the existing consumer dependency (`ngx-exp-parser@1.0.2`) only; it does not execute the unpublished upstream fix.


## Default legacy evaluator mode and remaining JS-semantic gaps — 2026-12-06

- Both archived `PREVIUOS_SOURCE/assets/appconfig.json` and `appconfig.production.json` set `expressionCaseSensitive: false`. Therefore the archived default/production path is JavaScript `new Function` with the five custom functions plus `Math` and `Date`; the MathJS branch is an alternate configuration, not the default in those checked-in configs.
- The upstream loose-equality patch addresses one mismatch only. Further source comparison shows the current parser still differs from default JavaScript in several areas: logical `&&` / `||` currently normalize to booleans rather than returning the selected operand; relational comparisons do not perform JavaScript coercion for mixed types; member-function calls such as `Math.round(...)` are not supported by the current parser grammar. These require an explicit, safe compatibility design and captured real expressions before changing evaluator defaults.
- Latest consumer CI after the upstream status update: [run 47619700571](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47619700571) passed production build, bundle attribution, 87 test files, 594 passed, 1 skipped and opt-in runtime benchmarks. This still tests pinned npm `ngx-exp-parser@1.0.2`, not the pending upstream PR.


## RetailAudit product-scoped upload adapters — 2026-12-06

- Added `RetailAuditFileUploadScope`: binds uploads to the product ID as the coordinator's answer-instance key, maintains the product-local answer draft, projects only completed server uploads, and prevents another product scope from retrying/cancelling/removing its uploads.
- Added `RetailAuditVoiceUploadScope` and extended the coordinator's voice methods with an optional answer-instance ID. Recording state, completed voice references and replacement of a prior recording are isolated by product.
- Added regression coverage for two independent product file answers, cross-product operations, removal from the owning draft, and two independent voice recordings/references.
- Verified by [GitHub Actions run 47648431838](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47648431838): production build and bundle attribution passed; 89 test files, 621 passed, 1 skipped; runtime benchmarks completed.
- These are tested runtime adapters, not a completed RetailAudit UI integration. The child editor still needs to instantiate the scopes, render FileUpload/VoiceRecord controls, restore initial answers, and persist the resulting child answers in product submission payloads. Live CDN/device verification remains deferred.
