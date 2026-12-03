# Corgi 13F

Current private release: **0.7.0**.

This private Twenty app provides one native **13F** workspace for reviewing
firms and their holdings. Users can search by firm, ticker, issuer, CUSIP, or
CIK; select an as-of date; inspect a firm's positions and filing history; and
reverse-search a security to find every holding firm.

Target-fund results preserve the normalized dictionary provenance. Peer funds,
reference assets, portfolio constituents, and the target fund itself remain
separate relationship groups, with source, confidence, rank, weight, rationale,
and mapped portfolio exposure shown where available. A ticker with no target
matches still falls through to the ordinary firm/security search.

Comparable-firm results default to peer-fund exposure descending rather than
filing date. The table can be filtered by outreach status, CRM mapping, mapped
ticker, relationship, contact method, peer or mapped exposure, portfolio value,
AUM, position count, total contacts, and last-contacted date. Every supported
metric can be sorted in either direction, filtered counts stay separate from
the full-result peer-fund contacted summary, and invalid range input fails
closed. Company record pages provide a compact ticker/relationship filter and
exposure-aware sort for relevant Corgi funds. All filtering and sorting uses the
already loaded result set; it does not issue a request per row.

The website 13F bounded context owns the canonical filing and holding records.
The CRM stores no copies of that dataset and exposes no document or download
surface. An authenticated Twenty logic function proxies a fixed set of
read-only requests so the website credential never reaches the browser.

Linked Company records receive a read-only `thirteenFFirmId` projection. It is
used only to conditionally show **View 13F holdings**; unlinked companies have
no 13F action.

## Application variables

- `CORGI_THIRTEEN_F_API_BASE_URL`: website origin serving the internal 13F API.
- `CORGI_THIRTEEN_F_API_READ_TOKEN`: secret bearer credential for that API.
- `CORGI_THIRTEEN_F_WORKSPACE_ID`: only Twenty workspace allowed through the
  proxy.

## Local validation

```bash
yarn install
yarn lint
yarn typecheck
yarn test
yarn twenty dev:build
```

Applying the app to a Twenty workspace and setting its variables are separate,
explicitly approved release steps.
