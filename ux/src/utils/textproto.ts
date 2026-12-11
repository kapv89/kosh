import { FieldType, FormDefinition, FormField, StatusNode, StatusTransition } from '../types/kosh';

export interface AstDiagnostic {
  line: number;
  column: number;
  severity: 'error' | 'warning';
  code: string;
  message: string;
  snippet: string;
}

const VALID_FIELD_TYPES = new Set<FieldType>([
  'uuid',
  'auto_number',
  'identifier',
  'barcode',
  'qrcode',
  'text',
  'long_text',
  'rich_text',
  'code',
  'integer',
  'float',
  'decimal',
  'money',
  'currency',
  'percent',
  'quantity',
  'boolean',
  'enum',
  'multi_enum',
  'rating',
  'date',
  'time',
  'datetime',
  'timestamp',
  'duration',
  'period',
  'range',
  'email',
  'phone',
  'tel',
  'url',
  'handle',
  'username',
  'address',
  'geo_point',
  'geo_shape',
  'geojson',
  'file',
  'image',
  'photo',
  'pdf',
  'audio',
  'video',
  'signature',
  'bytes',
  'secret',
  'principal',
  'refer_one',
  'refer_many',
  'relation',
  'ledger_ref',
  'lookup',
  'rollup',
  'formula',
  'computed',
  'vector',
  'json',
  'color',
  'struct',
  'list',
  'union',
]);

function serializeStatusGraph(
  statuses: StatusNode[],
  transitions: StatusTransition[],
  indent = '',
): string[] {
  const out: string[] = [];
  for (const s of statuses) {
    out.push(`${indent}status_nodes {`);
    out.push(`${indent}  status_id: "${s.id}"`);
    out.push(`${indent}  label: "${s.label}"`);
    out.push(`${indent}  badge_color: "${s.color}"`);
    out.push(`${indent}  state: ${s.state}`);
    const outgoing = transitions.filter((t) => t.from === s.id);
    if (outgoing.length > 0) {
      out.push(
        `${indent}  permitted_transitions: [${outgoing.map((t) => `"${t.to}"`).join(', ')}]`,
      );
      for (const t of outgoing) {
        if (t.attachedForm) {
          out.push(`${indent}  attached_transition_form {`);
          out.push(`${indent}    transition_id: "${t.id}"`);
          out.push(`${indent}    target_status: "${t.to}"`);
          out.push(`${indent}    form_id: "${t.attachedForm.formId}"`);
          out.push(`${indent}    mode: ${t.attachedForm.mode.toUpperCase()}`);
          out.push(`${indent}  }`);
        }
      }
    }
    if (s.state === 'DOWNLOADED' && s.nestedGraph) {
      out.push(`${indent}  nested_graph {`);
      out.push(`${indent}    depth: ${s.nestedGraph.depth}`);
      out.push(`${indent}    hub_name: "${s.nestedGraph.hubName}"`);
      out.push(
        ...serializeStatusGraph(
          s.nestedGraph.statuses,
          s.nestedGraph.transitions,
          `${indent}    `,
        ),
      );
      out.push(`${indent}  }`);
    }
    out.push(`${indent}}`);
  }
  return out;
}

