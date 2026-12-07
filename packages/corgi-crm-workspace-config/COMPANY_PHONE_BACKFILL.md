# Company phone backfill

This guarded backfill copies valid legacy `company.firmPhone` values into the
native `company.phones` field. It never changes `firmPhone`, never overwrites a
populated native phone, reports invalid legacy values in the protected preview,
and applies each write with the previewed `updatedAt` value as a compare-and-set
condition.

## Release order

1. Deploy the CRM server/worker revision and run the workspace metadata
   bootstrap. It must create and verify `company.phones` plus the dialer outreach
   fields before either the phone backfill or CRM app install.
2. Preview, review, and apply this phone backfill.
3. Install the external Corgi Dialer package and verify its `dialerCall` object
   is active.
4. Publish and install Corgi CRM app `1.5.0`. Its least-privilege role references
   the Dialer-owned object and therefore must not be installed before step 3.

The phone backfill and Dialer package do not depend on each other, but this
ordering makes the reviewed data migration finish before event projection is
enabled.

## API-key metadata bootstrap

When a browser administrator session is unavailable, the narrowly scoped
metadata bootstrap CLI accepts the workspace administrator API key. It resolves
`currentWorkspace` with that key, requires an independently supplied exact
workspace UUID, and then exposes only metadata object reads plus field
create/label-update operations. The existing broader experience rollout still
requires its administrator session and is unchanged.

```bash
cd packages/corgi-crm-workspace-config
export CORGI_CRM_API_URL=https://crm.corgiinvest.com
export CORGI_CRM_API_KEY='<administrator API key>'
export EXPECTED_CRM_WORKSPACE_ID='<independently verified Corgi ETF workspace UUID>'

node --experimental-strip-types src/metadata-bootstrap-cli.ts \
  --expected-workspace-id "$EXPECTED_CRM_WORKSPACE_ID" \
  --confirmation BOOTSTRAP_TERRITORY_CRM_METADATA
```

The command creates only missing fields from the declared metadata contract,
normalizes only their declared labels, and performs a full readback convergence
check. A wrong tenant, inactive workspace, missing metadata permission,
incompatible existing field, failed create, or incomplete readback stops the
operation. Rerunning after success reports `metadataMutations: 0`.

## Preview

Use either an administrator session token in `CORGI_CRM_ACCESS_TOKEN` or the
workspace administrator API key in `CORGI_CRM_API_KEY`. A session receives the
full current-user, membership, non-impersonation, and permission preflight. An
API key receives an API-key-compatible `currentWorkspace` preflight and must
resolve to the exact active **Corgi ETF** tenant; the protected preview pins that
workspace UUID for apply. `RUNNER_TEMP` must be a private temporary directory,
and the preview file must not already exist.

```bash
cd packages/corgi-crm-workspace-config
export CORGI_CRM_API_URL=https://crm.corgiinvest.com
export CORGI_CRM_API_KEY='<administrator API key>'
export RUNNER_TEMP='<private runner temp directory>'

node --experimental-strip-types src/company-phone-backfill-cli.ts \
  --manifest "$RUNNER_TEMP/company-phone-preview.json" \
  --expected-company-count 7138
```

`7138` is the read-only preflight count observed on 2026-12-07. It is an
example, not a default: every run requires the operator to supply the exact live
count. Review the entire protected manifest, including every invalid value, and
retain the printed `auditHash`.

## Apply the reviewed preview

Use the exact reviewed manifest and audit hash. The journal path and its `.lock`
path must not already exist. A changed company count, changed source value,
populated native phone, updated record timestamp, different tenant, or different
preview hash fails closed.

```bash
export REVIEWED_PHONE_AUDIT_HASH='<sha256 printed by preview>'

node --experimental-strip-types src/company-phone-backfill-cli.ts \
  --apply \
  --manifest "$RUNNER_TEMP/company-phone-preview.json" \
  --reviewed-audit-hash "$REVIEWED_PHONE_AUDIT_HASH" \
  --confirmation APPLY_COMPANY_PHONE_BACKFILL \
  --journal "$RUNNER_TEMP/company-phone-apply.jsonl"
```

The journal is flushed after every successful company patch and ends with a
completion record. Any partial failure requires inspection of that journal and a
fresh preview; do not reuse a non-empty journal.
