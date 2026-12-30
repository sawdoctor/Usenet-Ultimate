<p align="center">
  <img src="ui/public/pwa-icon.svg" alt="Usenet Ultimate" width="120" height="120" />
</p>

<h1 align="center">Usenet Ultimate</h1>

<p align="center">
  An intelligent Usenet search platform for Stremio, Sonarr, Radarr, Prowlarr, and other Newznab clients.
</p>

<p align="center">
  <a href="https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.9.4"><img src="https://img.shields.io/badge/stable-v1.9.4-237345" alt="Stable v1.9.4" /></a>
  <a href="https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.10.2-beta"><img src="https://img.shields.io/badge/beta-v1.10.2--beta-3568b8" alt="Beta v1.10.2-beta" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green" alt="MIT License" /></a>
</p>


<p align="center">
  <img src="https://github.com/user-attachments/assets/e63a6bf4-08a6-4a2f-aa08-88d231508c26" width="200" alt="Dashboard">
  &nbsp;&nbsp;
  <img src="https://github.com/user-attachments/assets/7f7077b4-d34b-4f3d-9353-916147fad836" width="200" alt="Login Screen">
  &nbsp;&nbsp;
  <img src="https://github.com/user-attachments/assets/eba4c2a9-25ea-41f5-9d63-622ef5687540" width="200" alt="PWA Install">
</p>

---

## Highlights

- 🧠 Intelligent Newznab server for Sonarr, Radarr, Prowlarr and other Arr applications
- ⭐ Persistent release, release-group and indexer reputation engine
- ✅ Reputation-aware health-check verification with indexer diversity protection
- 📚 Automatic learning from successful imports, failed downloads and dead NZBs
- 🎬 Stremio streaming through NzbDAV or EasyNews
- 🔄 Automatic fallback and self-healing stream selection
- 🐳 Multi-architecture Docker images (amd64 & arm64)

---

## Current releases

Both releases close WebDAV requests when a player disconnects and improve searches for titles containing `&`. Choose stable for the standard build or beta for the additional search and caching improvements.

