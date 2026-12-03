import * as vscode from 'vscode';
import { CONFIG_SECTION } from '../consts';
import { logger } from '../logger';

/**
 * Picker ids that were replaced by a newer id, mapped to that id.
 * `MiniMax-M3.1-Flash-Preview` became the GA `MiniMax-M3.1-Flash`.
 * `MiniMax-M2.7` / `MiniMax-M2.7-highspeed` were retired upstream on
 * 2026-11-18: pay-as-you-go requests to them now fail and M Plan
 * requests are auto-routed to M3.1-Flash, so we migrate to the model
 * the platform itself routes to.
 */
export const LEGACY_MODEL_ID_REPLACEMENTS: Readonly<Record<string, string>> = {
	'MiniMax-M3.1-Flash-Preview': 'MiniMax-M3.1-Flash',
	'MiniMax-M2.7': 'MiniMax-M3.1-Flash',
	'MiniMax-M2.7-highspeed': 'MiniMax-M3.1-Flash',
};

/**
 * The subset of `LEGACY_MODEL_ID_REPLACEMENTS` where the id was only
 * **renamed** — the upstream model behind it is unchanged.
 *
 * Settings whose values were written for one specific model
 * (`minimax.modelIdOverrides`, `minimax.experimental.modelDefPresets`)
 * may only follow these. A retired model that maps to a *different*
 * model must not hand its upstream id or its extra request-body fields
 * to the replacement: the entry simply stays where it is, inert,
 * because the retired id can no longer be selected in the picker.
 */
export const RENAMED_MODEL_ID_REPLACEMENTS: Readonly<Record<string, string>> = {
	'MiniMax-M3.1-Flash-Preview': 'MiniMax-M3.1-Flash',
};

/** How each setting refers to model ids. */
type SettingShape =
	| 'idArray'
	| 'idKeyedObject'
	| 'idKeyedObjectRenamesOnly'
	| 'idString'
	| 'allowlist';

const MODEL_ID_SETTINGS: ReadonlyArray<[key: string, shape: SettingShape]> = [
	['visibleModels', 'idArray'],
	['sampling', 'idKeyedObject'],
	// Overrides and presets carry values written for one specific model
	// (an upstream model id, or extra request-body fields), so they only
	// follow a rename — never a retirement that maps to another model.
	['modelIdOverrides', 'idKeyedObjectRenamesOnly'],
	['experimental.modelDefPresets', 'idKeyedObjectRenamesOnly'],
	['claudeCode.routing.haikuModel', 'idString'],
	['claudeCode.routing.sonnetModel', 'idString'],
	['claudeCode.routing.opusModel', 'idString'],
	// The allowlist also filters historical Claude Code logs, so the
	// old id stays and the new one is added next to it.
	['claudeCode.allowedModels', 'allowlist'],
];

/** Settings outside the `minimax` section that name a model as
 *  `vendor/id` — written by **MiniMax: Set Copilot's Utility Models**. */
const VENDOR_PREFIXED_SETTINGS: ReadonlyArray<[section: string, key: string]> = [
	['chat', 'utilitySmallModel'],
	['chat', 'utilityModel'],
];

/** Vendor prefix VS Code uses for this provider in `chat.utility*`. */
const VENDOR_PREFIX = 'minimax/';

/** Scopes readable on a configuration object that carries no resource.
 *  Folder values need the folder's own URI — see `migrateFolderScopedIds`. */
const SCOPES = [
	['globalValue', vscode.ConfigurationTarget.Global],
	['workspaceValue', vscode.ConfigurationTarget.Workspace],
] as const;

type ConfigLike = ReturnType<typeof vscode.workspace.getConfiguration>;

/** Rebind the keys of an id-keyed object through `map`. Entries already
 *  written for the new id win over migrated ones. */
function migrateKeyedObject(value: unknown, map: Readonly<Record<string, string>>): unknown {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
	const entries = Object.entries(value as Record<string, unknown>);
	if (!entries.some(([k]) => k in map)) return undefined;
	const next: Record<string, unknown> = {};
	for (const [k, v] of entries) {
		if (!(k in map)) next[k] = v;
	}
	for (const [k, v] of entries) {
		const id = map[k];
		if (id && !(id in next)) next[id] = v;
	}
	return next;
}

/**
 * Rewrite one setting value so it names current model ids. Returns
 * `undefined` when nothing changes. Pure; exported for unit tests.
 */
