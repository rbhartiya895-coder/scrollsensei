# Sarvam test budget

Estimate for one full signed-in test run on `scrollsensei-test`. Pay-as-you-go rates from the [Sarvam pricing page](https://docs.sarvam.ai/api/getting-started/pricing), read 28 December 2026, excluding GST. Character counts are estimates, not measured usage. **Approved on 28 December 2026 with a hard limit of ₹100. The run used about ₹24 before GST**, see the [runbook](release-runbook.md).

| Step | Assumed usage | Rate | Estimate |
| --- | --- | --- | ---: |
| PDF parse | 2 PDFs, 3 pages each | ₹0.50 per page | ₹3 |
| Lessons, Sarvam 105B | 2 lessons, up to 2 attempts each | ₹10 in, ₹25 out per 1M tokens | under ₹1 |
| Translation, Mayura | 3 languages, about 4,500 characters each | ₹2 per 1,000 characters | ₹27 |
| Narration, Bulbul v4 Flash | 5 tracks, about 1,800 characters each | ₹2 per 1,000 characters | ₹18 |
| Voice recall and Dictate | 4 clips of 25 seconds | about ₹0.50 per minute | ₹1 |
| Recall feedback, search, Prism review | up to 10 short requests | ₹2 to ₹25 per 1M tokens | under ₹1 |
| **Expected total** | | | **about ₹51** |

Proposed hard stop: **₹100 excluding GST**, about ₹118 with 18% GST. That leaves room for one repeat of the costliest steps. Testing stops at the cap or at any billing error.
