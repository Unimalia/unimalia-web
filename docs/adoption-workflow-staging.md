# Adoption workflow — draft, isolated staging only
## Confirmed product rules
- A verified association has free Premium for each identity linked to an animal in its care awaiting adoption, without a time-based expiry. No paid association subscription is created.
- The entitlement does not end at application, reservation or candidate selection. End it only at authorized and completed transfer.
- The same animal identity and history transfer to the new owner; no duplicate identity. The adopter's Premium continuation/renewal window begins at actual transfer. If it is not renewed, the identity becomes free; history is retained subject to applicable policy. A qualifying paid renewal is credited to the originating association.
- Adoption and applications are free and never conditional on Premium. Confirm exact renewal window, amount, first/subsequent renewal attribution, refunds/cancellations and accounting/contract arrangements before billing.
## This draft
- App flag UNIMALIA_ADOPTION_APPLICATIONS_ENABLED is false by default. Existing public listings and local favorites remain accessible. Apply scripts/adoption-workflow-staging.sql only after verifying actual types and constraints in an isolated database. SQL installs separate membership, application and message tables and scoped server-only RPCs.
- Manual administrator approval of a shelter member is mandatory; no metadata/self-service escalation. No external email or notification is sent; users inspect requests in their area.
- An approved application means selected candidate, not final adoption. No listing is marked adopted and no animal ownership or Premium column is modified. No billing changes.
- Privacy launch gates: establish controller/recipient responsibilities, lawful basis, notices, retention/deletion schedule for rejected/withdrawn applications and messages, authorized administrator review, access/export and deletion processes, moderation/report abuse, and account deletion handling. No attachments or contact details required. Test synthetic accounts only.
## Transfer and entitlement implementation gate
Inspect actual shelter-to-animal link, custody ownership model, animal identity IDs, grants, pending claims, current Premium fields, payment webhooks, clinic historical access and protected data before mutating anything. Design a dedicated verified association-to-identity mapping (unique animal per active custody), finalization transaction locking listing, identity and selected application, explicit adopter acceptance and association confirmation, expire pending invites and revoke former association grants (unless separately authorized), preserve historical records and association attribution. Prevent competing transfer and identifier duplication. Do not reuse the existing clinical claim flow without checking its automatic grant behavior. Transfer and billing are not executed in this draft.
## Acceptance cases
- Anonymous or unverified account cannot create/read/write; unauthorized direct RPC calls denied.
- Other applicant, other shelter, revoked member, changed listing association cannot read or modify another application's thread.
- Listing unavailable or no approved member rejects submission; duplicate application returns same ID; one selected candidate; withdrawal terminal; concurrent actions consistent.
- Message length/rate limits, status transitions, no private user ID/email in response; protected conversation shown as plain text.
- Test association-generated Premium remains active after elapsed time and candidate selection; final transfer retains identity and history; expiry and renewal attribution tested only after verified transfer/billing implementation.
- No production migration until staging test results and policy/retention approval.
