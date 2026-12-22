# @clarion-app/project-portfolio-frontend

The screens for `@clarion-app/project-portfolio`. The checking, the descriptions, the change notes, the pulling and the storage happen in `project-portfolio-backend`; its README explains how descriptions and change notes are written, what is sent and the limits, and how pulling works and what a node needs set up for it.

## Screens

The three screens are declared in `package.json` under `customFields.clarion`, with one menu entry, **Project Portfolio → Portfolio**. The Settings screen is reached from a **Settings** link beside the Portfolio heading.

### Portfolio: `/clarion-app/project-portfolio`

Your projects on every node, grouped into **Active**, **Quiet**, **Dormant** and **Not checked yet**. Each row shows:

- the project's name and kind;
- its branch, last change and languages;
- badges: Paused, Missing, Check failed, At risk, **Diverged: needs you**, Summary pending, and "On node …" when another node holds it;
- the project's description, under the name, cut to three lines;
- its latest change note, under the description: "Latest change {time ago}: {note}", cut to two lines. Hovering it shows the date and time in full. Projects without a note show no line.

**Diverged: needs you** (also on the Project screen) appears on every node when the project's branch and its upstream both have commits the other lacks, so Clarion cannot fast-forward it. Hovering it shows "Behind {n} and ahead {m} of its upstream; Clarion only fast-forwards." On the node that holds the project, the counts are those of its last pull when known, and the badge also appears as soon as that pull found the branch diverged (the shared counts can lag up to an hour); other nodes use the shared counts.

**Summary pending** also appears while a change note is owed for a project this node holds. Notes are not searched. You can search, filter by language, and add a project by typing its full path on this node. When the node cannot hold projects yet, the server's sentence says why, for example that it has no node id or no allowed locations. The list is fetched again every 30 seconds.

A banner above **Add project** says when this node cannot write descriptions:

- no analysis model is chosen: "No analysis model is chosen on this node, so project descriptions are pending. Choose one in Settings.", with a link to Settings;
- the chosen server was removed from the assistant: "The chosen model server no longer exists on this node. Choose another in Settings.";
- the assistant is not installed on the node: "The assistant is not installed on this node, so no analysis model can be chosen here."

There is no banner when a model is chosen.

### Project: `/clarion-app/project-portfolio/projects/:id`

One project's facts:

- its kind, branch, last commit, and commits in the last 7 and 30 days;
- uncommitted changes, languages and manifests;
- when it was last checked, the next check and the error sentence.

Below the name, the **Description** section shows the description as plain text with its line breaks kept, and "Written by {model}, {time}". Without one it reads "No description yet." When a new description is needed it shows **Summary pending** with the server's reason sentence. A project that may be described again only after an hour also shows "Due after {date and time}.", and the reasons "no model" and "server gone" link to Settings. On a node that does not hold the project, Summary pending has no reason. Summary pending now also covers an owed change note, so the reason can be a note's sentence (for example "A change note is being written now."), shown as the server sends it.

Below the Description, the **Change notes** section lists the project's notes, newest first, 20 at a time. Each shows its text (plain, line breaks kept), "Written {time ago} by {model} · covers {start} – {end}" and a kind label: Commits, Branch switched, History rewritten, Uncommitted files or Files changed. **Show older notes** fetches the next 20 and adds them below; it disappears on the last page. Without notes it reads "No change notes yet."; while loading, "Loading change notes…"; on an error, "Change notes could not be loaded." (when an older page fails, the notes already shown stay and the button stays). When the project's polled latest note is newer than the newest shown, the first page is fetched again and the notes already shown stay below it. Notes are shown on every node of the owner, whichever node wrote them.

On the node that holds a git repository, the **Updates from its upstream** section, below the facts, shows:

