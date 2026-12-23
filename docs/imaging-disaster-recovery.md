# Imaging disaster recovery

R2 remains the only active storage. AWS is not provisioned or contacted by this change.

Future configuration (server only):
- IMAGING_AWS_ARCHIVE_ENABLED=false (default)
- IMAGING_AWS_ARCHIVE_REGION=eu-south-1 (proposed)
- IMAGING_AWS_ARCHIVE_BUCKET=<private bucket>

The policy module only parses configuration; enabling it does not yet start replication.
Before activation implement a durable, idempotent replication queue after successful primary upload, bounded-memory transfer, SHA-256 verification against the original, retry and alerting, and a tested emergency restore procedure. Write directly to S3 DEEP_ARCHIVE; no automatic hot tier promotion. Restore only on authorized emergency request. Typical restore time 12–48 hours. Minimum billing duration 180 days; retrieval and requests incur charges.

Use private bucket, encryption, versioning, least privilege and separate backup credentials. Do not copy temporary chunks or incomplete uploads. Keep clinical identifiers out of operational logs. Define retention and lawful deletion before activation; no automatic indefinite retention of personal data. No production credentials in repository. Test with synthetic files in isolated storage first.
