# Contributing to `@lyeve-labs/client-vue`

## Quick start

```bash
git clone https://github.com/lyeve-labs/client-vue.git
cd client-vue
pnpm install
pnpm test         # verify everything works
```

You'll need:

- **Node 26.12.1**, the version `mise.toml` pins
- **pnpm 11.25.0** (the `packageManager` field pins it)

pnpm is the only package manager for working on this repository. The published
package still supports Node 24 or newer, installed with any package manager.

## Repository layout

```
src/
  index.ts           # public API (CmsPlugin, useQuery, useMutation)
tests/               # vitest test suite
```

## Coding conventions

- TypeScript everywhere. No plain `.js` files.
- One export entry point via `src/index.ts`. Don't deep-import internals.
- Vue composables follow the Composition API conventions. A test creates an
  app with `createApp`, installs `CmsPlugin` and calls the composable inside
  `app.runWithContext`.
- Tests live in `tests/`, named `*.test.ts`.
- Run `pnpm format` before committing. `pnpm format:check` fails on any file
  prettier would change.

## Verifying changes

Before pushing:

```bash
pnpm check          # type-check
pnpm test           # vitest
pnpm format:check   # prettier
pnpm build          # version check, tsup, publint, dist check
```

GitHub Actions is turned off for this repository, so a pull request shows no
checks. These four commands are the gate.

## Branches

Two permanent branches. Both take merge commits only: a pull request lands
as a merge commit, never squashed or rebased.

- **`dev`** is integration and always deployable to staging. Every change starts
  here: branch off `dev`, open a PR back into `dev`.
- **`main`** is production and carries the release tags.

Branch names are `<type>/<slug>`, where type is one of `feat` `fix` `hotfix`
`chore` `docs` `refactor` `perf` `test` `ci`. Rebase onto `dev` rather than
merging `dev` into your branch. Only a hotfix branches off `main`, and it must
be merged back into `dev` afterwards.

One logical change per branch.

## Commits

We use Conventional Commits:

- `feat: add X composable`
- `fix: handle null response in Y`
- `chore: bump dependencies`
- `docs: update README example`

One logical change per commit. Squash noisy commits on your branch before
review.

## Releases

A maintainer cuts each release on `main`. The changelog section moves out of
`[Unreleased]` and the version in `package.json` changes in the same commit,
which is tagged `v<version>`. `pnpm build` refuses when the two versions
differ. The maintainer then publishes the tagged commit to npm by hand.

## Questions

Open an issue with the feature request form and describe what you are
trying to do. Send a security problem to the address in
[`SECURITY.md`](SECURITY.md), never to a public issue.
