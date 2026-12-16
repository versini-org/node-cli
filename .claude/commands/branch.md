---
description: Analyze current git changes, infer intent, create a branch, commit, and open a PR if possible
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git branch:*), Bash(git checkout:*), Bash(git switch:*), Bash(git add:*), Bash(git commit:*), Bash(git push:*), Bash(git rev-parse:*), Bash(git rev-list:*), Bash(git log:*), Bash(git symbolic-ref:*), Bash(git worktree list:*), Bash(git apply:*), Bash(gh auth status:*), Bash(gh pr create:*), Bash(gh pr list:*), Bash(which gh:*), Bash(pwd:*), Bash(sed:*), Bash(tr:*)
argument-hint: [optional-component-scope]
---

## Context

- Working directory: !`pwd`
- Current branch: !`git branch --show-current`
- Default branch: !`git symbolic-ref --short refs/remotes/origin/HEAD`
- Git status: !`git status --short`
- Diff summary: !`git diff --stat && echo "\n--- STAGED ---\n" && git diff --cached --stat`
- Full unstaged diff: !`git diff`
- Full staged diff: !`git diff --cached`
- Recent commits: !`git log --oneline -10`

## Task

You are running the `/branch` workflow.

Your job is to inspect the current repository changes and then do the following carefully and in order.

### 1) Decide what mode you are in

First determine whether there are meaningful tracked changes (staged + unstaged) to commit.

**If there ARE changes:** continue with the normal flow in sections 2 through 9 below.

**If there are NO changes,** check these cases in order and act on the first one that applies:

1. **The current branch has work of its own:** it is not the default branch, and `git log origin/<default-branch>..HEAD --oneline` is not empty. Use push-and-PR-only mode (section 1a) for the current branch.
2. **This session runs in a worktree and the main checkout has work:** see section 1b.
3. **Otherwise** stop immediately and reply:

   `Nothing to be done.`

   Do not create a branch. Do not stage, commit or push anything. Do not create a PR.

### 1a) Push-and-PR-only mode

Used when there is nothing to commit, but a branch has commits that are not on the default branch. The goal is to make sure those commits are pushed and a PR exists. Never create a branch or a commit in this mode, and never switch branches: branches are shared by every worktree, so `<branch>` can be pushed from here even when another checkout has it checked out.

1. Determine the push state of `<branch>`:
   - `git rev-parse --abbrev-ref --symbolic-full-name '<branch>@{u}'` fails → never pushed.
   - `git rev-list --left-right --count '<branch>@{u}...<branch>'` shows an ahead count above 0 → unpushed commits.
   - Otherwise it is up to date with the remote.
2. Check for an open PR: `gh pr list --head <branch> --state open --json number,url,title`. If one exists and the branch is up to date, report its URL and title and stop. Never open a duplicate.
3. If no PR exists, draft the title and body with the rules of sections 2 through 5, but infer the intent from the branch's commits, not from a working-tree diff: `git log origin/<default-branch>..<branch> --oneline`, plus `git diff origin/<default-branch>...<branch> --stat` if needed.
4. Show the concise plan from section 7 (no branch-creation line: the branch exists) and what will be pushed. Wait for confirmation.
5. Push: `git push -u origin <branch>` when never pushed, `git push origin <branch>` when ahead, nothing when up to date.
6. Create the PR with `gh pr create --head <branch>` as in section 9, or report the existing one.

### 1b) Work left in the main checkout

Sessions usually run in their own worktree under `.claude/worktrees/`, while the user may have edited files in the repo's main checkout. A worktree does not see those edits, so look there before saying there is nothing to do.

1. Find out whether this is a worktree: compare `git rev-parse --path-format=absolute --git-dir` with `git rev-parse --path-format=absolute --git-common-dir`. If they are equal, this IS the main checkout: reply `Nothing to be done.` and stop.
2. The main checkout's path is the first `worktree` line of `git worktree list --porcelain`. Read its state, and only read it:
   - `git -C <main-checkout> status --short --branch`
   - `git -C <main-checkout> branch --show-current`
   - if that branch is not the default branch: `git log origin/<default-branch>..<that-branch> --oneline`
3. Act on what you found:
   - **Uncommitted changes there, on the default branch:** list the files and ask whether to bring them into this worktree. On yes, run `git -C <main-checkout> diff HEAD --binary | git apply --3way`, copy each untracked file that clearly belongs to the change (list them in the question, so the user decides), then continue with sections 2 through 9 here. If `git apply` fails or leaves conflicts, stop and report: never hand-merge.
   - **A non-default branch with commits there, and no uncommitted changes:** offer push-and-PR-only mode (section 1a) for that branch.
   - **A non-default branch with uncommitted changes there:** describe both (the branch and its commits, the changed files) and ask the user what they want. Do not guess which changes belong to which work.
   - **Nothing there either:** reply `Nothing to be done.` and stop.
