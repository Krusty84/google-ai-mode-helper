# ADR-0006: Use the manifest version for GitHub releases

**Status:** Accepted
**Date:** 2026-12-29
**Record Type:** Retrospective
**Evidence:** Git History

## Context

The release workflow handles three browser packages with one extension version.

## Decision

Create a release on `main` when the common manifest version changes. Use a manual run to replace assets on an existing release.

## Rationale

The version check prevents a second release for the same version.

## Alternatives

Not recorded.

## Consequences

A push with the same version does not publish new packages. A manual run requires the release to exist.

## Implementation

`.github/workflows/release.yml` reads `extension/manifest.json`. The workflow builds, checks and tests the packages. It publishes the Firefox, Chrome and Safari ZIP files under the same tag.

## Implementation Commit

- https://github.com/Krusty84/google-ai-mode-helper/commit/ab505b05e4f3cce04f38c15752a55458186293b3
- https://github.com/Krusty84/google-ai-mode-helper/commit/526d2dd4b6afebdb21e2a956bb332cc10faaf576
- https://github.com/Krusty84/google-ai-mode-helper/commit/101f1e2361eb9aa8b8308ba38509ffec75429f50
- https://github.com/Krusty84/google-ai-mode-helper/commit/abd9e81b99582ccdad7ab7cef74bc5cc5f84980a
