# Schema map gallery

Full-size views of the page that [`get_schema_map`](../README.md#schema-map) builds with `format: "html"`. The screenshots show
a fictional system.

## See the whole system

Major objects and the links between them. A group such as Configuration Item is one box until you expand it. Turn on
**Supporting** or **Lookups** to add those objects.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/system-map-dark.png"><img alt="Map of the whole system: major objects such as Incident, Change Request and Service with links between them, and the Configuration Item group shown as one box" src="images/system-map-light.png"></picture>

Full size: [light](images/system-map-light.png) · [dark](images/system-map-dark.png)

## Trace links of a group

Expand a group to see its members and their links to objects outside the group. Select a member, here Server, to keep only
its links in focus. **Open object** shows its fields and relationships.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/group-map-dark.png"><img alt="Schema map with the Configuration Item group expanded and Server selected: only its links to Change Request, SLA, Service and Problem stand out" src="images/group-map-light.png"></picture>

Full size: [light](images/group-map-light.png) · [dark](images/group-map-dark.png)

## Plan a migration

Calculated and auto-filled fields show which values Cherwell produces itself. **Export CSV** writes the visible fields with
empty *Target field* and *Mapping notes* columns.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/calculated-fields-dark.png"><img alt="Incident fields filtered to calculated and auto-filled ones, with colored property labels" src="images/calculated-fields-light.png"></picture>

Full size: [light](images/calculated-fields-light.png) · [dark](images/calculated-fields-dark.png)

## Build an integration

Required fields with the code the API expects, the type, the size and whether Cherwell validates the value.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/required-fields-dark.png"><img alt="The seven required Incident fields with codes, types and sizes" src="images/required-fields-light.png"></picture>

Full size: [light](images/required-fields-light.png) · [dark](images/required-fields-dark.png)

## Understand an unfamiliar system

Neighbors with their cardinality, lookups listed separately, and a table of all relationships below. Every object is one
click away.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/relationships-dark.png"><img alt="Relationship diagram of Incident with cardinality such as N to 1 next to each linked object" src="images/relationships-light.png"></picture>

Full size: [light](images/relationships-light.png) · [dark](images/relationships-dark.png)

## Take stock of automation

One-Steps the API account can see, with scope and folder. **Export CSV** adds their descriptions.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/one-steps-dark.png"><img alt="List of One-Steps on Incident with scope and folder" src="images/one-steps-light.png"></picture>

Full size: [light](images/one-steps-light.png) · [dark](images/one-steps-dark.png)
