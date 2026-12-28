# Prism targeted recall review

## API contract for Claude

Call `POST /api/lessons/{lessonId}/review` after a reader explicitly requests a review exercise for their edited or confirmed Voice Recall transcript. Leave the existing feedback action intact. The route requires an authenticated profile with access to the saved lesson and a valid same-origin request.

```ts
await fetch(`/api/lessons/${lessonId}/review`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ transcript: "I will read a page after my morning tea.", language: "en" }),
});
```

Use [shared types](../src/lib/lessons/review-contracts.ts). The transcript must contain 15–1,200 characters after trimming. Before sending, disclose that the transcript and summary fields go to Sarvam to select an exercise.

- `200 {"mode":"targeted","takeawayIndex":1}` means display the second chapter takeaway and ask the reader to apply it in a concrete example or explain it again. The index is zero-based and follows the saved order, which translations preserve.
- `200 {"mode":"general"}` means offer a neutral exercise such as re-reading the takeaways and describing how the chapter applies to the reader. This response includes confident general-review decisions and cases where Prism is uncertain.
- `503 {"code":"paused","message":"Targeted recall review is paused."}` means keep the feature unavailable. Other errors return a neutral message. Keep the rest of Voice Recall usable on every failure. `409` indicates an in-flight review. `429` indicates limited capacity. Never retry automatically.
- Events and copy should describe this as optional practice. These recommendations do not affect correct answers, quiz scores, completion, streaks or Elo.

These response examples are synthetic fixtures. The backend selects an exercise using Prism. Claude owns presentation and localization of the exercises.

## Access, limits and verification

Prism uses `POST /v2/systemone` with model `sarvam-prism`, one fixed choice question and four choices. It can refer to one of the three takeaways only when the validated winning probability reaches 0.90. Invalid responses fail safely. The browser never sees the provider's probabilities. The server sends only the confirmed transcript, language, chapter title, topic and three takeaways. ScrollSensei stores the reservation status and never stores the transcript or Prism result for this feature. Before using real transcript data, verify Sarvam model-training and retention settings. [Prism documentation](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism) · [Sarvam data controls](https://docs.sarvam.ai/api/platform/faq)

Migration 014 extends the service-only lesson AI reservations with three reviews per owner and 30 app-wide per rolling 24 hours, one active review per owner and four active globally. Failed reservations count. Provider timeout is 15 seconds. The route requires both `ENABLE_LIVE_AI=true` and `ENABLE_PRISM_REVIEW=true`. Both remain false in production. Migration 014 follows 013 and must be checked on the actual target project before applying.

Three approved live development requests ran with no retries and original synthetic text. An English misconception targeted the expected second takeaway (250 input tokens). A vague English recall and an accurate Hindi recall returned general review (226 and 245 input tokens). This verifies the decision path and account access, with limited language and pedagogical coverage. The production count remains six verified organizer categories. Prism is listed separately by the organizer, but an accepted score needs organizer confirmation. [Hackathon scoring rules](https://www.sarvam.ai/year-end-hackathon#points)