| Channel | Docker image | Native builds and tests |
| --- | --- | --- |
| [Stable v1.9.4](https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.9.4) | `ghcr.io/sawdoctor/usenet-ultimate:v1.9.4` | [77 tests passed](https://github.com/sawdoctor/Usenet-Ultimate/actions/runs/52733985493) |
| [Beta v1.10.2-beta](https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.10.2-beta) | `ghcr.io/sawdoctor/usenet-ultimate:v1.10.2-beta` | [156 tests passed](https://github.com/sawdoctor/Usenet-Ultimate/actions/runs/52734484185) |

Both images support `linux/amd64` and `linux/arm64`. The `latest` tag follows stable. If your Compose file pins a version, change the image tag to the release you want, then pull and recreate the container. Back up your config and reputation history first. Keep the previous image and backup for rollback. To confirm the running version, open `/health` on your UU server and check `version`.

### What changed

- **WebDAV playback** — In proxy and pipe modes, UU closes the upstream transfer after returning headers for a `HEAD` request. When a player disconnects, UU also cancels pending requests during startup, redirects, range retries and reconnects. A paused player that keeps its connection open may still buffer.
- **Title searches** — Newznab, Prowlarr, NZBHydra and EasyNews now search for `Dungeons and Dragons S01` when the title is `Dungeons & Dragons S01`. UU sends a single spelling, with no extra search. Compact names like `AT&T`, display titles and ID searches stay unchanged.

### Contributors

This fork builds on [Usenet Ultimate by @DSmart33](https://github.com/DSmart33/Usenet-Ultimate).

Thanks to [@wilb](https://github.com/wilb) for diagnosing ghost streams and proposing the [original WebDAV fix](https://github.com/DSmart33/Usenet-Ultimate/pull/52), and to [@agdimech](https://github.com/agdimech) for reporting the search issue and contributing the [original ampersand fix](https://github.com/DSmart33/Usenet-Ultimate/pull/51). We adapted their work for this fork in [stable PR #17](https://github.com/sawdoctor/Usenet-Ultimate/pull/17) and [beta PR #18](https://github.com/sawdoctor/Usenet-Ultimate/pull/18).

The beta playback test used InfiniDysk 2.1.0, FFmpeg and a simulated local provider. Both modes returned the correct byte ranges and had zero active WebDAV transfers after disconnect. The search tests used mocked responses.

[Docker quick start](#quick-start-with-docker) · [Installation](INSTALLATION.md) · [Configuration](SETUP.md) · [All releases](https://github.com/sawdoctor/Usenet-Ultimate/releases)

<details>
<summary>Earlier releases and upgrade notes</summary>

## What's New in v1.9.3 — Stable security and data integrity update

**Release notes** · [v1.9.3](https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.9.3).

- Reduces exposure of endpoint credentials, signed URLs and upstream diagnostics in logs and client error responses.
- Removes sensitive URL/message fields from saved reputation data while preserving aggregate history. Prevents destructive writes when existing history cannot be loaded safely.
- Strengthens download job ID validation and category-scoped history cleanup.
- Rejects contradictory submission responses and distinguishes confirmed cancellation/removal from failures and uncertain outcomes, without blind retries.

```yaml
image: ghcr.io/sawdoctor/usenet-ultimate:v1.9.3
```

Independent security retesting, 61 automated tests, and native AMD64 and ARM64 builds with isolated health, version and WebUI checks passed. See the [publication workflow](https://github.com/sawdoctor/Usenet-Ultimate/actions/runs/49117099398).

Validated for the documented InfiniDysk/NzbDAV integration. Standalone SABnzbd has known limitations with multi-entry history removal and cancellation confirmation. Live ARM64 integration remains untested. Existing logs and backups are not scrubbed by this update. Retain the previous image and configuration backup for rollback.

This stable-only hotfix does not include beta search/performance changes. The corresponding beta fixes are available in [v1.10.1-beta](https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.10.1-beta).

---

## What's New in v1.10.1-beta

**Release notes** · [v1.10.1-beta](https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.10.1-beta).

- Includes the independently reviewed security and data integrity corrections from stable v1.9.3.
- Improves compatible concurrent direct NZB download sharing and rate-limit protection.
- Guards against repeated, empty and incorrect pagination responses.
- Retains the beta search performance improvements and existing reputation history.

```yaml
image: ghcr.io/sawdoctor/usenet-ultimate:v1.10.1-beta
```

The reviewed application revision passed 140 automated tests, independent security retesting, isolated OptiPlex runtime checks and NAS startup validation. All existing reputation record identities were retained during the NAS upgrade. The versioned AMD64 and ARM64 images passed native automated tests and offline health, version and WebUI checks. See the [publication workflow](https://github.com/sawdoctor/Usenet-Ultimate/actions/runs/49143326394).

Mixed Arr and direct download sharing still requires further integration. Standalone SABnzbd has known limitations with multi-entry history removal and cancellation confirmation. Live ARM64 integration remains untested.

At publication, the stable image remained on v1.9.3.

---

## What's New in v1.10.0-beta

**Release notes** · [v1.10.0-beta](https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.10.0-beta)

For historical reference, the original beta image was:

```yaml
image: ghcr.io/sawdoctor/usenet-ultimate:v1.10.0-beta
```

Available for `linux/amd64` and `linux/arm64`. Keep your stable image available for rollback and review the optional configuration notes below before enabling new experimental settings. See [PR #15](https://github.com/sawdoctor/Usenet-Ultimate/pull/15) for integration history.

This beta focuses on faster interactive searches, lower unnecessary indexer
traffic, and more reliable selected-release verification.

### Faster searches and safer indexer usage

- Fixed repeated Newznab movie/TV pagination. Clients now receive the correct
  page and total instead of repeated copies of the first page; the existing
  100-result cap and ranking remain intact.
- Improved metadata resolution, release display and cache isolation.
- Coalesces identical concurrent requests on supported search paths.
- Respects rate-limit and retry instructions. Recognized Prowlarr per-indexer
  suspensions no longer unnecessarily pause healthy sibling indexers;
  ambiguous refusals remain conservatively manager-wide.
- Adds per-indexer response timing diagnostics.

### Reliable selected grabs and streaming

- Newznab searches do not speculatively fetch candidate NZBs. Only the selected
  release is fetched and, when enabled, checked against NNTP providers.
- Health verification uses the already-held NZB payload, even when it cannot
  be admitted to the cache, preventing a redundant verification download.
- Improved duplicate-request guards, fallback payload reuse and submission
  protection. Operational failures remain unverified rather than being
  incorrectly classified as dead.

### Optional configuration

- Deployment-specific Stremio addon ID, display name and binge group;
  existing defaults are unchanged.
- `UU_NEWZNAB_STABLE_GUIDS=1` enables collision-resistant Newznab release IDs.
  Existing deployments retain legacy IDs by default to avoid unplanned
  release rediscovery. Review the
  [GUID migration precautions](https://github.com/sawdoctor/Usenet-Ultimate/blob/95ef177e6a517842af28a4f6e67b8e9f73de5a97/docs/newznab-guid-migration.md)
  before enabling. The legacy collision defect remains in compatibility mode.
- Experimental raw caching and persistent Prowlarr cooldown remain opt-in.
  No new automatic warming or speculative Arr acquisition is enabled.

### Validation

GitHub CI passed for the versioned candidate. Live OptiPlex tests verified
pagination, scoped indexer cooldown, and a successful selected grab and import.
In one live search, seven healthy indexers responded within 897 ms; UU's
dispatch-to-response interval was approximately 1.7 seconds, not a universal
end-to-end performance benchmark. A separate selected grab completed UU's
sampled verification in approximately 6.1 seconds with one logged upstream
NZB fetch and three archive samples checked.

Both native AMD64 and ARM64 builds passed automated tests and isolated Docker startup, version and WebUI checks without networking, configured indexers or production mounts. The [publication workflow](https://github.com/sawdoctor/Usenet-Ultimate/actions/runs/48999417033) verified both architectures in the published manifest. Live ARM64 integration remains untested.
Protections are not a global cross-host rate budget, and UU logs cannot
independently account for all hidden upstream requests.

### Community contributions

Thanks to @mxttbennett for the improvements adapted from
[#11](https://github.com/sawdoctor/Usenet-Ultimate/pull/11) and
[#12](https://github.com/sawdoctor/Usenet-Ultimate/pull/12).
These are partial integrations; automatic warming, adaptive ranking and other
deferred features are not included in this beta.

See the [full candidate release notes](https://github.com/sawdoctor/Usenet-Ultimate/blob/95ef177e6a517842af28a4f6e67b8e9f73de5a97/docs/v1.10.0-beta-release-notes.md).

---

## What's New in v1.9.2

This community-contributed maintenance release improves episode matching,
optional stream display and startup reliability.

- **Episode matching** ([#6](https://github.com/sawdoctor/Usenet-Ultimate/pull/6),
  thanks @shnaps): rejects explicitly mismatched single-episode SxxExx results
  in shared search preprocessing, including Newznab. Multi-episode ranges,
  season packs, supported absolute numbering and anime exceptions are retained.
  Addresses [issue #5](https://github.com/sawdoctor/Usenet-Ultimate/issues/5).
- **File Name display** ([#9](https://github.com/sawdoctor/Usenet-Ultimate/pull/9),
  thanks @mxttbennett): adds an optional raw release-name element, disabled by
  default. Existing configurations receive a migration.
- **Startup reliability** ([#10](https://github.com/sawdoctor/Usenet-Ultimate/pull/10),
  thanks @mxttbennett): starts user-agent version refresh on server startup
  rather than module import, avoiding unnecessary test-time network activity.

The v1.9.2 beta passed integrated automated tests, live OptiPlex startup,
configuration migration, a normal Sonarr search and direct checks against
the deployed episode-matching function. The original EasyNews/Stremio
reproduction has not been repeated end to end. Existing v1.9.1 diagnostics
remain in place.

See [v1.9.2 release](https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.9.2)
for publication status.

---

## What's New in v1.9.1

Version 1.9.1 introduces passive Newznab search diagnostics for integrations
such as Flora Media Guardian. It distinguishes observed search failures from
empty responses without changing normal release ranking, filtering or
selected-grab verification.

### Search diagnostics

- Reports counts at each search stage: raw results, pre-filtered results,
  client-profile filtering, known-dead filtering and results returned to the
  Newznab client.
- Distinguishes empty, nonempty and failed Prowlarr aggregate and per-indexer
  requests, with conservative pagination uncertainty indicators.
- Records observed orchestration failures without exposing raw search results,
  credentials or download links.
- Provides an authenticated, manifest-scoped inspection endpoint
  (`t=uu-search-evidence`) for previously observed exact movie or episode
  searches. Evidence expires ten minutes after the original search.
- Inspection does not initiate another indexer search, download an NZB or
  perform additional provider health checks.

These diagnostics are not proof of complete indexer coverage, release rarity
or playable alternatives. Aggregate responses cannot confirm that every
indexer succeeded, and transport counters count requests/pages, not unique
indexers. Incomplete or unverified availability remains unknown.

### Validation and installation

The beta was tested on a live OptiPlex with Sonarr: normal interactive searches
worked, and the inspection endpoint reported both an empty per-indexer response
and a failed request separately. Automated tests and native AMD64/ARM64 builds
passed for the stable release.

Docker image: `ghcr.io/sawdoctor/usenet-ultimate:v1.9.1`. See the [v1.9.1 release](https://github.com/sawdoctor/Usenet-Ultimate/releases/tag/v1.9.1).

---

## What's New in v1.9.0

Version 1.9.0 adds local NNTP provider-performance analytics built from the
article checks Usenet Ultimate already performs. The feature is deliberately
observe-only: it does not add provider traffic, reorder providers, change
pool/backup priority, disable providers, or alter health-check verdicts.

### Provider performance analytics

- Records provider-local NNTP article outcomes from existing health checks:
  `223` found, explicit `430` missing, and unknown/unverified replies.
- Tracks provider-check success, sampled-article coverage, answer rate, average
  latency, operational failures, and backup-provider rescues.
- Keeps pool and backup providers visibly distinct so unlike workloads are not
  presented as a single misleading score.
- Stores data locally in `config/provider-reputation.json`; provider credentials,
  hostnames and ports are never exposed by the dashboard API.
- Deleted providers retain retired historical records instead of silently losing
  accumulated evidence.

### Provider Performance dashboard

- Adds a dedicated Provider Performance card and mobile-friendly analytics panel.
- Includes sortable provider observations, response-time comparison, article
  answer-rate comparison, and found/missing/unknown outcome distribution.
- Shows Fastest, Best Answer Rate, Highest Coverage and Most Backup Saves using
  the raw observed measurements rather than an invented composite score.
- Expanding a provider exposes raw counters plus authentication, TLS, timeout,
  connection and other operational failure buckets.

### Rolling history

- Lifetime totals remain available indefinitely.
- Compact hourly buckets retain 31 days of observations and power genuine
  **24h / 7d / 30d** views.
- History is recorded from v1.9 onward; older cumulative observations are kept in
  Lifetime rather than being assigned fabricated timestamps.

### Validation

The feature was exercised on live Sonarr, Radarr and Radarr4K acquisition traffic
with Health Checks enabled. Real provider samples produced both `223` found and
explicit `430` missing outcomes while normal acquisitions continued successfully.
The rolling 24h view was verified to accumulate new observations independently of
pre-v1.9 lifetime data. Automated tests cover metric derivation, operational
failure classification and rolling-window aggregation.

---

## What's New in v1.8.0

Version 1.8.0 hardens the Newznab/Arr path and repairs Stremio streaming around
InfiniDysk/NzbDAV progressive WebDAV exposure.

### Newznab and security hardening

- Newznab `t=get` references are signed and manifest-scoped instead of accepting
  arbitrary legacy target URLs.
- NNTP TLS certificates are verified by default; self-signed providers require
  the explicit per-provider override.
- NNTP health classification is strict: `223` confirms an article, `430` is a
  conclusive missing article, while authentication errors, timeouts,
  disconnects and unexpected replies remain unverified rather than being
  misclassified as missing.
- Candidate NZBs are not prefetched during search. Selected-grab payloads are
  fetched once, reused for inspection/health checks, and concurrent retries are
  coalesced.

### Stremio streaming repair

- Replaced the vulnerable `stremio-addon-sdk` router with native Express routes.
- Stremio now starts from progressive WebDAV exposure instead of waiting for the
  NzbDAV queue entry to report full completion.
- A candidate that does not expose a playable WebDAV file within 8 seconds is
  cancelled in NzbDAV, temporarily suppressed, and the next candidate is tried.
- For episode requests, the clicked result remains first; subsequent
  single-episode releases and already-library-backed packs are preferred before
  remote season packs.
- Normal user-picked streams stay on the inline proxy even when Ultimate
  Fallback is enabled, while the actual Ultimate Fallback recovery path retains
  its fallback redirect semantics.

### Validation

The Arr/Newznab path was exercised with live Seerr/Sonarr/Radarr workflows,
including a large multi-episode acquisition, repeat-search/cache behaviour,
authenticated provider checks, and real downstream `missing_articles` recovery.
The Stremio path was tested against InfiniDysk with progressive WebDAV exposure,
job cancellation, candidate fall-through, Ultimate Fallback enabled, and inline
proxy playback. Some Android Stremio media combinations may still require an
external player such as VLC; that is a player/media compatibility limitation,
not a failed NzbDAV delivery.

---

## What's New in v1.7.10

Version 1.7.10 repairs the Newznab/Arr health-check path so strong selected-release
verification no longer means pre-downloading and checking every search result.

### Selected-grab health checks

Newznab searches no longer prefetch candidate NZBs for live health checks. Sonarr,
Radarr and other Arr clients receive the filtered search results first and choose
the release they actually want.

When Health Checks are ON, the selected NZB is verified only when the client
requests it through `t=get`. The payload is fetched once, cached, inspected and
reused for NNTP article verification. A conclusive blocked verdict refuses the
grab; provider errors, disconnects, timeouts and unexpected NNTP replies remain
unverified and fail open instead of poisoning the dead-NZB cache.

### Lower indexer traffic and retry protection

- Identical Newznab searches are served from UU's search cache rather than
  repeating the upstream Prowlarr/EasyNews work.
- Concurrent requests for the same selected NZB join one upstream fetch.
- Concurrent selected-grab health checks for the same NZB are coalesced.
- Recent verified and inconclusive verdicts are reused to suppress retry storms.
- Candidate NZB prefetching during search is disabled.

### Selected-NZB inspection

The selected payload is still inspected before delivery. UU records password
metadata for diagnostics, validates the visible NZB file list, rejects malformed
or empty NZBs, and can reject detectable undeclared disc-image releases.
Password metadata by itself is not treated as a failure.

With Health Checks OFF, this selected-payload inspection still runs, but UU does
not perform NNTP segment availability verification.

### Validation before release

The v1.7.10 path was tested with a live Seerr → Sonarr → UU/Prowlarr → InfiniDysk
workflow, including an eight-episode acquisition at normal speed, repeated-search
cache behaviour, a healthy selected NZB verified 3/3, and a deliberately invalid
selected payload being refused before delivery.

---

## What's New in v1.7.8

Version 1.7.8 hardens the Newznab/Arr path for reliable grabs with substantially
lower indexer traffic.

### Low-indexer-traffic Arr mode

For Sonarr and Radarr users, **Health Checks OFF is now a first-class mode**.

Usenet Ultimate still resolves titles, searches configured sources, parses
release metadata, filters unsuitable results, deduplicates releases and applies
its reputation intelligence. Sonarr or Radarr then chooses the release it wants.

When the client requests that selected NZB, Usenet Ultimate inspects the same
payload already being fetched for delivery. This selected-grab inspection does
**not** require another indexer download.

It can:

- detect password metadata for diagnostics;
- inspect the visible NZB file list;
- reject detectable bare or misleadingly labelled disc-image releases;
- record the grab only after inspection succeeds and the NZB is actually delivered.

Password metadata by itself is **not a negative reputation signal**. InfiniDysk
(formerly NzbDAV) can successfully handle password-protected content, so actual
Arr/InfiniDysk success or failure remains the authoritative outcome.

> **Health Checks OFF no longer means no validation.** It means selected-grab
> validation instead of speculative pre-response verification.

With Health Checks OFF, Usenet Ultimate does **not** perform NNTP segment
availability verification and cannot inspect inside RAR archives for a hidden
ISO or other nested content.

### Duplicate NZB protection

Selected NZB payloads are now held in a bounded in-memory cache. Concurrent
requests for the same NZB are coalesced onto one upstream fetch, so Arr retries
and overlapping requests do not repeatedly download the same NZB from the
indexer.

### Reliable late-grab reputation correlation

A separate bounded 24-hour URL-to-identity cache preserves the release title
and indexer long enough for delayed Arr grabs to be correlated correctly.

The old synthetic `unknown:<URL>` reputation identity has been removed.
Genuinely uncorrelated grabs are ignored instead of contaminating reputation
history.

### Health Checks ON

For Newznab/Arr clients, Health Checks ON verifies only the release selected by
the client. Search responses never pre-download candidate NZBs. On `t=get`, the
selected payload is fetched once, cached, inspected, and reused for NNTP article
verification, so enabling health checks adds no speculative indexer grabs.

Concurrent retries join the same upstream fetch and NNTP check. Recent verified
and inconclusive verdicts are also reused to prevent retry storms. Only a
conclusive blocked verdict refuses the grab; provider errors and timeouts fail
open and do not enter the dead-NZB cache.

---

## What's New in v1.7.2

Version 1.7.2 expands Usenet Ultimate's built-in Newznab server with multi-Arr intelligence and more accurate category-aware searching.

### Multi-Arr Intelligence Engine

Usenet Ultimate can now track multiple independent Servarr instances, including separate HD, 4K, Anime and specialist libraries.

Supported environment-variable pairs include:

- `SONARR_URL` / `SONARR_API_KEY`
- `SONARR4K_URL` / `SONARR4K_API_KEY`
- `SONARR_ANIME_URL` / `SONARR_ANIME_API_KEY`
- `RADARR_URL` / `RADARR_API_KEY`
- `RADARR4K_URL` / `RADARR4K_API_KEY`
- `READARR_URL` / `READARR_API_KEY`
- `LIDARR_URL` / `LIDARR_API_KEY`
- `WHISPARR_URL` / `WHISPARR_API_KEY`


Each configured Arr instance is tracked independently. This allows the reputation engine to distinguish between HD, UHD, Anime and other libraries when learning from successful imports and failed downloads.

If a URL is configured without its matching API key, Usenet Ultimate now reports the configuration error instead of silently ignoring that instance.

### Improved Newznab Compatibility

Generic `t=search` requests now honour the supplied Newznab `cat` parameter.

- Movie categories (`2xxx`) search Movies only
- TV categories (`5xxx`) search TV only
- Requests without a supported category continue to search both

This prevents Sonarr, Radarr, Prowlarr and other Newznab clients from unnecessarily searching the wrong media type.

### Reputation-aware verification

When Newznab health checking is enabled, Usenet Ultimate continuously learns from successful and failed health checks, Arr imports, failed downloads, streaming outcomes and dead-cache detections.

Reputation is maintained for release groups, individual releases and indexers. Existing quality and profile ordering always remain authoritative—reputation only influences which nearby candidates receive pre-response verification.

### Smarter verification

Indexer diversity protection prevents one indexer from monopolising all verification slots while still guaranteeing full verification coverage when diversity is limited.

### Persistent learning

Evidence is stored in `config/reputation.json`, allowing learning to persist across restarts.

### Automatic repair

Legacy reputation databases containing missing or invalid counters are automatically repaired during startup.

### Improved diagnostics

Debug logging includes candidate reputation scores, group and indexer history, verification-slot allocation, Arr instance reconciliation and diversity decisions.

### Configuration

```yaml
environment:
  - REPUTATION_WEIGHT=low

  - SONARR_URL=http://sonarr:8989
  - SONARR_API_KEY=xxxxxxxxxxxxxxxx

  - RADARR_URL=http://radarr:7878
  - RADARR_API_KEY=xxxxxxxxxxxxxxxx

  - RADARR4K_URL=http://radarr4k:7878
  - RADARR4K_API_KEY=xxxxxxxxxxxxxxxx

```

---

</details>

## Project Links

- **Repository** — [sawdoctor/Usenet-Ultimate](https://github.com/sawdoctor/Usenet-Ultimate)
- **Releases** — [GitHub releases](https://github.com/sawdoctor/Usenet-Ultimate/releases)

---

## Installation and Setup

See **[INSTALLATION.md](INSTALLATION.md)** for full walkthroughs of localhost, LAN, and VPS deployments. 

One-command Auto-Installers for macOS, Linux, and Windows (localhost and LAN) are in [auto-installers/](auto-installers/README.md).

Once it's running, **[SETUP.md](SETUP.md)** walks you through first-time configuration and recommended settings: creating your account, connecting an indexer, setting up NzbDAV, installing the addon in Stremio, etc..

---

## Newznab Server Setup

Usenet Ultimate includes a built-in Newznab server compatible with Sonarr, Radarr, Prowlarr, and other Newznab clients.

### Endpoint

Use:

```text
http://your-server:1337/stremio/<INSTALL_ID>/newznab
```

Replace:

- `your-server` with the hostname or IP address of your Usenet Ultimate server
- `<INSTALL_ID>` with the same personal ID used in your Stremio manifest URL

For example:

```text
Manifest: http://your-server:1337/stremio/<INSTALL_ID>/manifest.json
Newznab:  http://your-server:1337/stremio/<INSTALL_ID>/newznab
```

### API key

Leave the Newznab client's **API Key** field blank. Access is tied to the install ID embedded in the URL.

### Sonarr and Radarr

Add Usenet Ultimate as a **Generic Newznab** indexer:

- **URL:** the endpoint shown above
- **API Key:** blank
- **Categories:** use the normal TV or movie categories expected by your Arr application
- **Enable RSS / Automatic Search / Interactive Search:** according to your normal Arr policy

Usenet Ultimate is the indexer-facing search layer. Your download client remains configured separately in Sonarr or Radarr.

---

## What Is It

Usenet Ultimate is a self-hosted Usenet search, verification, and delivery platform with two supported front ends:

- **Stremio addon** — searches Usenet indexers and streams verified releases through NzbDAV or EasyNews.
- **Newznab server** — exposes the same search, parsing, filtering, health-checking, and tracking pipeline to Sonarr, Radarr, Prowlarr, and other compatible clients.

Point it at your Newznab indexers, Prowlarr, NZBHydra, or EasyNews. Usenet Ultimate collects results, parses release metadata, filters unsuitable releases, checks article availability, and returns the strongest candidates for the requesting client.

> **What is NzbDAV?** — [NzbDAV](https://github.com/nzbdav-dev/nzbdav) is the streaming and download engine used by Usenet Ultimate. It downloads NZBs from your Usenet provider, assembles the files, and serves them through WebDAV. It runs alongside Usenet Ultimate as a separate container.

## How It Works

### Stremio path

When you click play on a movie or TV show in Stremio, Usenet Ultimate:

1. **Resolves the title** via IMDB/TMDB/TVDB/TVMaze, including alternate and international titles
2. **Searches configured sources** in parallel
3. **Parses release metadata** — resolution, codec, HDR, audio, release group, edition, language, and more
4. **Filters and health-checks candidates** against your Usenet provider
5. **Inspects archives** for encryption, passwords, nested containers, and disc structures
6. **Streams through NzbDAV or EasyNews**, with automatic fallback when a candidate fails

### Newznab / Arr path

When Sonarr, Radarr, Prowlarr, or another Newznab client searches Usenet Ultimate:

1. The client calls the built-in Newznab endpoint
2. Usenet Ultimate searches the configured upstream sources
3. Results are parsed, filtered, deduplicated, ordered, and checked against the known-dead cache
4. The client receives a standard Newznab RSS response
5. On `t=get`, the one selected NZB is cached/reused, inspected, and optionally NNTP-verified before delivery
6. A successfully delivered Arr grab is recorded as a pending reputation outcome
7. Sonarr and Radarr history are checked periodically to resolve the grab as imported, failed, or ignored

---

## Features

### Search & Indexers

**Newznab-Compatible Indexers**

Connect any Newznab-compatible indexer with an API key. Each indexer can be configured with its own preferred search method (IMDB ID, TMDB ID, TVDB ID, or text search), so you get the best results from each source. Capabilities are auto-discovered via the `?t=caps` endpoint — the addon knows exactly what each indexer supports.

**Prowlarr & NZBHydra Integration**

Already running Prowlarr or NZBHydra? Sync your indexers directly from your existing setup instead of re-entering them. The addon pulls your full indexer list, respects per-indexer search method overrides, and searches them all in parallel.

**EasyNews Direct Search**

EasyNews accounts get first-class support with a Solr-based API search. Results can stream via direct download (DDL) or NZB mode. Videos are validated against a whitelist of extensions and minimum duration to filter out trailers and samples.

**Paginated Search with Configurable Depth**

When a single page of indexer results isn't enough, the addon can paginate through multiple pages to find more candidates. Search depth is configurable per your preferences.

**Season Pack Detection & Per-Episode Size Estimation**

For TV shows, the addon runs a separate search for season packs (matching `S01` but not `S01E01`). When a season pack is found, the total size is divided by the TMDB episode count to estimate per-episode size, so you can make informed quality decisions. Season packs are included by default and visually distinguished in the stream list.

**Cross-Indexer Deduplication**

When the same release appears on multiple indexers, the addon deduplicates results based on configurable indexer priority ordering. You see each unique release once, sourced from your preferred indexer.

**Anime-Aware Search**

Anime titles are detected automatically. When found, the addon can optionally fall back to text-based search with alternate title resolution to handle the naming conventions common in anime releases.

**Title Resolution & Alternate Titles**

IMDB IDs are resolved to TMDB, TVDB, and TVMaze IDs with a 24-hour cache. Alternate and international titles are fetched and used as additional search queries to maximize coverage across indexers that may catalog content under different names.

**Ultimate Library**

Optional pre-search WebDAV scan that runs before any indexer query. When the library returns at least the configured number of matches for a query, indexer searches are skipped entirely and the results list is built from library hits alone — saving indexer rate-limit budget for content already on disk. All-or-nothing semantic: if the scan returns fewer than the threshold, library results are discarded (not merged with indexer results) so the indexer flow stays clean. Folder-name season pre-filter avoids scanning wrong-season packs. Title matching reuses the same Ultimate Text Search engine (token-set match, year disambiguation, alt-title support, stylized digit-letter detection). NzbDAV streaming mode only; pairs best with Season Packs enabled.

---

### Streaming

**NzbDAV Streaming**

NZBs are submitted to your NzbDAV instance, which downloads and assembles the content. The addon discovers the video file via WebDAV, then issues a 302 redirect directly to the WebDAV URL. Stremio streams from NzbDAV without proxying through the addon, keeping the server lightweight while supporting full range requests and seeking.

**Automatic Fallback on Failure**

When a stream fails (dead NZB, incomplete download, corrupted content), the addon automatically tries the next healthy candidate from a pre-computed fallback group. Fallback is enabled by default with unlimited candidates and a configurable TTL that matches your search cache. Two fallback ordering modes are available: start from the NZB you clicked ("selected", default) or always start from the top-ranked result ("top"). A self-redirect mechanism resets Stremio's 60-second timeout between fallback attempts, allowing up to 5 minutes of total retry time across multiple candidates.

**Separate Movie & TV Wait Times**

Movies and TV episodes have independent timeout budgets controlling how long the addon waits for a stream to become ready before moving to the next fallback. Defaults are 30 seconds for movies and 15 seconds for TV. Each step in the pipeline (NZB submission, job polling, video discovery) shares a single time budget so the total wait is predictable.

**3-Hour Failure Video (Anti-Skip Protection)**

When every fallback candidate is exhausted and no stream is available, the addon serves a 3-hour static MP4 file instead of returning an error. This is deliberate: Stremio interprets short errors as "episode complete" and auto-advances to the next episode in binge mode, which would cascade failures across your entire watch session. The 3-hour duration ensures Stremio never considers the episode finished, so it won't mark it as watched or auto-skip. You see "Stream Unavailable" and can manually go back to try a different result.

**EasyNews Direct Download**

EasyNews accounts can stream content directly from EasyNews CDN servers, proxied through the addon for seamless Stremio integration.

**BDMV/Disc Structure Handling**

Blu-ray disc rips (`.m2ts` files from `BDMV` folder structures) are currently excluded from video discovery. Most players cannot reliably stream `.m2ts` files over WebDAV, so BDMV releases are automatically skipped in favor of non-BDMV alternatives (e.g., MKV remuxes) via the fallback system. The BDMV parsing infrastructure (MPLS binary parser, multi-disc episode mapping) is preserved in the codebase for future re-enablement.

---

### Health Checking

**NNTP-Level Article Verification**

Before presenting a stream, the addon can verify that the underlying Usenet articles actually exist. It downloads the NZB, extracts segment message IDs, and issues NNTP `STAT` commands against your provider to check article availability. You can sample 3 or 7 segments per file — more samples means higher confidence but slower checks.

**Pipelined NNTP Checks**

Multiple `STAT` commands are sent in a single batch over a persistent NNTP connection, minimizing round-trip overhead. Connections are authenticated once and reused across multiple NZBs within the same health check run.

**Multi-Provider Support (Pool + Backup)**

Configure multiple NNTP providers with pool and backup roles. Pool providers are checked first in parallel. If all pool providers report missing articles, backup providers are tried as a fallback. This mirrors how real Usenet setups work — your primary provider handles most content, with a backup filling gaps.

**Archive Inspection**

Before streaming, the addon can inspect archive headers to detect problems without downloading the full content:

- **RAR4/RAR5**: Reads archive headers, detects encryption and password protection, lists contained files
- **7-Zip**: Detects headers and end-of-archive metadata
- **ZIP**: Parses central directory entries
- **Nested containers**: Detects archives containing other archives or ISOs (which can't be streamed)

This is non-invasive — only headers are read, not full file content. Encrypted archives are fully supported when a password is present in the NZB metadata — the addon extracts the password from the NZB `<head>` and allows the release through to segment checking and streaming.

The only content types that are rejected are: **ISOs**, **nested archives** (archives inside archives), and **encrypted archives without a provided password**. These are the same limitations as NzbDAV itself — Usenet Ultimate's file type support matches NzbDAV's identically. Everything else streams without issue.

**Smart Batching**

Two health check modes are available:

- **Fixed mode**: Check the top N NZBs in parallel. Simple and predictable.
- **Smart mode**: Check small batches of 1–3 NZBs. If a healthy result is found, stop immediately. If not, run additional batches. This minimizes NNTP connections while still finding good content quickly.

**Zyclops Integration**

Per-indexer Zyclops proxy support for backbone-level pre-verification. When enabled, search requests are routed through the Zyclops API, which pre-checks article availability across major Usenet backbones (usenetexpress, eweka, etc.). Results come back pre-marked as verified, reducing the need for your own NNTP health checks.

**NZB Database Pre-Check**

Before running NNTP checks, health checks consult the NZB Database (the same caches used by the streaming pipeline). NZBs previously streamed successfully are instantly marked as verified, and NZBs that previously failed are instantly blocked — skipping expensive NNTP connections entirely. Blocked results from health checks are also written back to the dead NZB database so future searches skip them instantly.

**NzbDAV Library Pre-Check**

If content is already in your NzbDAV library (previously downloaded), the addon skips health checking entirely and streams it directly. No redundant verification for content you already have.

---

### Release Reputation Engine

The reputation engine builds a persistent evidence record from real activity across both supported front ends.

It records:

- Search-time health verdicts
- Password or encryption metadata (diagnostic only; not a negative score by itself)
- Arr grabs made through the Newznab `t=get` path
- Successful and failed Stremio streams
- Successful Sonarr and Radarr imports
- Sonarr and Radarr download failures or ignored downloads
- Aggregate counters for release groups and indexers

Arr grabs begin in a **pending** state. A provider-based reconciler checks configured Sonarr and Radarr history endpoints every five minutes:

```text
Newznab search
      ↓
Arr grabs release
      ↓
Pending reputation outcome
      ↓
Sonarr / Radarr history
      ↓
Imported → success
Failed or ignored → failure
```

Stremio outcomes do not need polling because Usenet Ultimate directly observes whether the stream succeeds or fails.

Reputation data is stored in:

```text
config/reputation.json
```

The provider abstraction is designed so other Servarr-family applications or download-history sources can be added without rewriting the core reconciler.

> **Current scope:** v1.6.0 records and exposes evidence. Reputation-based score changes are deliberately deferred until enough real outcome data has been collected.

---

### Quality & Filtering

**Full Metadata Parsing**

Every search result is parsed for rich metadata:

| Category | Detected Values |
|----------|----------------|
| Resolution | 2160p, 1440p, 1080p, 720p, 576p, 480p, 360p, 240p, 144p |
| Video Source | BluRay REMUX, BluRay, WEB-DL, WEBRip, HDRip, DVDRip, HDTV |
| Codec | AV1, HEVC, AVC |
| Visual Tags | Dolby Vision, HDR10+, HDR10, HDR, IMAX, 10-bit, AI Upscale, SDR |
| Audio | Atmos, DTS:X, DTS-HD MA, TrueHD, DTS-HD, DD+, Dolby Digital |
| Other | Language, Edition (Extended, Director's Cut), Release Group, Clean Title |

**Per-Media-Type Filter Profiles**

Movies and TV shows have separate filter configurations. You might want 4K REMUX for movies but 1080p WEB-DL for TV — set each independently.

**Configurable Sort Priority Chains**

Define exactly how results are ranked with ordered priority chains. For example: resolution > codec > audio > size. Each attribute has its own priority ordering (e.g., for resolution: 2160p first, then 1080p, then 720p). The addon applies these chains to produce a deterministic, preference-aware sort order.

**Size & Stream Limits**

Set maximum file size, maximum number of streams returned to Stremio, and maximum results per quality level. These limits keep the stream list focused on your best options.

**Strict Title Matching**

An optional strict mode filters out false positives by requiring the parsed title to closely match the searched title, accounting for diacritics, alternate titles, and common naming variations.

---

### Auto-Play & Binge Mode

**Stremio Binge Group Support**

Stremio's native binge watching is fully supported. When an episode ends, Stremio auto-plays the next one using a matching stream. Three matching methods are available:

- **firstFile** (default): Always auto-plays the first available stream for every episode
- **matchingFile**: Auto-plays the next episode's stream that matches specific attributes (resolution, quality, edition by default, but configurable to include codec, audio, release group, indexer, or visual tags)
- **matchingIndex**: Auto-plays the stream at the same position in the next episode's results (e.g., always the #1 result)

**Auto-Queue to NzbDAV**

For seamless binge watching, the addon can pre-download content to NzbDAV before you need it:

- **Auto-queue**: After health checks complete, queues the verified result(s) so they're ready before the current episode ends
- Two modes: queue only the top result, or queue all verified results in order

---

### Stream Display Customization

**Configurable Stream Titles**

The information shown for each stream in Stremio's stream picker is fully customizable:

- Choose which elements appear: resolution, quality, health badge, title, size, codec, visual tags, audio tags, release group, indexer, health providers, edition, language
- Reorder elements via drag-and-drop in the web UI
- Set custom emoji prefixes for each element (e.g., "💾" for size, "🎨" for visual tags, "🔊" for audio)
- Group elements into lines for clean formatting
- Separate display rules for season packs vs regular episodes
- Live Stremio preview in the configuration UI so you see exactly how streams will appear

---

### Configuration UI

**Web-Based Dashboard**

All settings are managed through a web-based dashboard — no config file editing required. The UI is built with React and Tailwind CSS for a responsive, modern experience.

**Indexer Management**

Add, edit, and remove indexers with full capability discovery. The addon probes each indexer's `?t=caps` endpoint and shows you exactly what search types, categories, and features it supports.

**Real-Time Log Viewer**

A live log viewer streams server output via Server-Sent Events (SSE). Console output is intercepted and buffered in memory (up to 1000 entries), then broadcast to all connected clients. Logs are color-coded by level (info, warn, error) with filtering and search.

**Per-Indexer Statistics**

Track query counts, response times, and grab statistics for each indexer. See which indexers are performing well and which are slow or returning poor results.

**PWA Support**

The web UI is a Progressive Web App — installable as a standalone app on iOS, Android, and desktop. Service workers handle auto-updates with immediate activation, while API routes and Stremio addon routes are excluded from caching to ensure fresh data.

---

### Infrastructure & Security

**JWT Authentication with Bcrypt**

User accounts are protected with bcrypt password hashing and JWT tokens. The JWT secret is randomly generated on first run. A `RESET_PASSWORD` environment variable provides emergency password reset without database access.

**Per-User Manifest Keys**

Each user gets a unique manifest key embedded in their Stremio addon URL. This means multiple users can share a single Usenet Ultimate instance, each with their own addon URL. Manifest keys are validated on every streaming request independently of JWT authentication.

**HTTP Proxy Support**

Route indexer API requests through an HTTP proxy to prevent IP-based rate limiting or bans. Proxy usage is toggleable per-indexer — proxy some indexers while accessing others directly. Exit IP is resolved via the ipify API and logged for verification.

**Docker-First Deployment**

A multi-stage Dockerfile produces a minimal production image:

1. **Stage 1** — Build the React UI with Vite
2. **Stage 2** — Compile TypeScript backend to JavaScript
3. **Stage 3** — Copy built artifacts into a clean Node 20 Alpine image

The result is a small, production-ready container with health checks (`/health` endpoint), JSON log rotation, and automatic restarts.

**Graceful Shutdown**

On SIGTERM/SIGINT, the addon persists the segment cache to disk before exiting. No cached health check data is lost during container restarts or deployments.

**Version-Aware User Agents**

The addon periodically fetches the latest versions of Prowlarr, SABnzbd, Chrome, and Alpine Linux from their official sources (GitHub API, Google Version History API, Alpine CDN). These versions are used to construct realistic user-agent strings for indexer requests, reducing the chance of being blocked by indexers that filter outdated clients. Versions are cached for 24 hours with hardcoded fallbacks if fetches fail.

---

## Why These Technologies

| Technology | Why I Chose It |
|---|---|
| **TypeScript** | Full-stack type safety across 14,000+ lines of backend code. Catches entire categories of bugs at compile time — especially important for complex data pipelines where NZB metadata flows through parsing, filtering, health checking, and stream building. |
| **Node.js 20** | Native TLS/TCP socket support for NNTP connections without external dependencies. The event loop handles hundreds of concurrent indexer searches and NNTP health checks efficiently. |
| **Express** | The Stremio addon SDK is built on Express. Using Express as the base server means the addon SDK, REST API, and static file serving all share a single HTTP server with unified middleware. |
| **React + Tailwind CSS** | Component-based UI for a settings dashboard with many interactive overlays (drag-and-drop, emoji pickers, live previews). Tailwind keeps styling co-located with components and eliminates CSS bloat. |
| **Vite** | Sub-second HMR during UI development. PWA plugin support out of the box. Tree-shaking produces a small production bundle. |
| **stremio-addon-sdk** | Official SDK ensures compatibility with the Stremio protocol. Handles manifest generation, stream/catalog routing, and transport negotiation. |
| **xml2js** | Newznab APIs return XML RSS feeds with custom `newznab:attr` extensions. xml2js provides reliable XML→JSON parsing with namespace support. |
| **axios** | HTTP client with built-in proxy agent support and request/response interceptors. Used for indexer API calls and NZB downloads. |
| **node-cache** | Lightweight in-memory cache with TTL support for search results and ID resolution. No external cache server needed — everything runs in a single process. |
| **bcryptjs + jsonwebtoken** | Industry-standard password hashing and stateless authentication. Pure JavaScript implementations with no native compilation required — critical for Alpine Docker builds. |
| **webdav** | First-class WebDAV client for NzbDAV file operations including directory listing, file streaming, and range request support. |
| **Docker + Alpine** | Multi-stage build produces a minimal image. Alpine base keeps the image small. Health checks, log rotation, and volume mounts are configured out of the box. |
| **JSON file storage** | No database server to configure or maintain. Config, users, stats, and segment cache are stored as JSON files in a single mounted volume. For a single-instance addon, this is simpler and more portable than SQLite or Postgres. |

---

## Requirements

- **Node.js 20+** (for native development)
- **Docker** (recommended for deployment)
- At least one of:
  - A Newznab-compatible Usenet indexer with an API key
  - Prowlarr or NZBHydra instance with Usenet indexers configured
  - An EasyNews account
- For streaming (rather than external NZB links):
  - A [NzbDAV](https://github.com/nzbdav-dev/nzbdav) instance, or
  - EasyNews direct streaming

## Quick Start with Docker

> Setting up for LAN or a VPS? See **[INSTALLATION.md](INSTALLATION.md)** for full walkthroughs of localhost, LAN, and VPS deployments.

One-command Auto-Installers for macOS, Linux, and Windows (localhost and LAN) are in [auto-installers/](auto-installers/README.md).

```bash
docker run -d \
  --name usenet-ultimate \
  -p 1337:1337 \
  -v ./config:/app/config \
  --restart unless-stopped \
  ghcr.io/sawdoctor/usenet-ultimate:latest
```

Or with Docker Compose:

```yaml
services:
  usenet-ultimate:
    image: ghcr.io/sawdoctor/usenet-ultimate:latest
    container_name: usenet-ultimate
    ports:
      - "1337:1337"
    volumes:
      - ./config:/app/config
    restart: unless-stopped
```

Then open `http://localhost:1337` in your browser. On first run you'll be prompted to create an account, after which you can configure everything from the web UI.

## Building from Source

```bash
# Clone and install
git clone https://github.com/sawdoctor/Usenet-Ultimate.git usenet-ultimate
cd usenet-ultimate
npm install

# Build backend
npm run build

# Build UI
cd ui && npm install && npm run build && cd ..

# Run
npm start
```

The server starts on port 1337 by default. Override with the `PORT` environment variable.

For development with hot reload:

```bash
# Terminal 1 — backend
npm run dev

# Terminal 2 — frontend (proxies API calls to the backend)
cd ui && npm run dev
```

## Configuration

All configuration is managed through the web UI at `http://localhost:1337`. For a guided walkthrough, see **[SETUP.md](SETUP.md)**. On first launch, you'll set up an admin account, then configure:

1. **Index Manager** — Choose between Newznab (direct), Prowlarr, or NZBHydra
2. **Indexers** — Add your Usenet indexers with API keys. Capabilities are auto-discovered
3. **Streaming** — Connect NzbDAV for direct streaming, or use EasyNews, or use external NZB links
4. **Health Checks** — Add your Usenet providers (NNTP credentials) to verify NZBs before streaming
5. **Filters** — Set quality preferences, size limits, and sort priorities
6. **Auto-Play** — Configure binge watching behavior

The configuration is stored in `config/config.json` (created automatically). Mount this directory as a Docker volume to persist settings across container restarts.

### Environment Variables

See [`.env.example`](.env.example) for a fully commented template. All runtime overrides follow the priority: **env var > config.json > default**. Active overrides are logged at startup.

#### Essential

| Variable | Default | Description |
|----------|---------|-------------|
| `BASE_URL` | Auto-detected | Override for stream URLs. Auto-detected from the incoming request when not set. Set this if you need a fixed URL (custom domain, Docker networking, etc.) |
| `PORT` | `1337` | HTTP server port |

#### Indexer Configuration (one-time migration)

These are migrated into `config/config.json` on first startup. After that, manage indexers through the web UI.

| Variable | Default | Description |
|----------|---------|-------------|
| `INDEXER_URL` | — | Newznab-compatible indexer URL. Comma-separated for multiple indexers |
| `INDEXER_API_KEY` | — | API key(s) matching each indexer URL. Comma-separated for multiple |
| `CACHE_TTL` | `0` (disabled) | Search result cache TTL in seconds. `0` disables caching |

#### Index Manager

| Variable | Default | Description |
|----------|---------|-------------|
| `INDEX_MANAGER` | `newznab` | Indexer manager type: `newznab`, `prowlarr`, or `nzbhydra` |
| `PROWLARR_URL` | — | Prowlarr instance URL |
| `PROWLARR_API_KEY` | — | Prowlarr API key |
| `NZBHYDRA_URL` | — | NZBHydra instance URL |
| `NZBHYDRA_API_KEY` | — | NZBHydra API key |
| `NZBHYDRA_USERNAME` | — | NZBHydra username (required only if auth is enabled) |
| `NZBHYDRA_PASSWORD` | — | NZBHydra password (required only if auth is enabled) |

#### NzbDAV Connection

| Variable | Default | Description |
|----------|---------|-------------|
| `NZBDAV_URL` | — | NzbDAV API URL |
| `NZBDAV_API_KEY` | — | NzbDAV API key |
| `NZBDAV_WEBDAV_URL` | — | NzbDAV WebDAV URL |
| `NZBDAV_WEBDAV_USER` | — | WebDAV username |
| `NZBDAV_WEBDAV_PASS` | — | WebDAV password |

#### Easynews

| Variable | Default | Description |
|----------|---------|-------------|
| `EASYNEWS_ENABLED` | `false` | Enable Easynews integration |
| `EASYNEWS_USERNAME` | — | Easynews account username |
| `EASYNEWS_PASSWORD` | — | Easynews account password |

#### Streaming

| Variable | Default | Description |
|----------|---------|-------------|
| `STREAMING_MODE` | `nzbdav` | Streaming mode: `nzbdav` or `stremio` |

#### NZB Fallback

| Variable | Default | Description |
|----------|---------|-------------|
| `NZBDAV_MAX_SELF_REDIRECTS` | `500` | Max Stremio self-redirects during fallback chains before giving up |

#### Stream Proxy

| Variable | Default | Description |
|----------|---------|-------------|
| `NZBDAV_PROXY_ENABLED` | `true` | Stream through a local proxy with buffering and reconnection. When disabled, players are redirected directly to the WebDAV URL |
| `NZBDAV_STREAM_BUFFER_MB` | `128` | Internal proxy buffer size in MB. Larger buffers absorb network jitter but use more memory (min: 8) |
| `NZBDAV_STREAM_MAX_RECONNECTS` | `30` | Max upstream reconnect attempts before giving up on a proxied stream |

#### NZB Database

| Variable | Default | Description |
|----------|---------|-------------|
| `FILTER_DEAD_NZBS` | `true` | Filter dead (previously failed) NZBs from search results |
| `INCLUDE_TIMEOUTS_AS_DEAD_NZBS` | `true` | Store timed-out NZBs in the dead cache. When `false`, only permanently failed NZBs are cached |

#### Search Behavior

| Variable | Default | Description |
|----------|---------|-------------|
| `ENABLE_REMAKE_DETECTION` | `true` | Filter out results from the wrong version of remade/rebooted shows |
| `ALLOW_MULTI_EPISODE_FILES` | `true` | Allow streaming from combined multi-episode files (e.g. S01E01E02) |
| `URL_DEDUP` | `true` | Remove duplicate results with identical download URLs |
| `LIBRARY_SEARCH_THRESHOLD` | `0` | Ultimate Library: scan WebDAV before indexer queries; if ≥ N matches found, skip indexers entirely. Sub-threshold scans are discarded. NzbDAV streaming mode only. 0 = disabled, 1-10 = active |

#### HTTP Proxy

| Variable | Default | Description |
|----------|---------|-------------|
| `PROXY_MODE` | `disabled` | Proxy mode: `disabled` or `http` |
| `PROXY_URL` | — | HTTP proxy URL |

#### Health Checking

| Variable | Default | Description |
|----------|---------|-------------|
| `ZYCLOPS_ENDPOINT` | `https://zyclops.elfhosted.com` | Zyclops verification endpoint. Override for self-hosted |
| `HEALTH_CHECK_ENABLED` | `false` | Enable NNTP health checks |
| `HEALTH_CHECK_NNTP_HOST` | — | NNTP server hostname (auto-enables health checks when set) |
| `HEALTH_CHECK_NNTP_PORT` | `563` | NNTP server port |
| `HEALTH_CHECK_NNTP_TLS` | `true` | Use TLS for NNTP connection |
| `HEALTH_CHECK_NNTP_USER` | — | NNTP account username |
| `HEALTH_CHECK_NNTP_PASS` | — | NNTP account password |

#### Admin / Maintenance

| Variable | Default | Description |
|----------|---------|-------------|
| `RESET_PASSWORD` | — | One-time password reset. Format: `username:newpassword` or just `newpassword` (single-user only). Remove after restart |
| `NODE_ENV` | — | Set to `production` for production deployments (set automatically in Docker) |

Most UI-specific settings (filters, sort order, display preferences) are configured through the web UI only.

## Installing in Stremio

Once the server is running and configured:

1. Open the web UI and copy your personal addon URL from the dashboard (it contains your unique manifest key)
2. In Stremio, go to the addon catalog and paste the URL
3. The addon will appear in your stream results when you browse movies and TV shows

Each user gets a unique manifest key, so multiple users can share a single Usenet Ultimate instance with their own addon URLs.

## Advanced: Invisible Proxy with Tailscale + Squid

If you want indexer requests to originate from a different IP (e.g., a home server) without exposing a proxy to the public internet, you can combine Tailscale and Squid. Tailscale creates an encrypted mesh network between your machines, and Squid runs a proxy that's only accessible over that private network — no port forwarding, no firewall rules, no authentication needed. The "invisible" part: Squid strips all proxy-identifying headers so indexers see a normal direct connection from your tailscale device's IP (e.g., a home server).

### 1. Install Tailscale on Both Machines

On your **Usenet Ultimate host** and your **home server** (any non Usenet Ultimate host machine):

```bash
curl -fsSL https://tailscale.com/install.sh | sh
tailscale up
```

After connecting, each machine gets a stable Tailscale IP (e.g., `100.x.y.z`). All Tailscale nodes use the `100.64.0.0/10` CGNAT range — this is universal across all Tailscale networks. Confirm connectivity:

```bash
# From your Usenet Ultimate host, ping the home server
ping <vps-tailscale-ip>
```

### 2. Install and Configure Squid on the home server

```bash
# Debian/Ubuntu
apt update && apt install squid -y
```

Replace `/etc/squid/squid.conf` with the following (adjust the `http_port` IP to your home server Tailscale IP):

```squid
# ==========================================================
# NETWORK & DNS
# ==========================================================
# Force IPv4 for outgoing connections to avoid "No Route" errors
tcp_outgoing_address 0.0.0.0

# Privacy-focused DNS (Cloudflare)
dns_nameservers 1.1.1.1 1.0.0.1

# Bind to your VPS Tailscale IP only — not reachable from the public internet
# Replace with your VPS's actual Tailscale IP and desired port
http_port 100.x.y.z:3128

# ==========================================================
# ACCESS CONTROL
# ==========================================================
# 100.64.0.0/10 is the universal Tailscale CGNAT range
acl tailscale_net src 100.64.0.0/10
acl SSL_ports port 443
acl Safe_ports port 80
acl Safe_ports port 443
acl CONNECT method CONNECT

# ==========================================================
# SECURITY RULES
# ==========================================================
http_access deny !Safe_ports
http_access deny CONNECT !SSL_ports
http_access allow localhost
http_access allow tailscale_net
http_access deny all

# ==========================================================
# INVISIBILITY
# ==========================================================
# Strip all headers that reveal this is a proxy
forwarded_for off
request_header_access Via deny all
request_header_access X-Forwarded-For deny all
request_header_access Proxy-Connection deny all

# ==========================================================
# HOUSEKEEPING
# ==========================================================
# Adjust coredump_dir to match your system's Squid cache path
# Debian/Ubuntu: /var/spool/squid
# macOS (Homebrew): /opt/homebrew/var/cache/squid
coredump_dir /var/spool/squid
refresh_pattern . 0 20% 4320
```

**Note:** The `coredump_dir` path varies by OS and install method. Common paths:

| Platform | Path |
|----------|------|
| Debian/Ubuntu | `/var/spool/squid` |
| macOS (Homebrew) | `/opt/homebrew/var/cache/squid` |
| Alpine | `/var/cache/squid` |

Check your system's default with `squid -v | grep DEFAULT_SWAP_DIR` or look at the stock config that shipped with the package.

Restart Squid:

```bash
systemctl restart squid
systemctl enable squid
```

Since Squid binds to the Tailscale IP and only accepts connections from the `100.64.0.0/10` range, it's completely inaccessible from the public internet.

### 3. Configure Usenet Ultimate

In the web UI, go to **Settings** and set:

- **Proxy Mode**: `http`
- **Proxy URL**: `http://<vps-tailscale-ip>:3128`

Or via environment variables:

```yaml
environment:
  PROXY_MODE: http
  PROXY_URL: http://100.x.y.z:3128
```

Indexer requests will now route through the home server. The addon logs the exit IP at startup via ipify — verify it matches your home server public IP.

### 4. Per-Indexer Proxy Control

Not every indexer needs to go through the proxy. In the web UI, each indexer has a proxy toggle — enable it only for indexers that are rate-limiting or blocking your home IP.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              Stremio Player                             │
│                    (stream/manifest requests & playback)                 │
└───────────────────┬──────────────────────────────────▲──────────────────┘
                    │ manifest/stream req              │ video stream
                    ▼                                  │ (HTTP response)
┌═════════════════════════════════════════════════════════════════════════┐
║                           Express Server                                ║
║          (all routes, middleware, and handlers run inside Express)       ║
║                                                                         ║
║  ┌──────────┐  ┌──────────────┐  ┌───────────────┐  ┌───────────────┐  ║
║  │ Auth     │  │ Stremio SDK  │  │ REST API      │  │ Static Files  │  ║
║  │ (JWT)    │  │ (addon)      │  │ (config/mgmt) │  │ (React UI)    │  ║
║  └──────────┘  └──────┬───────┘  └───────────────┘  └───────────────┘  ║
║                        │                                                ║
║                        ▼                                                ║
║  ┌───────────────────────────────────────────────────────────────────┐  ║
║  │                     Search Orchestrator                           │  ║
║  │                                                                   │  ║
║  │  ┌────────────┐  ┌────────────┐  ┌────────────┐                  │  ║
║  │  │ Title      │  │ ID Resolver│  │ Search     │                  │  ║
║  │  │ Resolver   │  │ (IMDB→TMDB/│  │ Cache      │                  │  ║
║  │  │ (alt       │  │  TVDB/     │  │ (node-     │                  │  ║
║  │  │  titles)   │  │  TVMaze)   │  │  cache)    │                  │  ║
║  │  └────────────┘  └────────────┘  └────────────┘                  │  ║
║  │                                                                   │  ║
║  │  ┌────────────┐  ┌────────────┐  ┌────────────┐                  │  ║
║  │  │ Newznab    │  │ Prowlarr   │  │ EasyNews   │                  │  ║
║  │  │ Client     │  │ Searcher   │  │ Searcher   │                  │  ║
║  │  │ (XML/RSS)  │  │ (API sync) │  │ (Solr API) │                  │  ║
║  │  └────────────┘  └────────────┘  └────────────┘                  │  ║
║  └──────────────────────┬────────────────────────────────────────────┘  ║
║                         │                                               ║
║                         ▼                                               ║
║  ┌───────────────────────────────────────────────────────────────────┐  ║
║  │                     Result Processor                              │  ║
║  │                                                                   │  ║
║  │  ┌────────────┐  ┌────────────┐  ┌────────────┐                  │  ║
║  │  │ Metadata   │  │ Title      │  │ Dedup &    │                  │  ║
║  │  │ Parser     │  │ Matcher    │  │ Sort/Filter│                  │  ║
║  │  │ (quality,  │  │ (fuzzy,    │  │ (per-media │                  │  ║
║  │  │  codec,    │  │  diacrit-  │  │  profiles, │                  │  ║
║  │  │  HDR,      │  │  ics,      │  │  priority  │                  │  ║
║  │  │  audio)    │  │  strict)   │  │  chains)   │                  │  ║
║  │  └────────────┘  └────────────┘  └────────────┘                  │  ║
║  └──────────────────────┬────────────────────────────────────────────┘  ║
║                         │                                               ║
║                         ▼                                               ║
║  ┌───────────────────────────────────────────────────────────────────┐  ║
║  │                  Health Check Coordinator                         │  ║
║  │                                                                   │  ║
║  │  ┌────────────┐  ┌────────────┐  ┌────────────┐                  │  ║
║  │  │ NZB Parser │  │ Archive    │  │ Segment    │                  │  ║
║  │  │ (XML→files │  │ Inspector  │  │ Cache      │                  │  ║
║  │  │  & segs)   │  │ (RAR4/5,   │  │ (persist,  │                  │  ║
║  │  └────────────┘  │  7z, ZIP)  │  │  disk)     │                  │  ║
║  │                  └────────────┘  └────────────┘                  │  ║
║  │  ┌────────────┐  ┌────────────┐  ┌────────────┐                  │  ║
║  │  │ NNTP Pool  │  │ Article    │  │ Batch      │                  │  ║
║  │  │ (TLS,      │  │ Checker    │  │ Processor  │                  │  ║
║  │  │  conn      │  │ (STAT,     │  │ (smart/    │                  │  ║
║  │  │  reuse)    │  │  pipelined)│  │  fixed)    │                  │  ║
║  │  └────────────┘  └────────────┘  └────────────┘                  │  ║
║  └──────────────────────┬────────────────────────────────────────────┘  ║
║                         │                                               ║
║                         ▼                                               ║
║  ┌───────────────────────────────────────────────────────────────────┐  ║
║  │                     Stream Builder                                │  ║
║  │                                                                   │  ║
║  │  ┌────────────┐  ┌────────────┐  ┌────────────┐                  │  ║
║  │  │ Stream     │  │ Binge Group│  │ Fallback   │                  │  ║
║  │  │ Display    │  │ Builder    │  │ Manager    │                  │  ║
║  │  │ (custom    │  │ (auto-play │  │ (unlimited │                  │  ║
║  │  │  format)   │  │  matching) │  │  cands)    │                  │  ║
║  │  └────────────┘  └────────────┘  └────────────┘                  │  ║
║  └──────────────────────┬────────────────────────────────────────────┘  ║
║                         │                                               ║
║                         ▼                                               ║
║  ┌───────────────────────────────────────────────────────────────────┐  ║
║  │              Stream Handler (NzbDAV 302 redirect)                  │  ║
║  │                                                                   │  ║
║  │  ┌────────────┐  ┌────────────┐  ┌────────────┐                  │  ║
║  │  │ NzbDAV API │  │ WebDAV     │  │ Fallback   │                  │  ║
║  │  │ (submit    │  │ Discovery  │  │ Handler    │                  │  ║
║  │  │  NZB, poll │  │ (find      │  │ (auto-     │                  │  ║
║  │  │  status)   │  │  video)    │  │  retry,    │                  │  ║
║  │  └────────────┘  └────────────┘  │  self-redir)│                 │  ║
║  │                                  └────────────┘                  │  ║
║  │  ┌────────────┐  ┌────────────┐                                  │  ║
║  │  │ Stream     │  │ Failure    │                                  │  ║
║  │  │ Cache      │  │ Video      │                                  │  ║
║  │  │ (pending,  │  │ (3hr MP4,  │                                  │  ║
║  │  │  ready,    │  │  anti-skip)│                                  │  ║
║  │  │  failed)   │  └────────────┘                                  │  ║
║  │  └────────────┘                                                  │  ║
║  └──────────────────────┬───────────▲────────────────────────────────┘  ║
║                submit NZB│          │302 redirect (WebDAV URL)          ║
╚═════════════════════════╪══════════╪════════════════════════════════════╝
                          ▼           │
┌─────────────────────────────────────────────────────────────────────────┐
│                          NzbDAV Instance                                │
│              (download, assemble, serve via WebDAV)                      │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Stremio** sends a stream request with an IMDB ID to the addon
2. **Search Orchestrator** resolves the title, fetches alternate names, and searches all indexers in parallel
3. **Result Processor** parses metadata, applies title matching, deduplicates across indexers, and sorts by user-defined priority chains
4. **Health Check Coordinator** downloads NZBs, inspects archive headers, checks segment availability via NNTP, and caches results
5. **Stream Builder** formats verified results for Stremio display, assigns binge groups, and registers fallback candidates
6. **Stream Handler** submits the chosen NZB to NzbDAV, discovers the video file via WebDAV, and redirects Stremio directly to the WebDAV URL. If the stream fails, the fallback handler automatically tries the next candidate with self-redirect to reset Stremio's timeout

### File Storage

All persistent data lives in the `config/` directory (single Docker volume):

| File | Purpose |
|------|---------|
| `config.json` | All settings, indexers, filters, display preferences |
| `users.json` | User accounts with bcrypt password hashes and manifest keys |
| `healthy-nzbs.json` | NZB Database: successfully streamed NZBs (ready cache) |
| `dead-nzbs.json` | NZB Database: failed NZBs from streaming and health checks |
| `stats.json` | Per-indexer query counts, response times, grab statistics |
| `reputation.json` | Release, release-group, and indexer outcome evidence |
| `version-cache.json` | Cached latest versions of Prowlarr, SABnzbd, Chrome, Alpine |

## Releasing

The [stable](.github/workflows/publish-v1.9.4.yml) and [beta](.github/workflows/publish-v1.10.2-beta.yml) publication workflows build from pinned commits. They run tests on both architectures and check each image offline before publishing. Only stable updates `latest`.

For local releases, `release.sh` handles version bumps and Docker builds. Its `--beta` mode skips the Git tag and GitHub prerelease.

```bash
./release.sh patch                  # 1.0.0 -> 1.0.1
./release.sh minor --push           # Build + push to GitHub
./release.sh major --clean --push   # Full major release
./release.sh patch --dry-run        # Preview without executing
```

## Project Structure

```
src/
  addon/        Stremio addon (search orchestration, stream building, health coordination)
  archive/      RAR4, RAR5, 7-Zip, ZIP header parsers for archive inspection
  auth/         JWT authentication and bcrypt password hashing
  config/       Schema, migrations, CRUD operations
  health/       NNTP health check pipeline (article sampling, segment cache)
  nzbdav/       NzbDAV API, WebDAV client, stream handler, fallback manager
  parsers/      Newznab client, metadata extraction, title matching
  routes/       Express route handlers
  searchers/    EasyNews, Prowlarr, NZBHydra search implementations
ui/             React + Tailwind configuration dashboard (Vite, PWA)
```

---

## License

[MIT](LICENSE)

---

**Disclaimer:** This software is provided strictly as a technical tool. It is your responsibility to ensure all content accessed through Usenet Ultimate complies with applicable laws. This project does not endorse or encourage copyright infringement in any form.
