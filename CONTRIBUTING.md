# Contributing to Confluence for Aides

Read [AGENTS.md](AGENTS.md), [the connection checklist](CONNECTION.md) and [the user guide](README.md) first. Keep synthetic fixtures, tests, original artwork and contributor instructions outside the runtime package.

## Creator checklist

- Keep the component ID, connection, connector, entry and host profile `confluence`. Match the reviewed `GroupS04` adapter. Leave site discovery, verification, credentials and requests with the workspace host.
- Limit the widget to recent changes. Never project body text into a list, grant the Skill data access or introduce an unrestricted request, retry or automatic write.
- Keep local writing, creating a remote draft, publishing and appending distinct. Add both accepted and denied contract cases for every change. Include tests for stale versions, revoked access, concurrent edits and lost replies at the host boundary.
- Supply both English and Simplified Chinese UI text. Keep the nine headings and translation IDs in the README files. Update the changelogs and version before requesting a release. Keep all original license notices.
- Suggested English About text is “Search a Confluence page tree, compare versions and review drafts before publishing.” Review metadata only after creation of an authorized public repository.

### Create and verify a project with the shared CLI

Follow [Development](README.md#development). Run the checks in a clean checkout with the workflow pin, then with the reviewed candidate CLI and matching debug server. Use only a disposable workspace. Compare the SHA-256 digest and file list from two clean builds. Check English, Simplified Chinese and English fallback in normal, empty, denied and error states. Include tool revisions, results, digest and known limitations with the proposed changes.

## Verify official release records

The local ZIP is for isolated tests only. Public release requires separate approval, a public non-fork repository with verified numerical identity, protected main and immutable version tags, approved workflows and a successful push check on the exact commit. Keep all four references pinned together. Never install credentials, add publishing scripts or grant the component access to signing keys.

Only the central publisher can admit a reviewed candidate. Verify the signed catalog, public package and digest before reconciling the display Release through the protected central workflow. Preview that workflow first. A missing showcase record does not justify moving a tag, creating a manual Release or uploading assets. Check the Marketplace source commit, version notes and Release link independently.
