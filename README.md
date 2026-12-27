# Confluence for Aides

[简体中文](README.zh-Hans.md)

## Overview

Find a decision in Confluence Cloud, check which revision it came from and prepare a follow-up page. You choose the site, space and page tree. Live site access requires a reviewed Confluence connection.

## Features

- Browse child pages, search by keyword or see recent changes. Each result shows its page ID. Open a page to read numbered paragraphs and check the source link. Compare a previous revision with the current page.
- Keep your own notes local, save a new child as a remote draft or publish an unchanged draft after a separate review. To extend a published page, append plain paragraphs. Changes never rename or delete pages.
- Add a read-only widget for recent changes under one root. It shows up to five accessible pages. Check the timestamp and status. Partial results can mean there are more pages or access has changed. Open the component to continue.

## Getting started

1. Enable Confluence in the intended Area. Connect your Confluence Cloud account through the workspace host. Select display access. Enable page, hierarchy, space and search access to browse. Jira sign-in is separate.
2. Add each allowed root on its own line as `confluence.CLOUD_UUID.SPACE_ID.ROOT_PAGE_ID`. Find the lowercase [cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/) at `/_edge/tenant_info` on your site. Get the numeric space ID from space settings or your administrator and the numeric page ID from the page URL. Example for space 22 and root 33 is `confluence.aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa.22.33`.
3. In **Confluence pages**, select your **Root reference**. Leave **Parent page ID** blank and choose **Browse child pages**. Enter a child ID to explore its children. Try **Search** with `review`. Search and recent changes cover the authorized tree. Use letters, numbers and spaces, up to 160 UTF-8 bytes. Start at page 1 when the parent or keywords change. Follow the next page number if present. Each page has up to ten items and you can request up to ten pages. Narrow the query for more precise results.
4. Enter the **Page ID** and select **Read page**. Leave **Version** blank to see the latest revision. Enter an older version to read it or choose **Compare with current**. Compare the site, space, title, revision and paragraph numbers before following a source link. Reopen a citation through a fresh read after reconnecting.
5. In **Edit widgets**, preview **Recent Confluence changes** in small, medium (default) or large. The preview uses fictional page titles, update times and revisions without contacting Confluence. Add the widget on the same connection and root. Expand a row for its ID and version. Open the heading, verify the root and enter the ID to read the page. If the heading is unavailable, enable a single Confluence view on that connection. Keep private titles out of the widget name.

## Examples

Ask “Find the last review decision, cite it and draft a retrospective.” The **Review decisions in Confluence** Skill can explain the workflow and provide a blank outline even when disconnected. Keep the search and source text in the native page, outside Chat. Search for `design review`, inspect the relevant version and note the exact paragraph, for example Design [TEST] · Review · v2 · ¶2, with the original link. Write only your own permitted text locally. Local text lasts for this page session. Preserve a separate copy of your own writing before switching accounts or closing the editor.

- **Save a draft.** Select the parent, enter your new title and plain text and choose **Review new draft**. Check the account, target, version and visibility. Choose **Save remote draft** and approve creation. Choose **Read remote draft** with the new ID. Check that the ID differs from its parent and that the result is `draft`. Collaborators may see a remote draft. Declining publication leaves it unpublished.
- **Publish.** Select your own never-published draft by its new ID and choose **Review publication**. Compare the parent, audience, title and exact text with your copy. Choose **Publish unchanged** and approve separately. The panel uses the exact reviewed title and body. Check for `current` on the same ID.
- **Append.** Enter only new paragraphs and choose **Review changes**. Check the existing text and additions, then choose **Append paragraphs**. The current title is preserved. Verify the new revision and compare it with the previous one. Publication or an append may notify watchers. A concurrent change is still possible after the last check.

Enable review and each intended action in the owning Area. The native panel carries the version, visibility and single-use review value automatically. A preview expires after ten minutes or a host restart. Each change still requires your approval. If a write is interrupted, check drafts, page IDs, versions and content in Confluence before considering another preview. Never resubmit an uncertain change automatically.

## Requirements

Use Aides 0.8.6 or later with presentation v4, the Confluence adapter and matching `service:1`, `ecosystemServices:2`, `serviceGroups:1` and `widgetPresentation:1` on the client and host. Upgrade incompatible devices first. Live access needs a network connection, an approved sign-in, an eligible Confluence Cloud site and permission to the selected pages. Your organization's plan and policies apply. This component makes no purchases. If sign-in is unavailable, ask the administrator to check registration. Never enter a token.

Titles are limited to 255 UTF-8 bytes and submissions to 8,192 UTF-8 bytes and 200 lines. The reader handles up to 512 blocks and 32,768 UTF-8 bytes of visible text. Unrecognized embeds and macros appear as […]. Comparisons cover visible text only. Use Confluence for formatted editing, uncertain permissions, unsupported hierarchies or competing drafts. If offline, reconnect before reading. If rate limited, wait for the indicated interval.

## Permissions

The host uses [delegated Confluence access](https://developer.atlassian.com/cloud/confluence/oauth-2-3lo-apps/) to check identity, site access, pages, ancestry and space. Search, browsing and recent activity require content search permission. Enable page writing only for the changes you need. Each write needs its own approval. The provider receives your queries, target IDs and approved changes. The host checks page restrictions and the current version again before writing.

Content and derived information are restricted to native display. The Skill has no data access. The component grants no model use, persistent content storage, indexing, embedding, background automation or forwarding. To narrow access, remove the broader root first. Disable actions or remove the binding in the Area, disconnect the account and verify revocation in Atlassian. Removing the component leaves remote changes intact. On reinstall or upgrade, check the account, selected roots and previously disabled actions.

## Development

Use Node.js 24.12 or later. This unreleased source requires matching CLI and SDK support for the `connectors/` directory and `widgetPresentation` v1. Until the pinned tools support both, use a compatible development checkout for local checks. Set AIDES_COMPONENT_CLI to the absolute path of cli/index.mts in that checkout. Keep release workflows on the [pinned tools checkout](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020). Use the CLI and SDK from that same revision. Before installation, check that `inspect` lists service v1, ecosystemServices v2, serviceGroups v1 and widgetPresentation v1 under hostRequirements.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect
node "$AIDES_COMPONENT_CLI" validate
node "$AIDES_COMPONENT_CLI" locales
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/confluence-1.0.0.zip dist/confluence-1.0.0.zip.sha256
~~~

With AIDES_DEBUG_SERVER set to the matching debug executable, run the isolated lifecycle test below. This test installs a local ZIP without connecting to Atlassian. Follow the [connection checklist](CONNECTION.md) before authorized sandbox validation.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect dist/confluence-1.0.0.zip
node test/isolated.mjs dist/confluence-1.0.0.zip
node "$(dirname "$AIDES_COMPONENT_CLI")/isolated.mts" dist/confluence-1.0.0.zip
~~~

## Contributing

Follow the [contribution guide](CONTRIBUTING.md). Use synthetic examples, test denied operations and update both languages and the [changelog](CHANGELOG.md) together.

## License

[MIT](LICENSE) covers this component. Confluence pages retain their own rights.
