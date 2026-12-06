# Next steps

**Updated:** 2026-12-06  
**Branch:** `docs/rewrite-foundation`

## Current implementation state

- **RetailAudit safety:** unsupported question types that happen to contain descendants are no longer treated as supported editors; they fail closed instead of falling through to a generic text input. A regression test covers this boundary.
- **RetailAudit:** each product has an isolated formula answer snapshot; descendants reset before the product's nested answers are overlaid, and product-specific dynamic fields/`retaliVariables` are scoped without leaking sibling values. Scalar child answers are no longer mistaken for option IDs. Child completion now reuses canonical scalar validation for email, phone/mobile, national code, date bounds, custom masks, decimal precision and numeric bounds; selected choices must resolve to visible options. Emoji now uses archived imageUrl option assets and single-choice semantics; Rating restores the configured Star/Like/Heart glyph, archived 0–100 defaults, cumulative fill and optional clear behavior; static SkuCount child questions now initialize legacy SelectedSkuItem rows and validate required totals; Location children accept validated latitude,longitude,zoom values. Remaining: other specialized child controls, formula parser/function parity and live backend restore fixtures. HasPriority now preserves selected order, supports move-up/down and enforces its configured maximum.
- **Matrix_Dynamic:** row-major layout, responsive semantic table, supported cell controls, row/column visibility and archived pixel widths are connected. Invalid column counts, missing/duplicate child identities and incomplete rows now fail closed instead of rendering shifted cells. Container questions remain answerless; required leaf cells validate individually and Matrix_MultiNumeric honors configured bounds. Exact visual parity remains open; formula-driven option-title interpolation now updates reactively from immutable definition text.
- **Renderers:** Chart, Location, Captcha and HtmlFrame are now lazy-registered. Chart uses its dedicated dynamic-data mode and 1,000-record request; its current accessible bar/data-table view is not full Highcharts parity. Location supports manual coordinates and browser GPS with the legacy answer format but not the archived map dialog. Captcha restores the BotDetect challenge and server validation contract; browser challenge verification is not yet run. HtmlFrame sanitizes and displays the archived HTML content and sticky positioning.
- **RetailAudit restore/submission:** added nested Group/Matrix/Matrix_Dynamic serializer fixtures proving source-order flattening, hidden-descendant omission and fail-closed rejection of restored children absent from the compiled definition. CI run [47613990580](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47613990580) passed build, bundle attribution, tests and opt-in runtime benchmarks. This does not replace live backend restore/save round-trip verification.
- **Submission/API:** final submit and policy-gated temporary-save controls use RuntimeSubmissionCoordinator; complete final, temporary and partial-payment JSON goldens remain active. Accepted final/partial saves trigger best-effort ExpressionTracker requests. ABP message/details/code/validationErrors survive normalization. Accepted final saves navigate to a dedicated result route with tracking code, server message, return-to-form action and safe HTTP(S)-only redirect handling. Active global-variable URL placeholders are expanded from the accepted evaluation and only the original survey query string is forwarded. Final and payment-partial acceptance now writes the archived `_ga2` participation marker. Successful temporary saves resume an existing browser recorder; the next successful voice upload removes the superseded upload so exactly one voice file is serialized. KBrowser device-file cleanup after accepted final save is implemented, and the archived voice MIME/fileId contract is preserved. The archived Xamarin start/stop protocol is wired into VoteComponent for AppConsts.isMobile through the application's authenticated HttpClient interceptor; full voice-token fields are preserved and native fileUniqueId is submitted without TUS upload. Live mobile-device verification remains open. Live backend save/restore/ExpressionTracker round-trip verification also remains open. Source-aligned PollQuota option disabling, remaining-count aggregation and canonical deselection are now implemented.
- **RetailAudit product save:** saving a child editor now persists the freshly evaluated product-local `retaliVariables` from that product's formula projection, while retaining restored variables when no formula context is available. A focused regression test locks the projection/fallback precedence.\n- **Payment:** Angular host UI, API adapter, partial-save ordering, transaction creation, SignalR provider/reconnect, server validation and canonical answer bridge are connected. Payment remains outside the generic renderer registry; live gateway verification remains deferred.
- **FileUpload/VoiceRecord:** transport runtime, upload coordinator and Angular host composition exist. Live CDN/Voice staging and browser verification remain deferred by project-owner direction.

## Active execution order

1. Complete API-004/005 remaining work: verify the Xamarin recorder on a real hybrid device and complete live backend save/restore/ExpressionTracker round trips; KBrowser final-save cleanup is implemented. PollQuota option disabling, remaining-count aggregation and canonical deselection are now implemented against the archived contract.
2. Finish remaining specialized RetailAudit child renderers and complete nested restore/edit/submit fixtures. Emoji image options now use their archived option settings. HasPriority ordering controls and maximum-count validation are now source-aligned. Matrix option-title interpolation is now connected to reactive option-title signals.
3. Complete exact Chart type visuals and Location map selection only if the required runtime/provider is approved; preserve current accessible fallbacks otherwise.
4. Complete SESSION-002 formula preprocessing and legacy scope alias parity using archived expressions as fixtures. Vote formula comparisons use strict `===` and `!==`; loose equality operators are not a compatibility requirement. A real `FormulaEngineService` integration fixture verifies numeric/string and boolean/number comparisons remain type-strict. The archived evaluator remains the behavioral oracle for token normalization, aliases, property access, missing values, logical operators and supported functions. The checked-in production configuration selects the JavaScript evaluator mode; do not reintroduce `new Function` or `eval` into the rewrite. Remaining: build captured production-expression differential fixtures and complete the safe parser/function compatibility work without changing the strict equality contract.
5. Continue FileUpload/VoiceRecord host renderer parity when CDN/device staging is reopened.

## Explicitly deferred

Per the project owner's direction, do not prioritize these until requested:
- Luxon / Angular debug-node import-chain attribution.
- Chromium E2E setup.
- Live CDN and Voice staging verification.

The normal production build, Vitest suite and existing runtime profile benchmarks remain part of CI; that does not reopen the deferred browser/CDN work.

## Latest verified CI

Latest verified CI: [run 47619700571](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/47619700571) passed production build, bundle attribution, small/medium/large runtime profiles and all tests: 87 test files, 594 passed, 1 skipped. This run includes source-derived wrapped-token substitution fixtures, legacy formula token-pipeline and exact-normalizer checks. Vote comparison semantics remain strict (=== / !==); loose equality is explicitly out of scope. It also includes RetailAudit restore/serialization and specialized renderer regressions. Bundle attribution still reports an initial bundle of 1.04 MB and npm reports one High severity vulnerability; neither was addressed in this milestone.

## RetailAudit image-choice controls — 2026-12-05

- Added image-backed option rendering for UniqueSelectWithImageOptions and MultiSelectWithImageOptions inside the RetailAudit child editor. Single-select and multi-select interactions keep the existing canonical selectedOptionIds/answer serialization shape.
- Added accessible pressed-state buttons, lazy image loading, responsive wrapping, and optional-answer clearing. Existing Emoji-specific presentation remains separate.
- Added regression coverage for image URL projection, single/multi selection state and child-tree validation. Browser visual parity remains unverified and is still covered by the existing deferred browser-E2E gate.


## Strict comparison contract correction — 2026-12-06

The owner explicitly rejected loose equality for Vote. The consumer-level FormulaEngineService regression now verifies that 1 === "1" and true === 1 are false, while the corresponding !== comparisons are true. Do not modify or depend on the separate ExpParser loose-equality proposal. Continue formula compatibility work only where it does not weaken this strict contract.
