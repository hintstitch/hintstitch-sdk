# Contributing

Start with the package README for the affected integration. Put reusable behavior in the browser package. Document framework-specific lifecycle requirements in the adapter.

For protocol changes, propose the change in the server contract first. Explain how the new SDK behaves against existing supported server versions. For UI changes, include the relevant capture or review state and describe keyboard interaction. Contributions are distributed under the [project license](LICENSE).

## Commit messages

Use Conventional Commits for every new PR commit. For local checks, install Node.js 24 and run these commands from the repository root:

```sh
npm ci --prefix .github/commitlint --ignore-scripts
git config --local core.hooksPath .githooks
```

Commitlint also checks every commit that the pull request introduces to `main`. Use a Conventional Commit message for merges into a feature branch, or squash fixup commits before pushing.

## Releases

Release Please prepares one version and changelog for both SDK packages from Conventional Commits on `main`. The same release pull request updates the internal dependency, board example, and lockfile. Approve the workflow runs on the bot's pull request so the required checks can run. Merging the release pull request creates the GitHub release. Publishing to npm is a separate step.
