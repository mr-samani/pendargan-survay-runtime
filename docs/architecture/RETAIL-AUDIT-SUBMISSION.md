# RetailAudit submission compatibility

## Archived behavior

The source of truth is `PREVIUOS_SOURCE/app/vote/services/converter-data.service.ts`, specifically `changeRetailAuditToSectionLoop` and `getAnswerOfQuestion`, plus `SelectedSkuIteModel` and the RetailAudit child dialog.

The legacy converter clears the page containing the RetailAudit question and emits one repeated-section page for each eligible selected product:
- A synthetic `DynamicAnswer` answer is emitted first. It uses the RetailAudit question's backend ID, the product's `identificationCode`, and its `answerTitle`.
- The product's child questions follow. Matrix, Matrix_Dynamic and Group container nodes are flattened to their child questions before answer conversion.
- Every child answer carries that product's `dynamicDataRecordId`.
- `retaliVariables` becomes `variablesRepeatedSectionValue`; the top-level `variablesLastValue` is the merged sequence of per-product variables.
- Final and partial saves include only products with `formValid === true`. Temporary saves also include explicitly attempted incomplete products (`formValid === false`) but omit untouched products (`formValid === undefined`).

## Current implementation

`retail-audit-submission-serializer.ts` implements the product-row projection and is called by `buildSurveyRuntimeSubmission` when a section contains one RetailAudit question. It preserves the synthetic DynamicAnswer row, child question serialization, product dynamic-record IDs, repeated-section variables, and final/temporary inclusion rules.

The validation engine marks a required RetailAudit question invalid when any selected product has `formValid !== true`, recursively checking nested Matrix/Matrix_Dynamic/Group children. Optional RetailAudit questions do not reject incomplete product rows, matching the archived validator's required-only behavior. Restore now keeps nested descendants under their container parent rather than duplicating them as top-level siblings.

## Remaining work

- RetailAudit's V2 autocomplete/product selection and per-product child editor are connected to canonical renderer UI. The editor keeps an isolated immutable draft for each selected product.
- Restore-to-submit tests verify product IDs, child answer rows, nested Matrix descendants and exact JSON output. Complete final, temporary and partial-payment CreateVoterWithDetailsDto JSON goldens are in place; live backend round trips remain open.
- Multiple RetailAudit questions in one section are rejected explicitly because the archived conversion assumes a single RetailAudit question per section.
- The source migration does not claim full browser parity, exact Highcharts visuals, or the archived Location map dialog.


## Interactive selection migration boundary

The shared dynamic-data registration recognizes RetailAudit as its own `retail-audit-autocomplete` mode. It reuses the verified V2 autocomplete HTTP contract but remains distinct from DynamicAnswer single-selection and SkuCount_Dynamic record-ID initial-list behavior. The runtime controller implements duplicate policy, stable per-row identity, immutable per-product child-answer and retaliVariables snapshots, row-specific removal, and required/mandatory-completion validation. `RetailAudit` is now a lazily registered Angular renderer connected to canonical session state. Its editor drafts each product's nested child tree independently and only commits through the parent RetailAudit answer command. Restored rows receive internal IDs which are omitted by the serializer. Full specialized child-renderer and formula/visibility parity are not claimed.


## Duplicate product rows

RetailAudit product rows are identified by their row instance, not only by `identificationCode`. The serializer emits one repeated section per completed row even when two rows reference the same catalog record; each section carries only that row's child answers and `retaliVariables`. `variablesLastValue` follows row order and therefore reflects the last completed row, matching the legacy converter. A regression fixture covers two identical product IDs with different child answers and store variables.


## Runtime visibility projection in the child editor

The first Angular child-editor parity slice now reads `QuestionModel.runtimeVisibility` before the legacy `canShow` expression fallback, and reads `runtimeEndForm` plus `effectiveTitle`. Option visibility similarly prefers the active runtime projection over the legacy `canShow` flag. Hidden, inactive and ended nodes are omitted from the editor and do not impose required-child validation; a hidden selected option cannot satisfy a required choice. Matrix_MultiNumeric and Matrix_MultiShortText are explicitly handled as numeric/text child input types. This projection now re-runs the full formula evaluator separately for each selected product using that row's `retaliVariables`, dynamic-field aliases and nested child-answer snapshot. Descendant answers are reset before overlay, computed child global variables are stored back to the same product, and malformed/out-of-parent child references block saving.


The child editor also has source-aligned controls for Point (bounded range slider), Point_NumericScale/NPS (configured stepped scale), and Rating (star-value selector). Numeric child values are checked against their configured minimum and maximum during product completion validation. This does not yet cover every archived child renderer or browser-level parity.


## Product-local formula evaluation and child validation

The editor now creates a separate formula context for every product row. It resets all descendant Group/Matrix answer states before applying that row's nested child answers, preventing a sibling product's answer from leaking into the current evaluation. Dynamic fields are exposed only through the archived `Q{fid}.Data.{namespace}` namespaced aliases; bare field names are deliberately not published. Each product's `retaliVariables` are overlaid into its own loop scope, and evaluated child global variables are persisted back to that same row. Ambiguous, duplicate, unknown and out-of-parent child/option references produce diagnostics and prevent saving.

The child editor uses archived default ranges for Point (0–100), Point_NumericScale (1–5), NPS (0–10) and Rating (1–5), while configured minimum/maximum values take precedence. Matrix/Group containers do not require synthetic scalar answers; required Matrix_MultiNumeric and Matrix_MultiShortText cells are validated independently, and numeric cells enforce their configured bounds.