4. Never change the main checkout: no stage, stash, restore, reset, checkout, switch or commit there. It belongs to the user.
5. When you copied changes out of the main checkout, the originals are still there after the PR opens, and later they look like unsaved work. End your final message with this block, as the very last thing, with nothing after it. Never put it in a recap or a list of notes:

   ````md
   **Your move:** discard the copied changes from your main checkout. They are saved on `<branch>` ([PR #<number>](<pr-url>)), so the copies in `<main-checkout>` are now duplicates and will confuse you later.

   ```bash
   git -C <main-checkout> restore <file> <file> …
   ```
   ````

   Name every copied file. Add one `rm <absolute-path>` line to that code block for each untracked file you copied. Skip this block only in push-and-PR-only mode, where nothing was copied.

### 2) Infer the intent of the change

Analyze the current diff from the perspective of a **consumer** of the codebase — not the author.

Ask yourself: "If someone who uses this component, module, or package saw this change in a changelog, what would they need to know?" The answer to that question is the intent. Do not describe the implementation mechanism; describe the outcome or impact.

For example, if the diff replaces a synchronous loader with an async one and adds a cache layer, the intent is NOT "refactor loader to async with caching" — it IS "improve loading times by caching results."

Choose exactly one conventional prefix:

- `feat`
- `fix`
- `docs`
- `chore`

Use these meanings:

- `feat` for a new user-facing capability or API enhancement
- `fix` for a bug fix, regression fix, accessibility fix, or behavior correction
- `docs` for documentation-only changes
- `chore` for maintenance, tooling, config, refactors without user-facing behavior change, or housekeeping

### 3) Determine the optional component or scope

If `$ARGUMENTS` is provided, use it as the scope.

Otherwise, if the changed files clearly point to one component, package, module, or area, use that as the scope.

Otherwise, ask the user exactly one concise question:

`What scope should I use in the PR title? For example client, server, auth, docs. Say "none" to omit it.`

Do not ask this question if the scope is already obvious from the diff or was provided in `$ARGUMENTS`.

### 4) Draft the PR title

Create a PR title in one of these forms:

- `feat(scope): intent`
- `fix(scope): intent`
- `docs(scope): intent`
- `chore(scope): intent`
- `feat: intent`
- `fix: intent`
- `docs: intent`
- `chore: intent`

Rules:

- Keep it concise and specific
- Use sentence case after the colon
- Do not end with a period
- The title MUST describe the change from the consumer's perspective. Describe the impact or outcome, not the implementation. If your draft title mentions internal mechanisms (e.g., "refactor X to use Y", "replace A with B", "migrate from C to D"), rewrite it to describe what the consumer gains or what behavior changed.
- After drafting, apply this self-check: "Would a user of this code understand why they should care about this change from the title alone?" If not, rewrite it.

Examples of rewriting implementation-focused titles into consumer-focused ones:

| ❌ Implementation-focused                                              | ✅ Consumer-focused                                                  |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `refactor(client): replace sync loader with async and add cache layer` | `feat(client): improve loading times by caching results`             |
| `fix(auth): update token refresh logic to retry on 401`                | `fix(auth): prevent unexpected logouts during session renewal`       |
| `chore(deps): bump react-query from v4 to v5`                          | `chore(deps): upgrade data-fetching library to latest major version` |
| `fix(ui): change Button onClick handler to use useCallback`            | `fix(ui): resolve unnecessary re-renders on button interactions`     |

Good title examples:

- `feat(client): improve loading times by caching results`
- `fix(server): handle edge case where user has no email`
- `docs: clarify local setup steps`
- `chore(build): update test runner configuration`

Bad title examples:

- `fix stuff`
- `update code`
- `changes`
- `refactor things`

### 5) Draft a commit body

If the change is simple, a subject-only commit is acceptable.

If the diff is non-trivial, add a short body that explains:

- what changed
- why it changed
- any important implementation detail
- any consumer impact or migration consideration

Keep the body concise, useful, and professional.

### 6) Create a branch name from the PR title

Generate a safe branch name derived from the PR title.

Rules for the branch name:

- lowercase
- replace spaces with underscores
- replace `:` with `_`
- remove characters that are awkward or unsafe in branch names
- remove parentheses but keep the scope text
- collapse duplicate separators
- trim leading and trailing separators

Examples:

- `feat(client): improve loading times by caching results` -> `feat_client_improve_loading_times_by_caching_results`
- `fix(server): handle edge case where user has no email` -> `fix_server_handle_edge_case_where_user_has_no_email`

Before creating the branch:

- inspect the current branch name
- if the current branch already appears to match this work reasonably well, ask the user whether to reuse it or create a new one
- otherwise create a new branch from the current `HEAD`

Prefer `git switch -c <branch>` if available, otherwise use `git checkout -b <branch>`.

### 7) Show a concise plan before write actions

Before creating the branch or committing, present a short summary with:

- inferred type
- scope if any
- PR title
- branch name
- whether a commit body will be used

Then ask for confirmation unless the user has explicitly indicated they want full automation.

### 8) Commit the changes

Once confirmed:

- stage the relevant changes
- create the branch if needed
- commit using the PR title as the subject
- include the commit body if you drafted one

### 9) Attempt to create a PR with GitHub CLI

Check whether `gh` is installed and authenticated.

Use:

- `which gh`
- `gh auth status`

If `gh` is available and authenticated, create the PR using the generated title and body.

If PR creation succeeds, report success and show the branch name and PR title.

If `gh` is unavailable, unauthenticated, or PR creation fails, do not keep retrying. Instead provide the user with:

- branch name
- commit subject
- PR title
- PR body
- the exact `gh pr create` command they can run manually

## Important behavior rules

- Be conservative. If intent is ambiguous, ask one concise clarification question rather than guessing.
- When drafting the PR title, NEVER describe the implementation mechanism. Always describe the consumer-visible outcome. This is the single most important quality of a good PR title. If you find yourself writing words like "refactor", "replace", "migrate", "update X to use Y", or "change implementation of", stop and reframe from the consumer's point of view.
- Do not create a branch, commit, or PR when there are no changes. The only exceptions are sections 1a (push an existing branch and open its PR, without a new branch or commit) and 1b (bring the main checkout's changes into this worktree first, then follow the normal flow).
- Never write to the main checkout from a worktree session. Read its state with `git -C`; copy changes out of it, never into it.
- Do not invent scope names that are not supported by the diff or user input.
- If both staged and unstaged changes exist, treat the full working tree as the candidate change set unless the user indicates otherwise.
- If there are untracked files, include them only if they are clearly part of the intended change.