- **Pull updates automatically**, the project's pull switch on this node (on by default);
- the last result's sentence and time, as the server sends it, prefixed "Setup needed on this node: " when a person must fix something on the node (credentials, host keys, write access, ownership, a missing program). An interrupted pull is shown in red, a diverged branch or a setup reason in amber. While the switch is off, the project is paused or missing, or a pull is queued, running or has not happened yet, the state's sentence is shown instead (for example "A pull is waiting to start.");
- "Last fetched: {time}, ahead {m}, behind {n}" after a fetch;
- "Next attempt: {time}" while failures are backing off;
- "Pulls at most once every {n} minutes.";
- **Pull now**, when the server offers it (not while switched off, paused, missing, queued or pulling). A refused switch or Pull now shows the server's sentence;
- a setup note: pulling uses the git credentials of the account Clarion's background work runs as (its ssh keys and agent, and its own git credential helper; helpers that need a desktop keyring do not work there), Clarion keeps none of its own, and that account needs write access to the directory, owns the files a pull creates, and git refuses a repository owned by another account.

When pulling is turned off for the whole node by its configuration, the section shows only that sentence. The section is not shown for plain directories or on nodes that do not hold the project.

You can rename it. The actions are **Check now**, **Pause**/**Resume** and **Remove** (with a confirmation). While a check is pending, a description or change note is being written, or a pull is queued or running, the screen refreshes every 5 seconds, otherwise every 30 seconds.

A project held by another node shows which node holds it and offers **Move here**. Type the directory's path on this node and this node takes the project over. On the holding node the same field reads **Change directory**: use it to point the project at a renamed folder.

### Settings: `/clarion-app/project-portfolio/settings`

The analysis model of **this node**, shared by every user of the node:

- the current choice, "Analysis model: {server} · {model}, changed {time}", or "No analysis model is chosen on this node."; a warning when the chosen server no longer exists or the model is no longer listed on it;
- **Model server** and **Model** selects, filled from the servers registered in the assistant and their refreshed model lists, with a help line that says which material is sent (README, manifests, top-level names, commit subjects, diff statistics and changed file names) and that a server's redirect may be followed, so choose a server you trust;
- **Save** (only for a complete choice that differs from the current one), **Clear** and **Test**;
- your latest Test: "Last test: {server} · {model}" and its result. While it runs, the button reads "Testing…" and the result is fetched every 2 seconds until it finishes;
- the limits, read-only: "At most {n} model requests per minute's run and {m} per day on this node, for descriptions and change notes together. The node owner can change these in the node's configuration."

When no model server is registered, the assistant is not installed, or the node has no node id, the screen shows the server's setup sentence instead of the controls. Registering a server and refreshing its model list happen in the assistant's own model server settings. A refused Save or Test shows the server's sentence as it is.

## How it works

- **API.** The RTK Query slice `projectPortfolioApi` (which also holds the change-notes listing, `listChangeNotes`, and the two pull mutations, `setPulling` for `PUT projects/{id}/pulling` and `pullNow` for `POST projects/{id}/pull`) has `reducerPath: 'clarion-app-project-portfolio-api'`. It uses `createBaseQuery` from `@clarion-app/frontend-base` with the prefix `/api/clarion-app/project-portfolio`. It is listed in `customFields.clarion.api`, so the host store mounts it.
- **Plain text.** Every value from the server is rendered as plain text: names, branches, commit subjects, paths, descriptions, change notes, model and server names, sentences, pull results and the git text inside them. Nothing is rendered as HTML or markdown, and no link is built from server text. Refusals show the server's `message` as it is; the screens never build the text of a refusal themselves.

## Development

`@clarion-app/frontend-base` is not on the npm registry, so plain `npm install` fails. Link it from the monorepo checkout:

```sh
npm install --no-save --legacy-peer-deps ../../frontend-base
npm run build   # tsc → dist/
npm test        # vitest (jsdom)
```

The tests include `manifest.test.ts` and the `*.route.test.tsx` files (`ProjectChangeNotes.route.test.tsx` and `ProjectPull.route.test.tsx` among them). They render the routes the manifest declares, with no props, the way the host renders them.
