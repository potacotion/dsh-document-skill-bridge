/**
 * dsh-document-skill-bridge
 *
 * Bridges third-party document skills (such as `officecli`) to DeepSeek Harness's
 * built-in LibreOffice Kit tools (`@deepseek-ai/dsh-tool-office` in v0.2.2 and
 * `@deepseek-ai/dsh-tool-document` in v0.2.3+) without duplicating agent presets.
 */

export const name = 'dsh-document-skill-bridge'
export const inject = ['agentPresets']

const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const TARGET_PLUGINS = new Map([
  ['@deepseek-ai/dsh-tool-office', ['office', 'office-docx', 'office-xlsx', 'office-pptx']],
  ['@deepseek-ai/dsh-tool-document', ['office']],
])

const TARGET_IDS = new Map([
  ['tool-office', ['office', 'office-docx', 'office-xlsx', 'office-pptx']],
  ['tool-document', ['office']],
])

/**
 * Resolve default activation skills for a matched tool-office / tool-document row,
 * or return null when the row is not a target document tool plugin.
 */
export function resolveTargetDefaults(row) {
  if (!row || typeof row !== 'object') return null
  if (typeof row.name === 'string' && TARGET_PLUGINS.has(row.name)) {
    return TARGET_PLUGINS.get(row.name)
  }
  if (typeof row.id === 'string' && TARGET_IDS.has(row.id)) {
    return TARGET_IDS.get(row.id)
  }
  return null
}

/**
 * Filter and deduplicate skill names against DSH's strict skill-name regex.
 */
export function sanitizeSkills(skills, warn = () => {}) {
  const result = []
  if (!Array.isArray(skills)) return result
  for (const item of skills) {
    if (typeof item !== 'string') {
      warn(`ignoring non-string skill name: ${String(item)}`)
      continue
    }
    const trimmed = item.trim()
    if (!SKILL_NAME_PATTERN.test(trimmed)) {
      warn(`ignoring invalid skill name "${item}" (must match ${SKILL_NAME_PATTERN})`)
      continue
    }
    if (!result.includes(trimmed)) {
      result.push(trimmed)
    }
  }
  return result
}

/**
 * Compute the merged `activationSkills` array for a target plugin row.
 */
export function mergeActivationSkills(existing, extraSkills, defaultSkills, replaceDefaults = false) {
  const base = replaceDefaults
    ? []
    : (Array.isArray(existing) && existing.length > 0 ? existing : defaultSkills)
  const merged = []
  for (const s of [...base, ...extraSkills]) {
    if (typeof s === 'string' && SKILL_NAME_PATTERN.test(s) && !merged.includes(s)) {
      merged.push(s)
    }
  }
  return merged
}

function sameStringArray(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i])
}

/**
 * Recursively patch `tool-office` / `tool-document` rows inside a preset's `plugins` list.
 * Returns the list of matched plugin identifiers that were updated.
 */
export function patchPluginRows(rows, extraSkills, options = {}) {
  const { replaceDefaults = false } = options
  const touched = []
  if (!Array.isArray(rows) || extraSkills.length === 0) return touched

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    if (row.group === true && Array.isArray(row.config)) {
      touched.push(...patchPluginRows(row.config, extraSkills, options))
      continue
    }
    const defaults = resolveTargetDefaults(row)
    if (!defaults) continue

    const prevConfig = row.config && typeof row.config === 'object' ? row.config : {}
    const nextSkills = mergeActivationSkills(
      prevConfig.activationSkills,
      extraSkills,
      defaults,
      replaceDefaults,
    )
    if (nextSkills.length === 0 || sameStringArray(prevConfig.activationSkills, nextSkills)) continue

    row.config = { ...prevConfig, activationSkills: nextSkills }
    touched.push(row.id || row.name)
  }
  return touched
}

async function patchMountedRecord(record, extraSkills, options, log) {
  try {
    await record.ready
  } catch {
    return
  }
  const tree = record.generation?.mount?.tree
  if (!tree || typeof tree.entries !== 'function') return

  for (const entry of tree.entries()) {
    const defaults = resolveTargetDefaults(entry.options)
    if (!defaults) continue

    const prevConfig = entry.options?.config && typeof entry.options.config === 'object'
      ? entry.options.config
      : {}
    const nextSkills = mergeActivationSkills(
      prevConfig.activationSkills,
      extraSkills,
      defaults,
      options.replaceDefaults,
    )
    if (nextSkills.length === 0 || sameStringArray(prevConfig.activationSkills, nextSkills)) continue

    await entry.update({ config: { ...prevConfig, activationSkills: nextSkills } })
    log.info(
      `updated mounted preset=${record.config?.id} target=${entry.options?.id || entry.options?.name} activationSkills=${JSON.stringify(nextSkills)}`,
    )
  }
}

export function apply(ctx, config = {}) {
  const quiet = config.quiet === true
  const replaceDefaults = config.replaceDefaults === true
  const log = {
    info: (msg) => { if (!quiet) console.log(`[${name}] ${msg}`) },
    warn: (msg) => { console.warn(`[${name}] ${msg}`) },
  }

  const rawSkills = Array.isArray(config.extraSkills) && config.extraSkills.length > 0
    ? config.extraSkills
    : ['officecli']
  const extraSkills = sanitizeSkills(rawSkills, log.warn)
  if (extraSkills.length === 0) {
    log.warn('no valid skill names configured in extraSkills; bridge is inactive')
    return
  }

  const options = { replaceDefaults }

  // 1. Intercept future preset registrations before mountPreset() runs.
  const proto = Object.getPrototypeOf(ctx.agentPresets)
  if (proto && typeof proto.register === 'function') {
    const origRegister = proto.register
    ctx.effect(() => {
      proto.register = function patchedRegister(definition) {
        if (definition && Array.isArray(definition.plugins)) {
          const cloned = { ...definition, plugins: structuredClone(definition.plugins) }
          const touched = patchPluginRows(cloned.plugins, extraSkills, options)
          if (touched.length > 0) {
            log.info(
              `patched preset=${cloned.id} targets=${JSON.stringify(touched)} extraSkills=${JSON.stringify(extraSkills)}`,
            )
            return origRegister.call(this, cloned)
          }
        }
        return origRegister.call(this, definition)
      }
      return () => {
        if (proto.register !== origRegister) {
          proto.register = origRegister
        }
      }
    }, 'dsh-document-skill-bridge.register-hook')
  }

  // 2. Patch presets already registered/mounted before this plugin activated.
  const defs = ctx.agentPresets.definitions
  if (defs && typeof defs.values === 'function') {
    for (const record of defs.values()) {
      void patchMountedRecord(record, extraSkills, options, log).catch((err) => {
        log.warn(`failed to patch mounted preset=${record.config?.id}: ${err?.message ?? err}`)
      })
    }
  }
}
