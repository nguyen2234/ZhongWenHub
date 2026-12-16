# KH03–KH09 Browser QA Evidence (Disposable DB)

Date: 2026-12-13. Environment: `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`, isolated SQL Server database; API 5019 (Testing), FE 5180. The development and production databases were not used for writes.

## Verified browser journeys

- Teacher `teacher.hung.demo@zhongwenhub.edu.vn` created `KH39 E2E HSK3 Free`, saved draft, and submitted it for approval. Content Manager `content.lananh.demo@zhongwenhub.edu.vn` reviewed and approved it. Student `student.an.demo@zhongwenhub.edu.vn` saw the approved package, enrolled free, and received an active class link.
- SQL read-back confirmed package `4AB57ADF-685D-4523-8902-099AEEE2A3BA` is `OPEN`; enrollment `823807B1-C1A5-45BA-8109-4396D7ECFA2E` is `APPROVED` and linked to class `E1236C9B-1F43-418F-8B37-1C08F0A73DDE`.
- Teacher created and submitted `KH39 E2E Paid Sandbox` at 100,000 VND. A separate Content Manager session approved it. The Student UI displayed the payment-gated workflow and did not offer free enrollment.
- The disposable DB had no bank configuration. Added a clearly fake, disposable-only VietQR config (`0000000000`, `SANDBOX TEST`) to enable the real UI order flow. Student UI created order `ZWHQR202612125C268944`, amount 100,000 VND, `PENDING`. SQL read-back confirmed zero package enrollments for this order while pending.

## Remaining acceptance work

- No transfer was claimed and no payment was confirmed. The sandbox order remains pending; this avoids fabricating a payment. Admin reconciliation after verified transfer therefore remains untested.
- Full KH01–KH09 criteria, including the complete required browser matrix and any phase-specific regression, must be checked against Master Issue #39 and linked issues before final acceptance. Existing unit/build/lint regression passed as previously recorded, but this browser journey alone does not establish full acceptance.
- Do not close KH issues or Master Issue #39 on this evidence alone.

## Basic course acceptance — 2026-12-15

- PASS on an isolated Testing database. Separate Teacher, Content Manager and Student browser sessions created a draft, submitted it, approved it and enrolled the student for free. Re-login displayed the approved enrollment. SQL read-back showed OPEN / APPROVED / ACTIVE for package, enrollment and membership.
- Fixed missing linked-class enrollment, stale detail responses and payment retry keys. Paid course fulfillment and duplicate prevention are covered by focused payment unit tests. SQL integration for payment concurrency and teacher enrollment passed 8/8 using the command recorded in P07_FINDINGS.md.
- Frontend `bun test src/tests/student-teaching-packages.behavior.test.ts` passed 4/4. The complete KH acceptance matrix and live payment settlement remain unverified, so the master and child issues remain open.