export function formToTextproto(form: FormDefinition): string {
  const lines: string[] = [
    `# Kosh Form Schema Definition (.textproto)`,
    `# Stored in .git/forms/${form.technicalId.toLowerCase()}.textproto`,
    `form_id: "${form.technicalId}"`,
    `display_name: "${form.name}"`,
    `schema_epoch: ${form.schemaEpoch}`,
    `module_id: "${form.moduleId}"`,
    ``,
    `fractal_lease_policy {`,
    `  max_delegation_depth: ${form.fractalPolicy.maxDelegationDepth}`,
    `  is_books_of_account_form: ${form.fractalPolicy.isBooksOfAccountForm}`,
    `  max_ttl_seconds: ${form.fractalPolicy.maxTtlSeconds}`,
    `  identity_trust_mode: ${form.fractalPolicy.identityTrustMode}`,
    `  pii_fields_delegable: ${form.fractalPolicy.piiFieldsDelegable}`,
    `  require_parent_key_escrow: ${form.fractalPolicy.requireParentKeyEscrow}`,
    `  require_unconditional_audit_rollup: ${form.fractalPolicy.requireUnconditionalAuditRollup}`,
    `}`,
    ``,
    `# Unified Status-State Graph (state is a StatusNode property; nested graphs live inside DOWNLOADED nodes)`,
    `status_graph {`,
    ...serializeStatusGraph(form.statuses, form.transitions, '  '),
    `}`,
    ``,
  ];

  for (const field of form.fields) {
    lines.push(`fields {`);
    lines.push(`  id: "${field.id}"`);
    lines.push(`  label: "${field.label}"`);
    lines.push(`  type: ${field.type.toUpperCase()}`);
    lines.push(`  required: ${field.required}`);
    if (field.unique) {
      lines.push(`  unique: true`);
    }
    if (field.fullTextSearch) {
      lines.push(`  indexing_fts5: true`);
    }
    if (field.codeLanguage) {
      lines.push(`  code_language: "${field.codeLanguage}" # passive data only (non-executable)`);
    }
    if (field.unitOfMeasure) {
      lines.push(`  unit_of_measure: "${field.unitOfMeasure}"`);
    }
    if (field.snapshotMode) {
      lines.push(`  snapshot_mode: ${field.snapshotMode.toUpperCase()}`);
    }
    if (field.piiClassification && field.piiClassification !== 'none') {
      lines.push(`  pii_classification: ${field.piiClassification.toUpperCase()}`);
    }
    if (field.delegableToSubPrimary === false) {
      lines.push(`  delegable_to_sub_primary: false`);
    }
    if (field.validationRegex) {
      lines.push(`  validation_regex: "${field.validationRegex.replace(/\\/g, '\\\\')}"`);
    }
    if (field.defaultValue) {
      lines.push(`  default_value: "${field.defaultValue}"`);
    }
    if (field.enumOptions && field.enumOptions.length > 0) {
      lines.push(`  enum_options: [${field.enumOptions.map((o) => `"${o}"`).join(', ')}]`);
    }
    if (field.relationTarget) {
      lines.push(`  relation_target: "${field.relationTarget}"`);
    }
    if (field.readOnlySnapshot) {
      lines.push(`  read_only_snapshot: true`);
    }
    if (field.pii) {
      lines.push(`  pii: true`);
    }
    if (field.description) {
      lines.push(`  description: "${field.description.replace(/"/g, '\\"')}"`);
    }
    lines.push(`}`);
    lines.push(``);
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function parseTextprotoFields(
  text: string,
  fallbackFields: FormField[],
): { fields: FormField[]; errors: string[] } {
  const errors: string[] = [];
  const blockRegex = /fields\s*\{([\s\S]*?)\}/g;
  const parsed: FormField[] = [];
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = blockRegex.exec(text)) !== null) {
    index += 1;
    const body = match[1];
    const id = body.match(/\bid:\s*"([^"]+)"/)?.[1]?.trim();
    const label = body.match(/\blabel:\s*"([^"]+)"/)?.[1]?.trim();
    const rawType = body.match(/\btype:\s*([A-Za-z0-9_]+)/)?.[1]?.toLowerCase() as FieldType | undefined;
    const required = body.match(/\brequired:\s*(true|false)/)?.[1] === 'true';
    const unique = body.match(/\bunique:\s*(true|false)/)?.[1] === 'true';
    const validationRegex = body
      .match(/\bvalidation_regex:\s*"([^"]*)"/)?.[1]
      ?.replace(/\\\\/g, '\\');
    const defaultValue = body.match(/\bdefault_value:\s*"([^"]*)"/)?.[1];
    const relationTarget = body.match(/\brelation_target:\s*"([^"]*)"/)?.[1];
    const readOnlySnapshot = body.match(/\bread_only_snapshot:\s*(true|false)/)?.[1] === 'true';
    const pii = body.match(/\bpii:\s*(true|false)/)?.[1] === 'true';
    const description = body.match(/\bdescription:\s*"([^"]*)"/)?.[1]?.replace(/\\"/g, '"');
    const enumRaw = body.match(/\benum_options:\s*\[([^\]]*)\]/)?.[1];
    const enumOptions = enumRaw
      ? Array.from(enumRaw.matchAll(/"([^"]+)"/g)).map((m) => m[1])
      : undefined;

    if (!id) {
      errors.push(`Field block #${index} is missing required string attribute 'id'.`);
      continue;
    }
    if (!rawType || !VALID_FIELD_TYPES.has(rawType)) {
      errors.push(`Field '${id}' has invalid or unsupported type '${rawType ?? 'undefined'}'.`);
      continue;
    }

    parsed.push({
      id,
      label: label || id,
      type: rawType,
      required,
      unique: unique || undefined,
      validationRegex: validationRegex || undefined,
      defaultValue: defaultValue || undefined,
      enumOptions,
      relationTarget: relationTarget || undefined,
      readOnlySnapshot: readOnlySnapshot || undefined,
      pii: pii || undefined,
      description: description || undefined,
    });
  }

  if (parsed.length === 0 && errors.length === 0) {
    errors.push('No valid `fields { ... }` blocks found in textproto buffer.');
  }

  return {
    fields: errors.length === 0 && parsed.length > 0 ? parsed : fallbackFields,
    errors,
  };
}

function fieldTypeToSqliteType(type: FieldType): string {
  switch (type) {
    case 'integer':
    case 'boolean':
      return 'INTEGER';
    case 'float':
    case 'currency':
      return 'REAL';
    default:
      return 'TEXT';
  }
}

