# ABP API response contract

## Observed legacy contract

The archived client reads IResponse<T>.result for GetVoterForEdit and GetVoterFormQuestionAndAnswerDetail before passing the DTO to the converter. The rewrite's generated GetVoterFullDetail.fromJS expects the DTO itself, not the ABP envelope. Passing the envelope directly therefore produces a model without formSections and makes a valid saved response look empty.

## Rewrite behavior

- VotingService unwraps { success: true, result: T } before generated DTO hydration for edit, answer-detail and reserved-GUID restore endpoints.
- Direct DTO responses remain supported for non-ABP hosts.
- A failed ABP envelope throws AbpBusinessError; it is not converted into an empty DTO.
- A successful ABP envelope without a non-null result is rejected.
- Result-only envelopes are unwrapped for compatibility.

## Submission failures

CreateOrEditVoterAndDetailsTask returns an ABP business envelope separately from the generated result DTO. The service and runtime preserve success, error.message, error.details, error.code and error.validationErrors.

RuntimeSubmissionError carries these fields for both HTTP-200 business failures and transport failures. Hosts can use the backend code to select quota/policy recovery without parsing translated message text. Unknown codes must remain opaque; do not invent a mapping from numeric codes.

## Remaining work

This contract fix does not complete quota policy UX, all post-submit actions, or live backend round-trip verification. Those require source-verified semantics and/or a configured backend fixture. Final, temporary and Payment partial saves continue to share the archived CreateOrEditVoterAndDetailsTask endpoint, with the temporarySave / partial-payment metadata selecting the workflow.
