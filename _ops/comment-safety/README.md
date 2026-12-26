# Release 57 comment database handoff

The sole operator SQL is [57-preserve-deleted-parent.sql](57-preserve-deleted-parent.sql). GitHub Pages does not run it. The shared database operator applies the reviewed file separately in the coordinator's release order. Run with stop-on-error and capture the file SHA-256, target project and phase before execution. Candidate tests and synthetic SQL live under _tests and are never operator inputs.

## Before application

The operator must confirm the catalog against the file before it is run.

- Only the Kpopface table and its existing two public RPCs use this contract. Confirm table ownership, the session role's matching ownership, the RPC owners, bigint or integer row IDs, named parameters, boolean results and SECURITY DEFINER. Confirm that the existing RPC implementations compare each row's stored password directly and affect only the target Kpopface row. A differently named function, overload, shared caller, transformed password comparison or different ownership is a stop condition for this file.
- Confirm both API roles can read the six client fields plus updated_at and cannot read password. Verify updated_at is timestamptz NOT NULL with a default and that the edit RPC advances it. Clients continue to select six fields and supply five fields on direct INSERT. Review the table INSERT grant and its validation policies.
- Verify RLS is enabled, the owner can run the RPCs and neither API role bypasses RLS. UPDATE and DELETE grants can coexist with RLS default denial. For each granted operation the precheck stops on any applicable permissive policy, including ALL, PUBLIC and inherited roles, regardless of its expression. The migration keeps existing table grants, RLS and policies intact. Review TRUNCATE separately without exercising it.
- Confirm there is no existing deleted_at column and that empty nickname and content plus face_type unknown are valid placeholder values. Confirm the reply foreign key and existing INSERT/DELETE triggers are compatible with locking the live root when inserting an actual reply. Confirm no hidden consumer relies on physically deleting a parent with replies. Do not remove or replace a live constraint to force application.
- Have the database operator confirm recovery readiness and a short maintenance window for the transaction lock. The five-second lock timeout bounds lock acquisition. A failed precheck or SQL statement must abort the whole transaction before any further release step.

## Behavior and sequence

1. Prepare and review both GitHub branches. Keep both the cached client and the new client compatible with the existing six-column read, direct minimal-response INSERT and the same two management RPCs.
2. After coordinator approval, apply only the reviewed operator file and allow PostgREST to reload its schema cache. The SQL replaces the bodies of the existing RPCs while retaining their names, OIDs, owners and ACLs. The deleted parent keeps its ID, creation time and private credential. It has blank public name and content while children keep their parent IDs and credentials. Further edits/deletes with the old valid password and new replies to that placeholder are rejected. A leaf can still be deleted normally.
3. After the database gate, coordinate the source and Pages PR merges. Pages builds from gh-pages. Confirm the Pages deployment SHA and that a refreshed document advertises the new timestamped comment.js URL. In the older cache, a placeholder can still show buttons. The server rejects its modification, and replies remain readable. A fresh versioned asset fixes the presentation when the client reconnects and refreshes.
4. The database operator checks permissions and schema state without exposing credentials. The release owner checks only authorized public static responses. Use the isolated synthetic runner for comment CRUD and independent read-only QA. The production catalog and application remain separately gated.

If the SQL aborts, keep the current database and stop the rollout. If the deployed frontend needs recovery after a successful database change, restore the preceding frontend through an approved new Pages change. Keep the server protections and existing placeholders in place. If parent preservation cannot be verified, the database owner can pause the affected delete RPC pending a forward fix. Restoring unprotected parent deletes or replaying stored passwords can lose data.

## Reproduction

Run `node --test _tests/comment-safety/release.test.mjs` with local Docker images and the SRI-pinned SDK as documented in [_tests/comment-safety](../../_tests/comment-safety/README.md). The isolated suite applies this exact migration. It checks both clients, direct writes under RLS, ACL preservation, edit timestamps, nested reply rejection, parent and reply management, rollback and retry. It does not execute the historical emergency migration.