export function computeSqliteMigrationDiff(
  oldFields: FormField[],
  newFields: FormField[],
  technicalId: string,
): { statements: string[]; summary: string; hasBreakingChanges: boolean } {
  const tableName = `rec_${technicalId.toLowerCase()}`;
  const oldMap = new Map(oldFields.map((f) => [f.id, f]));
  const newMap = new Map(newFields.map((f) => [f.id, f]));
  const statements: string[] = [];
  let added = 0;
  let modified = 0;
  let removed = 0;

  for (const field of newFields) {
    const prev = oldMap.get(field.id);
    if (!prev) {
      added += 1;
      const sqlType = fieldTypeToSqliteType(field.type);
      const notNull = field.required && field.defaultValue ? ` NOT NULL DEFAULT '${field.defaultValue}'` : '';
      statements.push(`ALTER TABLE ${tableName} ADD COLUMN ${field.id} ${sqlType}${notNull};`);
      if (field.unique) {
        statements.push(`CREATE UNIQUE INDEX idx_${tableName}_${field.id} ON ${tableName}(${field.id});`);
      }
    } else if (
      prev.type !== field.type ||
      prev.required !== field.required ||
      prev.unique !== field.unique ||
      prev.label !== field.label ||
      prev.validationRegex !== field.validationRegex
    ) {
      modified += 1;
      statements.push(
        `-- Update column metadata for ${tableName}.${field.id} (${prev.type} -> ${field.type}, required: ${field.required})`,
      );
      if (!prev.unique && field.unique) {
        statements.push(`CREATE UNIQUE INDEX idx_${tableName}_${field.id} ON ${tableName}(${field.id});`);
      }
    }
  }

  for (const prev of oldFields) {
    if (!newMap.has(prev.id)) {
      removed += 1;
      statements.push(`-- Soft-archive column ${tableName}.${prev.id} (preserved for historical op-log replay)`);
    }
  }

  if (statements.length === 0) {
    statements.push(`-- No structural SQLite DDL changes; metadata & field ordering commit only.`);
  }

  const parts: string[] = [];
  if (added) parts.push(`+${added} column${added > 1 ? 's' : ''}`);
  if (modified) parts.push(`~${modified} modified`);
  if (removed) parts.push(`-${removed} archived`);

  return {
    statements,
    summary: parts.length ? parts.join(', ') : 'Schema metadata update',
    hasBreakingChanges: removed > 0,
  };
}

const FORBIDDEN_PATTERNS: Array<{ regex: RegExp; code: string; message: string }> = [
  {
    regex: /\bwindow\b/,
    code: 'ERR_SES_FORBIDDEN_GLOBAL',
    message: "Direct access to 'window' is prohibited inside Kosh SES/Boa sandbox. Use injected `kosh.*` SDK primitives.",
  },
  {
    regex: /\bdocument\b/,
    code: 'ERR_SES_FORBIDDEN_GLOBAL',
    message: "Direct DOM access ('document') is blocked by Kosh SES Compartment. Render via `KoshUI.*` components.",
  },
  {
    regex: /\bfetch\s*\(/,
    code: 'ERR_SANDBOX_NETWORK_DENIED',
    message: "Arbitrary network calls via `fetch()` are blocked. Use `kosh.query()` or declared sovereign webhooks.",
  },
  {
    regex: /\bXMLHttpRequest\b/,
    code: 'ERR_SANDBOX_NETWORK_DENIED',
    message: "XMLHttpRequest is prohibited in Kosh sandboxes to guarantee offline-first determinism.",
  },
  {
    regex: /\brequire\s*\(\s*['"]fs['"]\s*\)/,
    code: 'ERR_SANDBOX_FS_DENIED',
    message: "Direct filesystem access (`require('fs')`) is blocked. Records & blobs are accessed via `kosh.storage`.",
  },
  {
    regex: /\beval\s*\(/,
    code: 'ERR_SES_DYNAMIC_EVAL',
    message: "Dynamic `eval()` is rejected by the `swc` AST validator.",
  },
  {
    regex: /\blocalStorage\b/,
    code: 'ERR_SES_FORBIDDEN_GLOBAL',
    message: "`localStorage` is unavailable inside SES sandboxes. Persist state in SQLite via `kosh.mutate()`.",
  },
];

export function lintSwcAst(code: string): AstDiagnostic[] {
  const diagnostics: AstDiagnostic[] = [];
  const lines = code.split('\n');

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
      return;
    }
    for (const rule of FORBIDDEN_PATTERNS) {
      const m = rule.regex.exec(rawLine);
      if (m) {
        diagnostics.push({
          line: idx + 1,
          column: (m.index ?? 0) + 1,
          severity: 'error',
          code: rule.code,
          message: rule.message,
          snippet: trimmed,
        });
      }
    }
  });

  return diagnostics;
}

export function generateShortSha(): string {
  const chars = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 7; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function formatNowIst(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `2026-12-07 ${hh}:${mm} IST`;
}
