# JANSETU AI Firestore Security Specification

## 1. Data Invariants
1. User profiles under `/users/{userId}` can only be read or modified by the authenticated owner whose `request.auth.uid == userId` and `email_verified == true`.
2. Datasets under `/datasets/{datasetId}` and their subcollection `/datasets/{datasetId}/cases/{caseId}` belong strictly to `ownerId == request.auth.uid`.
3. Every `DatasetTestCase` must reference an existing parent `/datasets/{datasetId}` owned by `request.auth.uid`.
4. Executed test runs under `/test_runs/{runId}` and their results `/test_runs/{runId}/results/{resultId}` belong strictly to `ownerId == request.auth.uid`.
5. Once a `TestRun` reaches terminal status (`COMPLETED` or `FAILED`), its evaluation metrics cannot be forged or mutated via client update.
6. All `createdAt` and `updatedAt` timestamps must match `request.time` on creation/update and `createdAt` and `ownerId` are immutable.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read on `/test_runs/run_1`**: Missing `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified email write on `/datasets/ds_1`**: `email_verified: false` -> `PERMISSION_DENIED`.
3. **Identity spoofing on `/datasets/ds_1`**: `ownerId` set to another user's UID -> `PERMISSION_DENIED`.
4. **Shadow field injection on `/test_runs/run_1`**: Extra key `isAdminApproved: true` -> `PERMISSION_DENIED`.
5. **Blanket list scraping on `/test_runs`**: List query without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
6. **Oversized ID poisoning on `/datasets/{1500_char_id}`**: Fails `isValidId()` -> `PERMISSION_DENIED`.
7. **Orphaned subcollection write on `/datasets/nonexistent/cases/case_1`**: Parent missing -> `PERMISSION_DENIED`.
8. **Cross-tenant subcollection write on `/test_runs/other_users_run/results/res_1`**: Parent `ownerId != auth.uid` -> `PERMISSION_DENIED`.
9. **Terminal state tampering on `/test_runs/completed_run`**: Attempting to update `passedCases` after `COMPLETED` -> `PERMISSION_DENIED`.
10. **Immutable field tampering on `/datasets/ds_1`**: Attempting to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Backdated timestamp spoofing on `/test_runs/run_1`**: `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
12. **PII cross-user read on `/users/other_uid`**: Reading another user's email/profile -> `PERMISSION_DENIED`.
