export interface Config {
  /**
   * Skill names that should activate DSH's built-in document tools
   * (`office_render` / `office_convert` / `office_recalculate` in v0.2.2,
   * or `document_render` / `document_convert` / `document_recalculate` in v0.2.3+).
   * Each name must match `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`.
   * @default ['officecli']
   */
  extraSkills?: string[]
  /**
   * When true, replaces the default activation skills instead of appending to them.
   * @default false
   */
  replaceDefaults?: boolean
  /**
   * Suppress startup info logs.
   * @default false
   */
  quiet?: boolean
}

export declare const name: 'dsh-document-skill-bridge'
export declare const inject: readonly ['agentPresets']
export declare function resolveTargetDefaults(row: unknown): string[] | null
export declare function sanitizeSkills(skills: unknown, warn?: (msg: string) => void): string[]
export declare function mergeActivationSkills(
  existing: unknown,
  extraSkills: string[],
  defaultSkills: string[],
  replaceDefaults?: boolean,
): string[]
export declare function patchPluginRows(
  rows: unknown,
  extraSkills: string[],
  options?: { replaceDefaults?: boolean },
): string[]
export declare function apply(ctx: any, config?: Config): void
