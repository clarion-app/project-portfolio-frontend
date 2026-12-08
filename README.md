# @clarion-app/project-portfolio-frontend

The screens for `@clarion-app/project-portfolio`. The checking and storage happen in `project-portfolio-backend`.

## Screens

The screens are declared in `package.json` under `customFields.clarion`, with one menu entry, **Project Portfolio → Portfolio**.

### Portfolio: `/clarion-app/project-portfolio`

Your projects on every node, grouped into **Active**, **Quiet**, **Dormant** and **Not checked yet**. Each row shows:

- the project's name and kind;
- its branch, last change and languages;
- badges: Paused, Missing, Check failed, At risk, and "On node …" when another node holds it.

You can search, filter by language, and add a project by typing its full path on this node. When the node cannot hold projects yet, the server's sentence says why, for example that it has no node id or no allowed locations. The list is fetched again every 30 seconds.

### Project: `/clarion-app/project-portfolio/projects/:id`

One project's facts:

- its kind, branch, last commit, and commits in the last 7 and 30 days;
- uncommitted changes, languages and manifests;
- when it was last checked, the next check and the error sentence.

You can rename it. The actions are **Check now**, **Pause**/**Resume** and **Remove** (with a confirmation). While a check is pending, the screen refreshes every 5 seconds, otherwise every 30 seconds.

A project held by another node shows which node holds it and offers **Move here**. Type the directory's path on this node and this node takes the project over. On the holding node the same field reads **Change directory**: use it to point the project at a renamed folder.

## How it works

- **API.** The RTK Query slice `projectPortfolioApi` has `reducerPath: 'clarion-app-project-portfolio-api'`. It uses `createBaseQuery` from `@clarion-app/frontend-base` with the prefix `/api/clarion-app/project-portfolio`. It is listed in `customFields.clarion.api`, so the host store mounts it.
- **Plain text.** Every value from the server is rendered as plain text: names, branches, commit subjects, paths, sentences. Refusals show the server's `message` as it is; the screens never build the text of a refusal themselves.

## Development

`@clarion-app/frontend-base` is not on the npm registry, so plain `npm install` fails. Link it from the monorepo checkout:

```sh
npm install --no-save --legacy-peer-deps ../../frontend-base
npm run build   # tsc → dist/
npm test        # vitest (jsdom)
```

The tests include `manifest.test.ts` and the two `*.route.test.tsx` files. They render the routes the manifest declares, with no props, the way the host renders them.
