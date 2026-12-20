# Private imports and AI exclusion

Private imports start with AI features blocked. You can change this later for a specific folder in the desktop app. Installing an update never changes your choices.

## Study companion and derived material

Noted records source IDs for study notes and linked tests in `study/sources.json`. It checks the complete source chain. Making an ancestor private blocks agent access to the derived content. Removing a folder grant also blocks use through the agent. If a required source or its privacy record cannot be verified, access fails closed. These checks cover both desktop and headless saves. A backup includes the source register and the marker indicating that it is required. It omits agent grants and the local desktop connection details.

You can still read your existing work. Private content stays available to the human desktop reader and in already saved local web history. New AI requests, hints, recall and automated suggestions must pass fresh access checks. A permission change cannot undo a completed transmission. Keep both the desktop and its companion up to date and restart older local sessions after upgrading.

## Change folder privacy

1. Open **Manage folders**, select the folder and click **Privacy**. You can also click **Privacy** beside a private folder in **Agent access**. If a parent folder is private, review that parent first.
2. Choose **Allow AI features**. By default this changes the folder for future notes. Existing private notes and subfolders stay protected. Select **Include subfolders** to extend the change to descendants and **Include existing private notes** to release the existing notes in the selected scope. You can return later to include notes you left private.
3. Choose **Review change**, check the folder path and counts, then **Confirm change**. The app rechecks the saved notes, folder tree, privacy policy and grants. Reopen Privacy if anything changed. Notes in Trash and notes moved elsewhere are outside the release.
4. In **Agent access**, select each folder the agent may read and save your choices. Allowing AI features alone grants no agent access. Local semantic indexing can resume if already enabled. Explicit AI formatting requests remain separate.

To block AI again, choose **Private**, review the scope and select **Make private**. This covers the entire tree and all its saved notes. Affected folder grants are cleared and related formatting requests expire. Previously transmitted text cannot be recalled. If a save is interrupted, permissions may already have been revoked before the new policy takes effect. Reopen both panels to check.

## What is excluded

`ai-private.json` records canonical note and folder UUIDs, with an `ai-private.required` sentinel so a missing or malformed policy fails closed. IDs are denied before any imported canonical note is written. The protected folder and descendants are unavailable to both local and hosted MCP search/read/list/request/proposal routes, explicit one-note subscription formatting, component generation and local semantic embeddings. Optional folder grants cannot override it. Formatting history may still be inspected locally by the human user; it grants no model access.

Note denial survives moving out of the private folder, Trash/Restore, recovery into a new note ID and copying an asset into another note. New notes in protected folders are stamped before saving. Moving a folder into a protected tree stamps its existing descendants and notes. The policy travels in backups and restored copies. Agent sharing and execution approvals remain separate.

Captured document schemas record `sourceNoteId`, including after guide content is stripped for rules-only use. Private sources cannot be used as AI guidance. In a workspace containing private data, legacy full guides without source provenance must be recaptured from an eligible note before use. Request creation, pending-request retrieval and the actual subscription launch recheck the policy; a stale request does not confer access.

The semantic service checks private source IDs before reading text, queueing typed queries or embedding. It filters cached results and prunes newly denied bindings before query work. The active private note never becomes an embedding source. Pure local lexical search, editing, backup and original-file recovery are ordinary app functions, not model inference.

## Older builds and interruption

Matching app/agent protocol is now 5 with `privateNoteExclusion: true`. Private workspaces also carry an exact private-policy compatibility fence in the existing `.noted-restore-incomplete` guard filename: installed older apps and MCP companions already refuse that filename. Updated builds recognize this particular marker only with a valid private policy. It is not an unfinished restore. Do not delete it or open a private workspace in an older build. Restore replaces its temporary recovery guard atomically with the compatibility fence when private data is present.

Private publication owns the Store writer lock or the desktop's existing writer mutex. It validates a staged graph, images, original archives, source hashes and native notes before publication; appends denial first; then guards multi-file publication with `.noted-private-import-incomplete`. Partial publication refuses normal app opening and all AI calls. `noted-private-import --workspace ABSOLUTE_WORKSPACE --resume` verifies the stored manifest and identical files before continuing; it never overwrites a different file. A changed source/stage blocks recovery. Successful publication verifies all copied bytes and the deny set before removing the guard. Only its fresh UUID staging directory is eligible for cleanup.

## Current limitations

The experimental SQLite adapter is a local developer workflow, separate from the delivered file-graph import screen. Unsupported source constructs and missing assets block it. A complete export is not permission to fetch external assets, enable AI sharing, remove privacy or silently downgrade dynamic source behavior. See [SQLite conversion and gates](logseq-sqlite.md). No credentials, persistent hosted connection or personal-note transmission were created by this work.
