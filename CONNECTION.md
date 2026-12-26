# Confluence Cloud connection checklist

Use the [English](README.md#getting-started) or [简体中文](README.zh-Hans.md#getting-started) instructions for setup. This local package contains no provider registration, credentials, live entitlement or release approval. A debug installation verifies package behavior only. Keep live access disabled until all required reviews and test permissions are documented.

## Registration and scope

1. The publisher needs a separate Confluence Cloud [OAuth 2.0 (3LO) application](https://developer.atlassian.com/cloud/confluence/oauth-2-3lo-apps/), distinct from Jira. Check testing and production separately. Confirm ownership, distribution, the organization's app access policy, relevant plan, fees and use of personal data. Record any consent warning and the administrator's decision. A developer test does not prove approval for sharing or listing.
2. Follow the Aides host's reviewed OAuth relay procedure. Register the trusted relay's exact HTTPS callback path `/oauth/v1/{environment}/confluence/{review}/callback` with Atlassian. Keep the upstream secret at the relay. The desktop has a distinct PKCE loopback redirect `http://127.0.0.1:{port}/oauth/confluence`. Verify the approved repository identity, client and relay revision, scope map and expiration on both ends. A missing or expired review must keep sign-in unavailable.
3. Test only with authorized synthetic sites and accounts. Check the account ID via the host, refresh the list of accessible sites and verify the selected site's granted product scopes. The host uses `https://api.atlassian.com`; links must resolve to the verified site's HTTPS atlassian.net origin. No manual token, arbitrary API URL or [MCP access](https://support.atlassian.com/security-and-access-policies/docs/understand-atlassian-mcp-server/) is requested. Organization restrictions still apply.

| Purpose | Required grants |
| --- | --- |
| Identity and refresh | `read:me`, `offline_access` |
| All ten operations | `read:page:confluence`, `read:content.metadata:confluence`, `read:space:confluence` |
| Additional access for tree, search and recent changes | `read:content-details:confluence` |
| Additional access for save, publish and append | `write:page:confluence` |

Use display only. The native view owns all ten operations. The widget may read recent changes only. Do not add model, storage, indexing, vector, automation, notification or cross-service grants. Treat summaries, diffs and citations as restricted data. Disable revoked references, clear transient results and preserve independent user writing. Check provider withdrawal separately from disabling an Area binding.

## Sandbox acceptance

- Bind two same-name spaces on different sites. Verify that an ID from the other root cannot return a title. Revoke Jira, search again, then revoke Confluence and try opening an old citation. Check stale replies on both clients. Reconnect with smaller access and verify all disabled operations stay disabled.
- Search across two pages. Check [ancestry](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-ancestors/), visible paragraphs and version links. Move a matching page outside the root or hide it while search results are stale. Its title must disappear. The adapter checks up to 24 ancestors and rejects unknown types. Inspect more complex trees on the original site.
- Compare a previous version with the current page. Confirm unknown macros remain placeholders, unsupported formatting blocks edits and a moved historical revision is refused. Verify a rate-limit delay, an empty search and offline recovery.
- Preview a parent. Verify [page restrictions and direct permissions](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-content-permissions/) for each ancestor and the target. More than 12 pages combined, an incomplete permission list or 250 or more direct entries on any page stop the change. The `restricted` label indicates page-level read restrictions. The `space` label still requires space access. Neither label enumerates all readers.
- Submit a child using [the page API](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/) with explicit `status=draft`. Verify an unpublished, readable child with a distinct ID and no current page at that ID. Decline publication and verify the parent is unchanged. Separately confirm first publication at version 1 of a new user-owned draft with the identical reviewed text. Confirm the test site supports ancestor and restriction checks on drafts.
- Append a paragraph and verify exactly one revision increment. Race another editor, alter restrictions, introduce a conflicting draft, expire the review, restart the host and interrupt delivery after submission. A preflight cannot eliminate races across provider operations. Check the remote result before any new approval, preserve local writing and never auto-retry. If the site cannot prove a safe change, use the original site.
- Verify local disconnect and upstream withdrawal, then uninstall. No real user content, API responses, access codes or tokens belong in fixtures or logs.

## 中文核验要点

使用独立于 Jira 的 Confluence Cloud 应用，按环境分别核实发行方、受审中继、回调、授权映射、组织策略、费用及准入。仅在获准的合成测试站点按上表申请权限。未完成审核时保持登录关闭，不得改用个人令牌或 MCP。仅允许原生展示，禁止模型、持久化、索引、向量、自动化、外发通知与跨服务传输。

验证同名空间、跨页检索、引用、页面移出根、权限变化及撤权后的旧引用。读取最多核实 24 级纯页面祖先。写入时目标及祖先合计最多 12 页，任何一级权限列表不全或达到 250 项即停止。`restricted` 表示存在页面阅读限制，`space` 仍受空间授权约束，两者都不是完整的读者清单。

核实新建草稿明确使用 `status=draft`，拒绝发布不会改变父页。首次发布只受理本人创建的未发布草稿，核对版本 1 及原文。追加只增加一个版本。模拟并发草稿、复核超时、重启和已写入但回执丢失。保留个人文稿，先在原站对账，再决定是否重新预览。核实两端清退、本地解绑和服务商撤权。不得将真实资料、授权码或令牌写入测试与日志。
