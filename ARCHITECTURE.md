# cherwell-mcp — Architecture

A stdio [Model Context Protocol](https://modelcontextprotocol.io) server exposing Cherwell CSM
business objects, saved searches, attachments, users and teams, published as an npm package with a `cherwell-mcp` executable.

The API contract (auth flow, routes, payload shapes) is ported from the internal .NET solution
`CherwellApi` (`CherwellApiAuthProvider`, `CherwellApiRequestExecutor`, `ApiRoutes`).

## Layers

```
┌─────────────────────────────────────────────────────┐
│ src/index.ts        entry point (bin), stdio wiring │
├─────────────────────────────────────────────────────┤
│ src/tools/          MCP tool definitions (zod)      │
├─────────────────────────────────────────────────────┤
│ src/format.ts       compact response shaping        │
├─────────────────────────────────────────────────────┤
│ src/api.ts          typed Cherwell operations,      │
│                     name→ID resolution, schema cache│
│ src/saved-searches.ts, attachments.ts, directory.ts │
│                     one class per Cherwell area     │
├─────────────────────────────────────────────────────┤
│ src/profiles.ts     object profiles (local JSON)    │
│ src/attachment-files.ts  attachments directory      │
├─────────────────────────────────────────────────────┤
│ src/client.ts       HTTP client: bearer injection,  │
│                     401 → re-login → retry once     │
├─────────────────────────────────────────────────────┤
│ src/auth.ts         token manager (password grant,  │
│                     expiry buffer, single-flight)   │
├─────────────────────────────────────────────────────┤
│ src/config.ts       env-var configuration           │
│ src/errors.ts       typed errors                    │
└─────────────────────────────────────────────────────┘
```

- **config.ts** — reads and validates environment variables at startup; fails fast with a
  message listing every missing variable. No credentials ever appear in tool output or logs.
- **auth.ts** — `TokenManager`. `POST {base}/CherwellAPI/token?auth_mode={mode}&api_key={clientId}`
  with form-urlencoded `grant_type=password`, `client_id`, `username`, `password`. Caches the
  access token and treats it as expired 10 minutes before its actual expiry (same buffer as the
  .NET `CherwellApiAuthProvider`). Concurrent callers share one in-flight login (single-flight,
  mirroring the .NET semaphore).
- **client.ts** — `CherwellClient.request()`. Adds `Authorization: Bearer`, executes via `fetch`,
  and on `401` invalidates the token and retries exactly once (mirroring
  `CherwellApiRequestExecutor`). Non-2xx responses become `CherwellApiError` carrying status and
  response body; Cherwell's in-band errors (`hasError`/`errorMessage` in a 200 response) are also
  surfaced as errors. `download()` and `upload()` share the same path for binary content.
- **api.ts** — typed wrappers over the REST routes plus ergonomics the raw API lacks:
  - `resolveBusObId()` — tools accept either a business object **name** (`Incident`) or a
    **busObId** (32-hex); names are resolved via `getbusinessobjectsummary/busobname/{name}`.
  - Template cache — `getbusinessobjecttemplate` results are cached per busObId and used to map
    field **names/display names** to Cherwell field IDs for saves and search filters.
- **format.ts** — compact response shapes. Cherwell returns seven metadata keys per field, so a
  single Incident is ~110 KB of JSON. Read tools return `{fieldName: value}` maps by default
  (~8× smaller, or ~400× with a `fields` filter) and the untouched payload only on `raw: true`.
- **saved-searches.ts**, **attachments.ts**, **directory.ts** — operations on one Cherwell area each, exposed as
  properties of `CherwellApi`. Names are resolved to IDs; an ambiguous name is an error listing the candidates.
- **profiles.ts** — `ProfileStore`: field sets per Cherwell host and busObId in one JSON file. Re-read on every
  access, written via a temporary file and rename; an invalid file is reported and never overwritten.
- **attachment-files.ts** — decides by content what can be shown inline (text ≤ 100 KB, PNG/JPEG/GIF/WebP
  ≤ 3 MB; files over 50 MB are refused) and confines disk access to `CHERWELL_ATTACHMENTS_DIR`: safe names, no
  overwriting, real paths checked after resolving symbolic links.
- **schema-map.ts** — reads object schemas four at a time into one compact model; a failed object is reported, not
  fatal. **schema-mermaid.ts** draws a deliberately limited diagram, **schema-instructions.ts** tells the model how
  to answer questions from the JSON file and build a page from it, **schema-page.ts** renders the standard page (CSP blocks all requests).
- **instructions.ts** — server instructions that tell the model to consult object profiles.
- **tools/** — one module per area plus `shared.ts`; modifying tools are skipped in read-only mode. MCP tools (see catalog). Handlers validate input with zod, call `api.ts`, and
  return pretty-printed JSON; failures return `isError: true` with a readable message.
- **index.ts** — `#!/usr/bin/env node` entry. Loads config, builds the server, connects a
  `StdioServerTransport`. Diagnostics go to **stderr only** (stdout is the protocol channel).

## Cherwell REST routes used

| Operation | Route |
|---|---|
| Login | `POST CherwellAPI/token?auth_mode={mode}&api_key={key}` |
| List object summaries | `GET CherwellAPI/api/V1/getbusinessobjectsummaries/type/{type}` |
| Summary by name | `GET CherwellAPI/api/V1/getbusinessobjectsummary/busobname/{name}` |
| Template (schema) | `POST CherwellAPI/api/V1/getbusinessobjecttemplate` |
| Read by RecID | `GET CherwellAPI/api/V1/getbusinessobject/busobid/{id}/busobrecid/{recId}` |
| Read by Public ID | `GET CherwellAPI/api/V1/getbusinessobject/busobid/{id}/publicid/{publicId}` |
| Create / Update | `POST CherwellAPI/api/V1/savebusinessobject` |
| Delete | `DELETE CherwellAPI/api/V1/deletebusinessobject/busobid/{id}/busobrecid/{recId}` |
| Search / run saved search | `POST CherwellAPI/api/V1/getsearchresults` |
| One-Steps of an object | `GET CherwellAPI/api/V1/getonestepactions/association/{busObId}` |
| Object schema | `GET CherwellAPI/api/V1/getbusinessobjectschema/busobid/{id}?includerelationships=true` |
| Quick search | `POST CherwellAPI/api/V1/getquicksearchresults` |
| List saved searches | `GET CherwellAPI/api/V1/getsearchitems/association/{id}` |
| List attachments | `POST CherwellAPI/api/V1/getbusinessobjectattachments` |
| Download attachment | `GET CherwellAPI/api/V1/getbusinessobjectattachment/attachmentid/{attId}/busobid/{id}/busobrecid/{recId}` |
| Upload attachment part | `POST CherwellAPI/api/V1/uploadbusinessobjectattachment/filename/{name}/busobid/{id}/{busobrecid\|publicid}/{ref}/offset/{offset}/totalsize/{size}` |
| Remove attachment | `DELETE CherwellAPI/api/V1/removebusinessobjectattachment/attachmentid/{attId}/busobid/{id}/{busobrecid\|publicid}/{ref}` |
| User by login | `GET CherwellAPI/api/V2/getuserbyloginid?loginid={login}&loginidtype={Internal\|Windows}` |
| User by public ID | `GET CherwellAPI/api/V1/getuserbypublicid/publicid/{publicId}` |
| Teams / user's teams | `GET CherwellAPI/api/V1/getteams`, `GET CherwellAPI/api/V1/getusersteams/userrecordid/{recId}` |
| Add to team | `POST CherwellAPI/api/V1/addusertoteam` |
| Remove from team | `DELETE CherwellAPI/api/V1/removeuserfromteam/teamid/{teamId}/userrecordid/{recId}` |

## Tool catalog

The tools added in 0.2 are listed in the [README](README.md#tools). Record tools:

| Tool | Purpose |
|---|---|
| `list_business_object_summaries` | Discover objects and their busObIds (`All`/`Major`/`Supporting`/`Lookup`/`Groups`) |
| `get_business_object_template` | Field schema (IDs, names, required flags) for an object |
| `get_business_object` | Read one record by RecID or Public ID |
| `create_business_object` | Create a record from a `{fieldName: value}` map |
| `update_business_object` | Update fields of an existing record (by RecID or Public ID) |
| `delete_business_object` | Delete a record by RecID |
| `search_business_objects` | Query records with field filters (`eq`/`gt`/`lt`/`contains`/`startswith`), field selection, paging |

Save semantics: the server fetches the object's template, maps the caller's field names to field
IDs, marks only the provided fields `dirty: true`, and posts `savebusinessobject` (with
`busObRecId`/`busObPublicId` for updates, without for creates).

Search filter semantics (Cherwell's): filters on the **same** field OR together; filters on
**different** fields AND together.

All read tools accept `raw: true` to bypass compact shaping; `get_business_object` and
`search_business_objects` accept a `fields` list to return only selected fields.

### Verified against a live instance

The seven record tools of 0.1 were exercised end-to-end against a real (non-production) Cherwell 10.x host on
2026-09-27: login, 141 object summaries, Incident template, filtered search, record read, and a
full create → read → update → verify → delete cycle (test incident created and removed, zero rows
left behind). Field-name → field-ID mapping works with the IDs returned by
`getbusinessobjecttemplate`.

The tools added in 0.2 (object profiles, saved searches, attachments, users and teams) were tested against a live
instance in December 2026. That test showed that the upload call returns the ID of the stored file, not of the
attachment, so `upload_attachment` looks the attachment ID up afterwards.

**Not yet verified live:** the schema map and quick search. Their routes and payloads come from public documentation and
clients of the Cherwell API and are covered only by tests with mocked responses.

## Configuration (environment variables)

| Variable | Required | Description |
|---|---|---|
| `CHERWELL_BASE_URL` | yes | CSM host root, e.g. `https://csm.example.com` (the `CherwellAPI/...` path is appended) |
| `CHERWELL_CLIENT_ID` | yes | REST API client key (from CSM Administrator) |
| `CHERWELL_USERNAME` | yes | Cherwell user login |
| `CHERWELL_PASSWORD` | yes | Cherwell user password |
| `CHERWELL_AUTH_MODE` | no | `internal` (default), `windows`, `ldap`, or `saml` |
| `CHERWELL_TIMEOUT_MS` | no | Per-request timeout, default `30000` |
| `CHERWELL_READ_ONLY` | no | `true` or `1` removes every tool that modifies Cherwell; default `false` |
| `CHERWELL_PROFILES_FILE` | no | Object profiles file, default `~/.cherwell-mcp/profiles.json` |
| `CHERWELL_ATTACHMENTS_DIR` | no | The only directory attachments are saved to or uploaded from. Unset: no uploads, and files that cannot be shown in the chat are refused |

## npm packaging

- Package `cherwell-mcp`, `"type": "module"`, `bin: { "cherwell-mcp": "dist/index.js" }`.
- Only `dist/`, `README.md`, `LICENSE` are published (`files` allowlist); `prepublishOnly` builds.
- Runtime deps: `@modelcontextprotocol/server`, `zod`. Node ≥ 20 (built-in `fetch`).
- Consumers run it via `npx cherwell-mcp` from any MCP client config.

## Future

Related business objects (link/unlink/saverelated),
One-Step actions — both present in the .NET solution and mappable onto the
same client layer.
