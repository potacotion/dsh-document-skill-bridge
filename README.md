# dsh-document-skill-bridge

English | [中文](README.zh.md)

Allow third-party document skills (such as [`officecli`](https://github.com/iOfficeAI/OfficeCLI)) to activate **DeepSeek Harness (DSH)**'s built-in LibreOffice Kit tools — without cloning shipped agent presets.

- **DSH `v0.2.2`**: unlocks `office_render`, `office_convert`, `office_recalculate` (`@deepseek-ai/dsh-tool-office`)
- **DSH `v0.2.3+`**: unlocks `document_render`, `document_convert`, `document_recalculate` (`@deepseek-ai/dsh-tool-document`)

## Why?

DSH's built-in `office-kit` ships a zero-setup LibreOffice Kit engine for visual QA rendering, Excel formula recalculation, and PDF/format conversion. However, `tool-office` / `tool-document` lives inside each shipped agent preset's `config.plugins`, and `cordis.patch.yml` replaces `config` shallowly — so adding your own skill name to `activationSkills` normally forces you to copy the entire preset plugin list (which drifts on DSH upgrades).

`dsh-document-skill-bridge` augments `activationSkills` across presets (`standard`, `ptc`, and any custom preset mounting `tool-office` / `tool-document`) with **zero preset duplication** and **zero runtime dependencies**.

> Related upstream Discussion: [deepseek-ai/deepseek-harness#15069](https://github.com/deepseek-ai/deepseek-harness/discussions/15069)

## Install

```bash
dsh plugin --profile web add github:potacotion/dsh-document-skill-bridge
```

Or install from a local path:

```bash
dsh plugin --profile web add link:/path/to/dsh-document-skill-bridge
```

Restart DSH. By default, loading the `officecli` skill (via the `skill` tool or `/officecli`) will immediately unlock DSH's native render / recalculate / convert tools on the next step.

## Configuration

Override options in your profile's `$DSH_HOME/profiles/<profile>/cordis.patch.yml`:

```yaml
- id: document-skill-bridge
  name: dsh-document-skill-bridge
  config:
    extraSkills:
      - officecli
      - my-docx-skill
    replaceDefaults: false # true = only allow extraSkills to activate tool-office / tool-document
    quiet: false           # true = silence startup info logs
```

### Optional: Disable Built-in `skill-office`

If you want to avoid duplicate Office entries in the skill catalog while keeping `office-kit`, sidebar document preview, and the native render/recalculate/convert tools, add this to your `$DSH_HOME/profiles/<profile>/cordis.patch.yml`:

```yaml
- id: skill-office
  name: "@deepseek-ai/dsh-skill-office"
  disabled: true
```

### Tip for `officecli` Users

Add a short reminder in your `officecli/SKILL.md` so the agent flushes `officecli`'s resident cache before calling DSH's native tools:

```markdown
Before calling `office_render`/`document_render`, `office_recalculate`/`document_recalculate`,
or `office_convert`/`document_convert` on a file edited with `officecli`, run
`officecli save <file>` or `officecli close <file>` first so edits are flushed to disk.
```

## How It Works

1. Hooks `Object.getPrototypeOf(ctx.agentPresets).register` inside `ctx.effect` (restored cleanly on dispose) to clone and augment `activationSkills` on any `tool-office` / `tool-document` row before `mountPreset()` runs.
2. Scans already-mounted presets in `ctx.agentPresets.definitions` and calls `entry.update(...)` on any matching `tool-office` / `tool-document` entry, so plugin load order never matters.
3. Validates configured skill names against DSH's pattern (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`) and skips invalid entries with a warning instead of failing preset boot.

## Development & Tests

```bash
npm test
```

## License

[MIT](LICENSE)
