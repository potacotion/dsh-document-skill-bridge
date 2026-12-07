# dsh-document-skill-bridge

[English](README.md) | 中文

让第三方文档技能（如 [`officecli`](https://github.com/iOfficeAI/OfficeCLI)）直接激活 **DeepSeek Harness (DSH)** 内置的 LibreOffice Kit 文档工具，**无需整份拷贝 Agent 预设**。

- **DSH `v0.2.2`**：自动解锁 `office_render`、`office_convert`、`office_recalculate`（`@deepseek-ai/dsh-tool-office`）
- **DSH `v0.2.3+`**：自动解锁 `document_render`、`document_convert`、`document_recalculate`（`@deepseek-ai/dsh-tool-document`）

## 解决什么问题？

DSH 内置的 `office-kit` 提供了开箱即用的 LibreOffice Kit 引擎（文档渲染看图质检、Excel 公式真算重算、PDF/格式转换）。但 `tool-office` / `tool-document` 嵌套声明在各个预设的 `config.plugins` 中，而 `cordis.patch.yml` 对 `config` 是浅替换——如果只想把自定义技能名加入 `activationSkills`，传统做法不得不复制整份预设插件列表，导致后续 DSH 升级时配置漂移。

本插件零依赖、零拷贝预设，自动为 `standard`、`ptc` 以及任何挂载了 `tool-office` / `tool-document` 的自定义预设追加激活技能。

> 上游讨论帖：[deepseek-ai/deepseek-harness#15069](https://github.com/deepseek-ai/deepseek-harness/discussions/15069)

## 安装

```bash
dsh plugin --profile web add github:potacotion/dsh-document-skill-bridge
```

或从本地路径链接安装：

```bash
dsh plugin --profile web add link:/path/to/dsh-document-skill-bridge
```

重启 DSH 即可生效。默认配置下，当模型通过 `skill` 工具或 `/officecli` 加载 `officecli` 后，下一步就会自动解锁官方内置的渲染 / 公式重算 / 格式转换工具。

## 配置

可在 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 中按需覆盖配置：

```yaml
- id: document-skill-bridge
  name: dsh-document-skill-bridge
  config:
    extraSkills:
      - officecli
      - my-docx-skill
    replaceDefaults: false # 设为 true 则仅允许 extraSkills 激活工具
    quiet: false           # 设为 true 则关闭启动提示日志
```

### 可选：关闭内置 `skill-office` 避免目录表重复

如果你已经用 `officecli` 等第三方技能接管文档编写，只想保留 DSH 的 `office-kit` 引擎、侧边栏文档预览和三个原生工具，可以在 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 中添加：

```yaml
- id: skill-office
  name: "@deepseek-ai/dsh-skill-office"
  disabled: true
```

### 给 `officecli` 用户的小提示

建议在你的 `officecli/SKILL.md` 里补一句刷盘边界说明，避免 resident 内存缓存尚未落盘就被渲染/重算工具读取：

```markdown
在调用 DSH 内置的 `office_render`/`document_render`、`office_recalculate`/`document_recalculate`
或 `office_convert`/`document_convert` 前，请先执行 `officecli save <file>` 或 `officecli close <file>` 刷盘。
```

## 测试

```bash
npm test
```

## 开源协议

[MIT](LICENSE)
