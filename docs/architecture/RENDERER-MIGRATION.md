# Renderer migration status

**Updated:** 2026-12-06  
**Branch:** `docs/rewrite-foundation`

## Implemented

- **HtmlFrame:** sanitized legacy HTML content, question numbering and sticky-position behavior.
- **Chart:** lazy renderer, dedicated dynamic-data registration mode, 1,000-record request limit, expression-filter refresh, accessible data visualization and table.
- **Location:** validated manual latitude/longitude/zoom entry, browser geolocation and the archived `latitude,longitude,zoom` answer serialization.
- **Captcha:** BotDetect HTML/script challenge loading, challenge ID extraction, server-side validation endpoint and canonical answer serialization containing both `answer` (validation GUID) and `validationKey`.
- **Matrix_Dynamic:** row-major layout, supported cell controls, row/column visibility, per-form child identity checks, cell-level required/numeric validation and reactive formula-driven option-title interpolation.
- **RetailAudit:** product-local answer/formula context, dynamic field namespacing, per-product `retaliVariables`, computed child variable persistence, active visibility/EndForm projection and source-aligned numeric/choice child controls. DynamicAnswer children now use the authenticated dynamic-data request/controller lifecycle, including restored selection, filter refresh, search, selection, optional clearing and required-answer validation.
- **Submission:** final and policy-gated temporary controls, partial-payment orchestration, complete final/temporary/partial JSON goldens, best-effort ExpressionTracker after accepted final/partial saves, and structured ABP error display.

## Known parity limits

- Chart currently presents a horizontal-bar data view and accessible table; it does not reproduce every archived Highcharts type (pie, gauge, spline, area) pixel-for-pixel.
- Location supports coordinates and GPS but does not yet restore the archived interactive map/tile picker.
- Captcha uses the BotDetect server-generated challenge and script include. A real browser challenge/validation round trip has not been executed.
- Some specialized RetailAudit child renderers remain open; reactive option-title interpolation is implemented.
- FileUpload/VoiceRecord continue to use host upload/recording ports. The browser path preserves archived audio/ogg metadata, both voice file IDs survive DTO construction, and KBrowser device-file cleanup runs best-effort after accepted final saves. Xamarin/native recorder integration and live CDN/Voice staging remain deferred by the project owner.
- Payment host integration and SignalR provider are connected, but Payment remains outside the generic renderer registry pending live gateway/browser parity.
- Exact quota policy UX, submit-result redirects/actions, live backend save/restore/ExpressionTracker round trips and full formula parser/function parity remain open.

## Verification

Latest verified CI: [run 46257372968](https://github.com/mr-samani/pendargan-survay-runtime/actions/runs/46257372968) — production build and bundle attribution passed; 84 test files, 557 tests passed, 1 skipped; small/medium/large runtime profiles passed.

Chromium E2E, live CDN/Voice staging and import-chain tracing remain deferred per owner direction.


## RetailAudit child-renderer boundary

The product editor supports scalar, choice/image-choice, Emoji, Rating, HasPriority, static/dynamic SKU, Chart, Location, Matrix, Matrix_Dynamic, Group, DynamicAnswer, sanitized HtmlFrame, RecordsOtherForms and server-validated Captcha children. Captcha keeps its own challenge lifecycle and persists only the server-issued validation GUID plus challenge key; restored valid tokens render as verified. Save is deliberately blocked when a visible child has no concrete editor. FileUpload, VoiceRecord, Payment, Captcha and OpenPopUpSection remain host-bound gaps in the nested product editor; they must be integrated with their respective upload, recorder, payment, CAPTCHA and nested-navigation contracts before being advertised as supported. The generic question registry must not be used as a substitute for these product-scoped contracts.


## Exhaustive question-type inventory

The generated `FormQuestionTypesEnum` contains 42 concrete question types. The generic lazy renderer registry now explicitly classifies all 42: 39 have concrete lazy renderer registrations and are loaded by the registry coverage test; FileUpload, VoiceRecord and Payment are explicitly classified as Vote-host-integrated types and are intentionally not registered as generic question components. A regression test asserts that the renderer and host-integrated sets are disjoint and exactly cover the generated enum, so a newly generated question type cannot silently fall through unclassified.
