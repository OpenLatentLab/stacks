[← Stacks](../README.md)　/　[Examples](../examples)　/　[Reader](../stack.mjs)

# The Stack file

A Stack is UTF-8 JSON. Start with [Clear Copy](../examples/clear-copy.json). Its model, agent and Mods are references. The file has no model weights. A separate `.latent` archive may contain weights and cannot be opened by Lens.

## A minimal example

```json
{
  "format": "latent-stack/1",
  "name": "Notes",
  "base": {
    "id": "Chat",
    "sha256": "decc9b2e1884bbbf85b3ae635b0f453d016bef1ddf1e905c4f7cda2a2a4b3e14"
  },
  "agent": "chat",
  "temperature": 0.3,
  "limit": 1024,
  "job": "",
  "mods": [],
  "custom": [],
  "grants": []
}
```

## Fields

Both versions require every field in the example. Version 2 adds a required `project` object. Lens rejects missing, duplicate and extra keys. String lengths below count JavaScript UTF-16 code units.

| Field | Reader rule |
| --- | --- |
| `format` | `latent-stack/1` or `latent-stack/2` |
| `name` | One line, 1 to 60 characters |
| `base` | Model ID up to 100 characters and a 64-character lowercase hexadecimal SHA-256 value |
| `agent` | ID up to 60 characters, checked against the [catalog](../catalog.mjs) |
| `temperature` | 0, 0.3, 0.7 or 1 |
| `limit` | 512, 1,024 or 4,096 tokens. Older exports may use 96, 192 or 384 |
| `job` | Optional instructions up to 700 characters. Use an empty string for none |
| `mods` | Ordered list of unique `{ "id": "plain", "version": 1 }` references |
| `custom` | Up to 12 creator instructions |
| `grants` | Always an empty array. A Stack cannot authorize access |
| `project` | Only in version 2, with the nine string fields below |

### Creator instructions

Each entry includes a unique `name` (45 characters), a `prompt` (600) and a `source` (40). Each must be nonempty. The source name LATENT is reserved. To link an entry to a Mod, trim each value, serialize the three fields with `JSON.stringify` in the order `name`, `prompt`, `source`, then take the first 16 bytes of the SHA-256 digest of the UTF-8 result. Add `custom-` before the lowercase hex value. This identifies the text. It cannot authenticate the creator.

### Project fields

`title` accepts 48 characters, `description` 120 and `customName` 32. Choose `ice`, `pearl` or `night` for `tone` and a catalog network for `chain`. Use up to ten letters or digits for `symbol`, up to 18 digits for `chainId`, two digits for `precision` and up to 18 digits before and 24 digits after the decimal point for `threshold`. The reader checks shape and preset names. It never connects to a network or checks an asset.

### Files and links

Lens accepts at most 60,000 bytes. A share link begins with `https://openlatent.net/app/#stack=`, followed by up to 4,000 bytes of JSON encoded as unpadded Base64URL. Lens also accepts the fragment alone. The text is recoverable by anyone with the link.

## Interpreting a result

- **Malformed input** throws an error. For example, removing `grants` or adding a permission makes the file invalid.
- **Compatibility issues** appear in `issues`. For example, a new model ID could be missing from this catalog. Check the catalog version before changing your file.
- **Private content** can appear in names, project fields and instructions. `privateText` only detects job or creator instructions. Keep the full `report.stack` local. Use `summary(report)` when you need a smaller diagnostic.
- **Comparisons** report changed field names plus counts of added and removed Mod versions. Reordering Mods counts as a change without increasing either count.

[Open the tests](../test/reader.test.mjs)　·　[Return to the quick start](../README.md)
