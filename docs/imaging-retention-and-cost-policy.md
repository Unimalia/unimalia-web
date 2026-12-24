# Imaging retention and cost policy — proposed, not activated

No automatic deletion, billing change, AWS activation or lifecycle rule is authorized by this document alone.

## Retention
- Owner-only archive: animal lifetime plus six calendar months from authenticated, rectifiable death declaration; optional 12-month renewals, subject to lawful basis and notice.
- Professional records: proposed ten years from service as a prudential default, not a universal statutory obligation. Apply applicable regional, professional, contractual and specific record obligations and litigation holds. Unknown provenance or dates block deletion.
- Owner access expiry does not delete professional records. Maintain independent lawful retention claims for each object; physical deletion only when all claims expire and no hold exists.
- Incomplete uploads: proposed seven days inactivity; exclude active or finalizing sessions and reconcile object/session state before cleanup.
- Notices 30 and 7 days before expiry; export originals; no fee for exercising applicable GDPR rights. Death corrections cancel pending deletion.
- Backup deletion coordinated with primary retention, including versions and restore procedures.

## Legal release gates
Review FNOVI art. 32 guidance, Italian Civil Code arts. 2946/2947, GDPR arts. 5,6,13,15,17,28,32, regional rules and special record types with counsel. Define controller/processor roles, DPA, lawful bases, subprocessors, transfers, data locations, notices and documented retention schedule. No claim of legal certification. Existing records must not be retroactively deleted without review.

## Cost controls
R2 Standard for active records; evaluate Infrequent Access after six months based on actual access frequency, 30-day minimum and retrieval charges. Cloudflare published Dec 8 2026 Standard increase to USD 0.0185/GB-month in 2027; IA USD 0.01/GB-month plus USD 0.01/GB retrieval. Source https://developers.cloudflare.com/changelog/post/2026-12-08-r2-pricing-update/
AWS Deep Archive remains disabled, emergency-only future copy; verify Milan regional pricing, object overhead, minimum 180-day duration and restore/transfer charges before activation.
Measure actual bytes, requests, retrieval, compute, backups, support and tax before setting tariffs. Consider included professional storage quota and optional paid extra storage/owner archive renewal; no retroactive or automatic charges, no payment barrier to statutory rights or mandatory retention.
Do not duplicate owner and professional objects merely for access separation.

## Implementation gates
Inventory schema and provenance; retention claims and holds; authenticated death/rectification; dry-run candidate report with reasons and no personal data in logs; export and notifications; authorization and race tests; cost telemetry; explicit approval before enabling deletion, lifecycle changes or billing. No production data used for tests.
