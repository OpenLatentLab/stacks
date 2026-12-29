![LATENT Stacks. Inspect a local AI setup.](assets/stacks.svg)

[**Download Lens**](https://github.com/OpenLatentLab/stacks/raw/refs/heads/main/lens.html)　·　[File format](docs/format.md)　·　[Examples](examples)　·　[Visit LATΞNT](https://openlatent.net/)

# LATΞNT Stacks

A Stack is a small JSON file that describes an AI setup. It tells you which model to use, which tools to turn on and how much room to give each reply. You can read it before you run anything.

**Lens** lets you open one Stack or compare two in your browser. It runs offline, with no account or installation. This repository also includes a JavaScript reader, a command-line validator and three examples you can try without a model.

## Try it in a minute

1. [Save Lens](https://github.com/OpenLatentLab/stacks/raw/refs/heads/main/lens.html) and open `lens.html` in a modern browser. If your browser shows the source, [download the ZIP](https://github.com/OpenLatentLab/stacks/archive/refs/heads/main.zip), unzip it and open the file.
2. Choose **Clear Copy**, then **Release Desk**. Look at the model, reply limit and Mods, the individual tools in each setup.
3. Choose **Clear all** to start over. You can also open a Stack JSON file or paste a LATΞNT share link. Lens reads the encoded text locally.

![Lens comparing two exported Stacks. The reply limit changes from 1,024 to 512 tokens.](assets/compare.png)

## Explore three setups

Select a name to open the setup in LATΞNT. Choose JSON to read the file on GitHub, or open any example in [Lens](https://github.com/OpenLatentLab/stacks/raw/refs/heads/main/lens.html) without signing in.

| Stack | Model | What changes |
| --- | --- | --- |
| [Clear Copy](https://openlatent.net/app/#starter=editor) · [JSON](examples/clear-copy.json) | Chat | Two editing tools and up to 1,024 tokens for a rewrite |
| [Release Desk](https://openlatent.net/app/#starter=launch) · [JSON](examples/release-desk.json) | Pocket | Six tools for reviewing a short announcement, including numbers and links |
| [Decision Room](https://openlatent.net/app/#starter=decision) · [JSON](examples/decision-room.json) | Think | A second opinion and a plan, with space for 4,096 tokens |

The examples use built-in IDs. They contain no personal instructions, notes, access grants or model weights.

## What Lens checks

```mermaid
flowchart LR
  F["JSON file"] --> R["Read locally"]
  L["Share link"] --> R
  R --> V{"Valid fields?"}
  V -->|No| E["Show what to fix"]
  V -->|Yes| C["Check local catalog"]
  C --> A["Read a Stack"]
  A --> B["Compare another"]
```

The [reader](stack.mjs) checks the file structure, permission list and instructions. It compares model fingerprints, agent IDs, dependencies and Mod versions against the [included catalog](catalog.mjs). No model runs during an inspection.

**A catalog match has limits.** Lens compares declared values. It cannot prove who made a file, check the model on disk or decide whether instructions are trustworthy. Review text before using a Stack. A share link can contain the same private information as the file.

<details>
<summary>See the offline inspector</summary>

![The Lens start screen with three sample Stacks](assets/lens.png)

</details>

## Build with the reader

Use Node.js 22 or later. There are no packages to install. Run these commands from the unzipped folder.

```sh
node check.mjs examples/clear-copy.json
node check.mjs examples/clear-copy.json examples/release-desk.json
node --test
node build.mjs --check
```

The command prints a summary that omits filenames and free text. Exit code **0** means the checks passed, **1** means input or usage was invalid and **2** flags compatibility issues. To generate a fresh copy of Lens after editing its sources, run `node build.mjs`.

```js
import { readFile } from 'node:fs/promises'
import { decodeUTF8, readStack, summary, compareStacks } from './stack.mjs'

const open = async path => readStack(decodeUTF8(await readFile(path)))
const first = await open('examples/clear-copy.json')
const second = await open('examples/decision-room.json')
console.log(summary(first))
console.log(compareStacks(first, second))
```

See [the format guide](docs/format.md) for the field limits and [the tests](test/reader.test.mjs) for edge cases. If you report a problem, use a small invented example. Keep personal exports, share links and model files private.

For help importing or building a Stack, email [hello@openlatent.net](mailto:hello@openlatent.net). Describe the step that failed using an invented example.

[**LATΞNT**](https://openlatent.net/)　·　[Stack workspace](https://openlatent.net/app/#stacks)　·　[Docs](https://openlatent.net/app/#docs)　·　[Updates](https://github.com/OpenLatentLab/latent/blob/main/CHANGELOG.md)　·　[Report privately](SECURITY.md)

