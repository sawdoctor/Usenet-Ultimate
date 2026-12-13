# Newznab GUID migration (opt-in)

The legacy Newznab GUID is the first 40 base64url characters of the title and link, which can discard distinct releases sharing the same initial 30 UTF-8 bytes.

Set `UU_NEWZNAB_STABLE_GUIDS=1` before starting UU to opt in to SHA-256 identifiers of the complete title and original link. Both interactive searches and RSS use the same policy for the lifetime of the router. Identical title/link pairs deduplicate; different links remain distinct. The existing limit, ordering, signed grab references, health checking and fetch guards are unchanged. Link or title changes can still change identity. No credentials or raw URLs are emitted by the new identifier.

**Default is legacy compatibility.** Enabling or disabling the option changes IDs; Arr clients may rediscover existing releases or lose continuity with old history/blocklist identities. This is not a migration of Arr databases. Do not toggle on a production installation without reviewing the client state, disabling RSS/automatic acquisition for the transition, and planning a controlled rollout. Do not reset history or blocklists. Avoid concurrent live tests against shared indexer accounts. The default retains the old collision behavior pending an approved migration. No new searches or downloads are necessary to verify the fixture tests.
