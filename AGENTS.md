# Project workflow

## Phase completion and GitHub sync

The user authorized committing and syncing completed phases to the existing `origin` repository, `https://github.com/cho-ye-eun/my-app.git`.

After completing an authorized phase:

1. Update its development/validation records. Review the diff and identify only files belonging to that task, including both paths of intentional renames.
2. Run `npm.cmd run phase:complete -- --phase N --message "Description" --paths file1 file2 ...` on Windows (`npm run` elsewhere). The script validates tests, types and build before staging, committing and pushing.
3. Do not pass `.` or automatically include unrelated user changes. If the index already contains staged changes, stop and report them rather than unstaging or mixing them into this commit.
4. If the script created a commit but push failed, resolve the approved access/authentication issue and retry with `--phase N --push-only`. Only matching phase commits can be resumed this way.
5. Report the commit hash and verified remote result. Do not claim sync on a dry run, failed push, or stale remote-tracking ref.

Keep sandbox permissions, Windows ACLs, credential storage, TLS checks and Git hooks intact. Never enable full-access mode, remove deny ACLs, disable security controls, switch to plaintext credentials, force-push, reset user changes, or run commands through another process to bypass sandbox restrictions. If execution permissions are blocked, request the narrowest supported approval; if the host rejects approval, stop Git mutations and explain the required permissions. Continue only independent authorized local work.

This workflow runs when an agent completes a phase; it is not a background file watcher. Do not commit incomplete work just because a file changed. The authorization does not extend to unrelated repositories, merges, deployments or changing security settings.