export function migrateModelIdValue(shape: SettingShape, value: unknown): unknown {
	const replace = (id: string) => LEGACY_MODEL_ID_REPLACEMENTS[id] ?? id;
	switch (shape) {
		case 'idArray': {
			if (!Array.isArray(value) || !value.some((v) => typeof v === 'string' && v in LEGACY_MODEL_ID_REPLACEMENTS)) {
				return undefined;
			}
			const next: unknown[] = [];
			for (const v of value) {
				const id = typeof v === 'string' ? replace(v) : v;
				if (!next.includes(id)) next.push(id);
			}
			return next;
		}
		case 'allowlist': {
			if (!Array.isArray(value)) return undefined;
			const additions = value
				.filter((v): v is string => typeof v === 'string' && v in LEGACY_MODEL_ID_REPLACEMENTS)
				.map(replace)
				.filter((id) => !value.includes(id));
			return additions.length > 0 ? [...value, ...new Set(additions)] : undefined;
		}
		case 'idKeyedObject':
			return migrateKeyedObject(value, LEGACY_MODEL_ID_REPLACEMENTS);
		case 'idKeyedObjectRenamesOnly':
			return migrateKeyedObject(value, RENAMED_MODEL_ID_REPLACEMENTS);
		case 'idString':
			return typeof value === 'string' && value in LEGACY_MODEL_ID_REPLACEMENTS ? replace(value) : undefined;
	}
}

/**
 * Rewrite a `vendor/id` string (Copilot's `chat.utilitySmallModel` /
 * `chat.utilityModel`) so a retired id names its replacement. Values
 * belonging to another vendor are left alone. Returns `undefined` when
 * nothing changes. Pure; exported for unit tests.
 */
export function migrateVendorPrefixedModelId(value: unknown): string | undefined {
	if (typeof value !== 'string' || !value.startsWith(VENDOR_PREFIX)) return undefined;
	const id = value.slice(VENDOR_PREFIX.length);
	const replacement = LEGACY_MODEL_ID_REPLACEMENTS[id];
	return replacement ? `${VENDOR_PREFIX}${replacement}` : undefined;
}

async function writeSetting(
	config: ConfigLike,
	key: string,
	value: unknown,
	target: vscode.ConfigurationTarget,
	label: string,
): Promise<void> {
	try {
		await config.update(key, value, target);
		logger.info(`[MiniMax] Migrated retired model ids in ${label}.`);
	} catch (error) {
		logger.warn(`[MiniMax] Migrating retired model ids in ${label} failed`, error);
	}
}

/**
 * Folder-scoped values only surface on a configuration object that
 * carries the folder's resource URI, and `update(..., WorkspaceFolder)`
 * is rejected without one — so every workspace folder gets its own
 * configuration. Settings declared `"scope": "application"` cannot be
 * written at folder level at all; for those `workspaceFolderValue` stays
 * empty and this is a no-op.
 */
async function migrateFolderScopedIds(): Promise<void> {
	const folders = vscode.workspace.workspaceFolders;
	if (!folders || folders.length === 0) return;
	for (const folder of folders) {
		const label = (key: string) => `${key} (folder: ${folder.name})`;
		const minimaxConfig = vscode.workspace.getConfiguration(CONFIG_SECTION, folder.uri);
		for (const [key, shape] of MODEL_ID_SETTINGS) {
			const inspected = minimaxConfig.inspect<unknown>(key) as Record<string, unknown> | undefined;
			const next = migrateModelIdValue(shape, inspected?.workspaceFolderValue);
			if (next === undefined) continue;
			await writeSetting(
				minimaxConfig,
				key,
				next,
				vscode.ConfigurationTarget.WorkspaceFolder,
				label(`minimax.${key}`),
			);
		}
		for (const [section, key] of VENDOR_PREFIXED_SETTINGS) {
			const config = vscode.workspace.getConfiguration(section, folder.uri);
			const inspected = config.inspect<unknown>(key) as Record<string, unknown> | undefined;
			const next = migrateVendorPrefixedModelId(inspected?.workspaceFolderValue);
			if (next === undefined) continue;
			await writeSetting(
				config,
				key,
				next,
				vscode.ConfigurationTarget.WorkspaceFolder,
				label(`${section}.${key}`),
			);
		}
	}
}

/**
 * Rewrite retired model ids in the user, workspace and folder settings,
 * so a picker selection, sampling override, Claude Code tier or Copilot
 * utility model keeps pointing at the model that replaced it.
 * Idempotent; runs on every activation and only writes when a retired
 * id is present.
 */
export async function migrateLegacyModelIds(): Promise<void> {
	const minimaxConfig = vscode.workspace.getConfiguration(CONFIG_SECTION);
	for (const [key, shape] of MODEL_ID_SETTINGS) {
		const inspected = minimaxConfig.inspect<unknown>(key) as Record<string, unknown> | undefined;
		for (const [field, target] of SCOPES) {
			const next = migrateModelIdValue(shape, inspected?.[field]);
			if (next === undefined) continue;
			await writeSetting(minimaxConfig, key, next, target, `minimax.${key}`);
		}
	}

	for (const [section, key] of VENDOR_PREFIXED_SETTINGS) {
		const config = vscode.workspace.getConfiguration(section);
		const inspected = config.inspect<unknown>(key) as Record<string, unknown> | undefined;
		for (const [field, target] of SCOPES) {
			const next = migrateVendorPrefixedModelId(inspected?.[field]);
			if (next === undefined) continue;
			await writeSetting(config, key, next, target, `${section}.${key}`);
		}
	}

	await migrateFolderScopedIds();
}
