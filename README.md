# cherwell-mcp

A [Model Context Protocol](https://modelcontextprotocol.io) server (stdio) for the
**Cherwell CSM REST API**. It lets MCP clients (Claude Code, Claude Desktop, etc.)
create, read, update, delete and search Cherwell business objects — Incidents,
Problems, Changes, or any custom object — and work with saved searches, attachments, users and teams. It can also
[map your entire data model](#see-your-whole-cherwell-data-model) as an interactive page.

## See your whole Cherwell data model

Ask your assistant one question and get an interactive map of your system: every object, field, relationship and
One-Step, in a single HTML file you can open offline.

> Build an interactive schema map of our Cherwell.

<a href="docs/schema-map.md#see-the-whole-system"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/system-map-dark.png"><img alt="Map of the whole system: major objects such as Incident, Change Request and Service with links between them, and the Configuration Item group shown as one box" src="docs/images/system-map-light.png"></picture></a>

*The whole system at a glance: major objects first, supporting objects and lookups one click away.*

### Ask questions about it

The assistant can also fetch the same schema as searchable data: all objects, fields, relationships and One-Steps. Ask in
your own words, and it looks up the answer for you:

| You ask | The assistant finds |
|---|---|
| Which objects are linked to Vendor? | Contract, Computer, Network Device, Printer and Software |
| Which required fields does Cherwell calculate itself? | Priority on Incident, Problem, Change Request, Release and Service Request |
| Which One-Steps on Incident send a notification? | Email Customer and Notify Major Incident Team, judging by their names |

### Explore it yourself

<a href="docs/schema-map.md#trace-links-of-a-group"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/group-map-dark.png"><img alt="Schema map with the Configuration Item group expanded and Server selected: only its links to Change Request, SLA, Service and Problem stand out" src="docs/images/group-map-light.png"></picture></a>

*What does a server touch? Expand the Configuration Item group and select Server: Change Request, SLA, Service and Problem.*

<table>
<tr>
<td width="50%" valign="top">

**Plan a migration**<br>
<em>“Which Incident fields are calculated or filled in automatically?”</em>

<a href="docs/schema-map.md#plan-a-migration"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/calculated-fields-dark.png"><img alt="Incident fields filtered to calculated and auto-filled ones, with colored property labels" src="docs/images/calculated-fields-light.png"></picture></a>

See which values Cherwell produces itself, then export a CSV that already has empty <em>Target field</em> and <em>Mapping notes</em> columns.

</td>
<td width="50%" valign="top">

**Build an integration**<br>
<em>“What must I send to create an incident?”</em>

<a href="docs/schema-map.md#build-an-integration"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/required-fields-dark.png"><img alt="The seven required Incident fields with codes, types and sizes" src="docs/images/required-fields-light.png"></picture></a>

Required fields with the code the API expects, the type, the size and whether Cherwell validates the value.

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Understand an unfamiliar system**<br>
<em>“How is Incident connected to everything else?”</em>

<a href="docs/schema-map.md#understand-an-unfamiliar-system"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/relationships-dark.png"><img alt="Relationship diagram of Incident with cardinality such as N to 1 next to each linked object" src="docs/images/relationships-light.png"></picture></a>

Neighbors with their cardinality, lookups listed separately. Every object is one click away.

</td>
<td width="50%" valign="top">

**Take stock of automation**<br>
<em>“Which One-Steps do we have on Incident?”</em>

<a href="docs/schema-map.md#take-stock-of-automation"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/one-steps-dark.png"><img alt="List of One-Steps on Incident with scope and folder" src="docs/images/one-steps-light.png"></picture></a>

One-Steps by object with scope and folder, ready to export for a review or cleanup.

</td>
</tr>
</table>

- **Definitions only.** The map never reads your tickets or other records.
- **Private.** The page is one local file that makes no network requests.
- **Flexible.** The assistant can also build a custom page from the same data for your task.

The screenshots and answers come from a fictional system. [How the schema map works](#schema-map) · [Set it up](#usage)

## Requirements

- Node.js ≥ 20
- A Cherwell REST API **client key** (created in CSM Administrator → Security → Edit REST API client settings)
- A Cherwell user account the server will act as

## Configuration

The server is configured via environment variables. Local files are limited to
[object profiles](#object-profiles), [schema maps](#schema-map) and attachments:

| Variable | Required | Description |
|---|---|---|
| `CHERWELL_BASE_URL` | yes | CSM host root, e.g. `https://csm.example.com` |
| `CHERWELL_CLIENT_ID` | yes | REST API client key |
| `CHERWELL_USERNAME` | yes | Cherwell user login |
| `CHERWELL_PASSWORD` | yes | Cherwell user password |
| `CHERWELL_AUTH_MODE` | no | `internal` (default), `windows`, `ldap`, or `saml` |
| `CHERWELL_TIMEOUT_MS` | no | Per-request timeout in milliseconds, default `30000` |
| `CHERWELL_READ_ONLY` | no | `true` or `1` removes every tool that modifies Cherwell; default `false` |
| `CHERWELL_PROFILES_FILE` | no | Object profiles file, default `~/.cherwell-mcp/profiles.json` |
| `CHERWELL_ATTACHMENTS_DIR` | no | The only directory attachments are saved to or uploaded from. Unset: no uploads, and files that cannot be shown in the chat are refused |

The server exits with a descriptive error at startup if a required variable is missing or a value is invalid.

## Usage

### Claude Code

```sh
claude mcp add cherwell \
  --env CHERWELL_BASE_URL=https://csm.example.com \
  --env CHERWELL_CLIENT_ID=<client-key> \
  --env CHERWELL_USERNAME=<user> \
  --env CHERWELL_PASSWORD=<password> \
  -- npx -y cherwell-mcp
```

### Claude Desktop / generic MCP client

```json
{
  "mcpServers": {
    "cherwell": {
      "command": "npx",
      "args": ["-y", "cherwell-mcp"],
      "env": {
        "CHERWELL_BASE_URL": "https://csm.example.com",
        "CHERWELL_CLIENT_ID": "<client-key>",
        "CHERWELL_USERNAME": "<user>",
        "CHERWELL_PASSWORD": "<password>"
      }
    }
  }
}
```

## Tools

| Tool | Purpose |
|---|---|
| `list_business_object_summaries` | Discover business objects and their IDs (`Major`, `Supporting`, `Lookup`, `Groups`, `All`) |
| `get_business_object_template` | Field schema of an object (names, IDs, required flags) |
| `get_business_object` | Read one record by record ID or public ID |
| `create_business_object` | Create a record from a `{fieldName: value}` map |
| `update_business_object` | Update selected fields of an existing record |
| `delete_business_object` | Permanently delete a record |
| `search_business_objects` | Filtered search with paging and field selection |
| `get_schema_map` | [Data model](#schema-map) as an interactive HTML page, searchable JSON, or a Mermaid diagram |
| `quick_search` | Full-text search across several objects at once |
| `list_saved_searches` | Searches saved in Cherwell for an object, with scope and folder |
| `run_saved_search` | Run a saved search by name or ID, with prompts and paging |
| `list_attachments` | Files and links attached to a record |
| `get_attachment` | Show an image or short text; save any other file to `CHERWELL_ATTACHMENTS_DIR` |
| `upload_attachment` | Attach a file from `CHERWELL_ATTACHMENTS_DIR` to a record |
| `delete_attachment` | Permanently remove an attachment |
| `get_user` | Look up a user by login or public ID |
| `list_teams` / `get_user_teams` | All teams / the teams of one user |
| `add_user_to_team` / `remove_user_from_team` | Change team membership |
| `list_object_profiles` / `save_object_profile` / `delete_object_profile` | Manage object profiles |

Every tool carries MCP annotations (`readOnlyHint`, `destructiveHint`) so clients can decide when to ask
for confirmation.

Everywhere a business object is expected, tools accept either its **name** (`Incident`) or its
32-character **busObId**. Fields are addressed by **name or display name**; the server resolves
them to Cherwell field IDs internally.

### Schema map

`get_schema_map` describes the data model for analysis or migration: field types, sizes, required flags and
relationships of major, supporting and lookup objects. It reads definitions only, never records.
Calculated and auto-filled fields are marked, but their expressions are not part of the documented API. Fields also
show the group (folder) they belong to and the validation details Cherwell reports. One-Steps are listed
per object: only those the API account can see, without their steps.

The tool makes two requests per object, so mapping a large system takes a while. Pass `businessObjects` or `kinds` to
limit it.

The assistant picks the `format` that fits your request:

| `format` | Result |
|---|---|
| `html` | A standard interactive page: searchable objects, fields, relationships, a map and CSV export for field mapping. One file, no network requests. |
| `json` | A JSON file with the full schema, which the assistant searches to answer your questions. The client must be able to read local files, as Claude Code can. |
| `data` (default) | A small Mermaid diagram, the same JSON file and instructions for building a custom page. The client must be able to read and write files. |

Files are stored in `~/.cherwell-mcp/schemas/`. They reveal how your system is built, so share them with care.

### Object profiles

Tell the assistant once which fields you work with, and it stops asking:

> For incidents I only need ID, status, short description and owner. Set Source to "Chat" on new ones.

The server checks the names against the Cherwell schema and stores a profile, separately for each Cherwell host:

```json
{
  "csm.example.com": {
    "6dd53665c0c24cab86870a21cf6434ae": {
      "name": "Incident",
      "read": ["IncidentID", "Status", "ShortDescription", "OwnedBy"],
      "create": { "fields": ["ShortDescription", "Priority"], "defaults": { "Source": "Chat" } },
      "update": ["Status", "OwnedBy"],
      "notes": "Fill CloseDescription before closing."
    }
  }
}
```

- `read` applies to `get_business_object` and `search_business_objects` when no `fields` are passed; the
  response then contains `profileApplied: true`. Pass `allFields: true` or `raw: true` to bypass it.
- `create.defaults` fill in fields left out on create and are reported as `profileDefaultsApplied`.
- `create.fields`, `update` and `notes` are guidance for the assistant; other fields remain allowed.

The file contains no credentials or record data. Edit it by hand, or point `CHERWELL_PROFILES_FILE` at a
shared copy to use the same profiles across a team.

### Response size

Cherwell wraps every field in seven keys of metadata, so one raw Incident is ~110 KB — far more
than an LLM context can afford. The read tools therefore return a compact form by default: a flat
`{fieldName: value}` map alongside the record identifiers. Measured against a live instance:

| Call | Compact | Raw (`raw: true`) |
|---|---|---|
| `get_business_object` (one incident, ~400 fields) | 13.8 KB | 111 KB |
| `get_business_object` with `fields: ["IncidentID","Status","ShortDescription"]` | 260 B | — |
| `list_business_object_summaries` (141 objects) | 20 KB | 61 KB |
| `get_business_object_template` (Incident) | 35 KB | 93 KB |

Pass `fields` on `get_business_object` / `search_business_objects` to request only what you need,
and `raw: true` when you genuinely need Cherwell's original payload (field IDs, HTML, dirty flags).

### Example workflow

1. `list_business_object_summaries` → find `Incident`
2. `get_business_object_template` (`requiredOnly: true`) → see mandatory fields
3. `create_business_object` with `{"Description": "...", "Priority": "3", ...}`
4. `search_business_objects` with `[{"fieldName": "Status", "operator": "eq", "value": "New"}]`
5. `update_business_object` / `delete_business_object` by the returned `busObRecId`

## How it works

- Authenticates with the OAuth **password grant** against `POST /CherwellAPI/token`
  (`auth_mode` configurable). The token is cached and refreshed 10 minutes before expiry;
  a `401` triggers one automatic re-login + retry.
- Cherwell's in-band errors (HTTP 200 with `hasError: true`) are surfaced as tool errors.
- Templates are cached per business object, so repeated saves/searches don't re-fetch schemas.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design.

## Development

```sh
npm install
npm run build     # compile to dist/
npm start         # run the compiled server (needs CHERWELL_* env vars)
```

## Security notes

- Credentials live only in environment variables and are never included in tool output or logs.
- The account's Cherwell permissions bound what the tools can do — use a least-privilege account.
- `delete_business_object` and `delete_attachment` are irreversible; grant them deliberately.
- `CHERWELL_READ_ONLY=true` is enforced by the server: modifying tools are not registered. Annotations are only
  hints to the client. Local actions (profiles, saving attachments) remain available.
- Text in tickets and attachments is untrusted and may try to steer the assistant. Uploads are therefore limited
  to `CHERWELL_ATTACHMENTS_DIR`, with symbolic links resolved. Use a dedicated directory, not your home directory.

## License

MIT
