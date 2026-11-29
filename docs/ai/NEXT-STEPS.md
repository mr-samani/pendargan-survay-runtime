# Next steps

**Updated:** 2026-11-29  
**Branch:** `docs/rewrite-foundation`

## Current implementation state

- **RetailAudit:** product-local formula evaluation is implemented. Each product starts from an isolated answer snapshot, resets all descendant answers, overlays its own nested child answers and dynamic fields, evaluates using its own `retaliVariables`, and stores computed child global variables back into that product. Question/option visibility, EndForm, effective titles, Point, Point_NumericScale, NPS, Rating, Matrix_MultiNumeric and Matrix_MultiShortText child controls are integrated. Remaining: specialized child renderer parity, option-title interpolation, formula parser/function parity and full API restore fixtures.
- **Matrix_Dynamic:** row-major layout, responsive semantic table, supported cell controls, row/column visibility and archived pixel widths are connected. Container questions no longer require synthetic answers; required cells validate individually and Matrix_MultiNumeric honors configured numeric bounds. Exact visual parity and option-title interpolation remain open.
- **Renderers:** Chart, Location, Captcha and HtmlFrame are now lazy-registered. Chart uses its dedicated dynamic-data mode and 1,000-record request; its current accessible bar/data-table view is not full Highcharts parity. Location supports manual coordinates and browser GPS with the legacy answer format but not the archived map dialog. Captcha restores the BotDetect challenge and server validation contract; browser challenge verification is not yet run. HtmlFrame sanitizes and displays the archived HTML content and sticky positioning.
- **Submission/API:** final submit and policy-gated temporary-save controls are wired through RuntimeSubmissionCoordinator. Existing complete final, temporary and partial-payment JSON goldens remain active. Accepted final/partial saves trigger best-effort ExpressionTracker requests. ABP message, details, code and validationErrors survive normalization and are displayed. Exact quota policy UX, submit-result redirects/actions and live backend round-trip verification remain open.
- **Payment:** Angular host UI, API adapter, partial-save ordering, transaction creation, SignalR provider/reconnect, server validation and canonical answer bridge are connected. Payment remains outside the generic renderer registry; live gateway verification remains deferred.
- **FileUpload/VoiceRecord:** transport runtime, upload coordinator and Angular host composition exist. Live CDN/Voice staging and browser verification remain deferred by project-owner direction.

## Active execution order

1. Complete exact Chart chart-type visuals and Location map selection only if the required map runtime/provider is approved; preserve current accessible fallbacks.
2. Complete API-004/005 integration: source-verified quota decisions, remaining submit-result/redirect actions, and live backend save/restore/ExpressionTracker round trips.
3. Finish remaining specialized RetailAudit child renderers, Matrix option-title interpolation and complete nested restore/edit/submit fixtures.
4. Complete SESSION-002 formula parser, function and legacy scope alias parity using archived expressions as fixtures. Keep the full evaluator as the production oracle until differential parity is demonstrated.
5. Continue FileUpload/VoiceRecord host renderer parity when CDN/device staging is reopened.

## Explicitly deferred

Per the project owner's direction, do not prioritize these until requested:
- Luxon / Angular debug-node import-chain attribution.
- Chromium E2E setup.
- Live CDN and Voice staging verification.

The normal production build, Vitest suite and existing runtime profile benchmarks remain part of CI; that does not reopen the deferred browser/CDN work.

## Latest verified CI

[GitHub Actions run 46246047923](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/46246047923): production build and bundle attribution passed; 79 test files, 532 tests passed, 1 skipped. Small, medium and large runtime profiles passed.

