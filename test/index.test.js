import test from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  mergeActivationSkills,
  patchPluginRows,
  resolveTargetDefaults,
  sanitizeSkills,
} from '../index.js'

test('resolveTargetDefaults recognizes both v0.2.2 tool-office and v0.2.3+ tool-document', () => {
  assert.deepEqual(
    resolveTargetDefaults({ id: 'tool-office', name: '@deepseek-ai/dsh-tool-office' }),
    ['office', 'office-docx', 'office-xlsx', 'office-pptx'],
  )
  assert.deepEqual(
    resolveTargetDefaults({ id: 'tool-document', name: '@deepseek-ai/dsh-tool-document' }),
    ['office'],
  )
  assert.equal(resolveTargetDefaults({ id: 'tool-web', name: '@deepseek-ai/dsh-tool-web' }), null)
})

test('sanitizeSkills validates against DSH skill pattern and deduplicates', () => {
  const warnings = []
  const out = sanitizeSkills(['officecli', 'officecli', 'my-docx', 'Bad_Name', '', 123], (m) => warnings.push(m))
  assert.deepEqual(out, ['officecli', 'my-docx'])
  assert.equal(warnings.length, 3)
})

test('mergeActivationSkills appends by default and supports replaceDefaults', () => {
  assert.deepEqual(
    mergeActivationSkills(undefined, ['officecli'], ['office'], false),
    ['office', 'officecli'],
  )
  assert.deepEqual(
    mergeActivationSkills(['office'], ['officecli', 'my-ppt'], ['office'], true),
    ['officecli', 'my-ppt'],
  )
})

test('patchPluginRows patches both top-level and nested group rows without touching unrelated rows', () => {
  const rows = [
    { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: 'hi' } },
    { id: 'tool-office', name: '@deepseek-ai/dsh-tool-office' },
    {
      id: 'doc-group',
      group: true,
      config: [
        { id: 'tool-document', name: '@deepseek-ai/dsh-tool-document', config: { maxImages: 10 } },
      ],
    },
  ]

  const touched = patchPluginRows(rows, ['officecli', 'custom-doc'])
  assert.deepEqual(touched, ['tool-office', 'tool-document'])
  assert.deepEqual(rows[0].config, { prefix: 'hi' })
  assert.deepEqual(rows[1].config, {
    activationSkills: ['office', 'office-docx', 'office-xlsx', 'office-pptx', 'officecli', 'custom-doc'],
  })
  assert.deepEqual(rows[2].config[0].config, {
    maxImages: 10,
    activationSkills: ['office', 'officecli', 'custom-doc'],
  })
})

test('apply intercepts future agentPresets.register calls and restores prototype on dispose', async () => {
  const received = []
  class FakeRegistry {
    definitions = new Map()
    async register(def) {
      received.push(def)
      return () => {}
    }
  }

  const registry = new FakeRegistry()
  const cleanups = []
  const ctx = {
    agentPresets: registry,
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    },
  }

  apply(ctx, { extraSkills: ['officecli'], quiet: true })

  const originalDef = {
    id: 'standard',
    plugins: [{ id: 'tool-document', name: '@deepseek-ai/dsh-tool-document' }],
  }
  await registry.register(originalDef)

  // Caller object should not be mutated in place
  assert.equal(originalDef.plugins[0].config, undefined)
  // Registered definition should carry patched activationSkills
  assert.deepEqual(received[0].plugins[0].config, {
    activationSkills: ['office', 'officecli'],
  })

  // Dispose restores original register method
  for (const fn of cleanups) fn()
  await registry.register({
    id: 'after-dispose',
    plugins: [{ id: 'tool-document', name: '@deepseek-ai/dsh-tool-document' }],
  })
  assert.equal(received[1].plugins[0].config, undefined)
})

test('apply updates already-mounted presets in place via entry.update', async () => {
  const updates = []
  const fakeEntry = {
    options: { id: 'tool-office', name: '@deepseek-ai/dsh-tool-office', config: { maxImages: 20 } },
    async update(next) {
      updates.push(next)
      this.options = { ...this.options, ...next }
    },
  }
  class FakeRegistry {
    definitions = new Map([
      ['standard', {
        config: { id: 'standard' },
        ready: Promise.resolve(),
        generation: { mount: { tree: { entries: () => [fakeEntry] } } },
      }],
    ])
    async register() {}
  }

  const ctx = {
    agentPresets: new FakeRegistry(),
    effect(fn) { fn() },
  }

  apply(ctx, { extraSkills: ['officecli'], quiet: true })
  await new Promise((r) => setTimeout(r, 10))

  assert.equal(updates.length, 1)
  assert.deepEqual(updates[0], {
    config: {
      maxImages: 20,
      activationSkills: ['office', 'office-docx', 'office-xlsx', 'office-pptx', 'officecli'],
    },
  })
})
