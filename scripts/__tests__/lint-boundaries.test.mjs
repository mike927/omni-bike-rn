import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// Import rules need no type information, so the probes skip the type-aware parser setup.
const withoutTypeInformation = {
  files: ['**/*.ts', '**/*.tsx'],
  languageOptions: { parserOptions: { project: false } },
};

async function reportedRules(ruleId, probe) {
  const eslint = new ESLint({
    cwd: repoRoot,
    overrideConfig: withoutTypeInformation,
    ruleFilter: (rule) => rule.ruleId === ruleId,
  });
  const lintResults = await eslint.lintText(probe.source, { filePath: join(repoRoot, probe.path) });

  return lintResults.flatMap((lintResult) => lintResult.messages.map((message) => message.ruleId));
}

function importProbe(path, importedPath) {
  return { path, source: `import * as probeTarget from '${importedPath}';\n\nexport { probeTarget };\n` };
}

const forbiddenImports = [
  { importer: 'src/', probe: importProbe('src/utils/lintProbe.ts', '../../app/_layout'), imported: 'app/' },
  {
    importer: 'features',
    probe: importProbe('src/features/lintProbe.ts', '../bootstrap/useAppInitialization'),
    imported: 'bootstrap',
  },
  {
    importer: 'bootstrap',
    probe: importProbe('src/bootstrap/lintProbe.ts', '../ui/theme'),
    imported: 'ui',
  },
  {
    importer: 'bootstrap',
    probe: importProbe('src/bootstrap/lintProbe.ts', '../config/featureFlags'),
    imported: 'config',
  },
  {
    importer: 'services',
    probe: importProbe('src/services/lintProbe.ts', '../features/training/sessionController'),
    imported: 'features',
  },
  {
    importer: 'services',
    probe: importProbe('src/services/lintProbe.ts', '../config/featureFlags'),
    imported: 'config',
  },
  { importer: 'store', probe: importProbe('src/store/lintProbe.ts', '../ui/theme'), imported: 'ui' },
  { importer: 'ui', probe: importProbe('src/ui/lintProbe.ts', '../services/hr/hrSource'), imported: 'services' },
  { importer: 'types', probe: importProbe('src/types/lintProbe.ts', '../ui/theme'), imported: 'ui' },
  { importer: 'config', probe: importProbe('src/config/lintProbe.ts', '../types/training'), imported: 'types' },
];

describe('eslint.config.mjs', () => {
  for (const { importer, probe, imported } of forbiddenImports) {
    test(`reports a layer violation when ${importer} imports ${imported}`, async () => {
      assert.deepEqual(await reportedRules('import/no-restricted-paths', probe), ['import/no-restricted-paths']);
    });
  }

  test('reports nothing when ui imports types', async () => {
    const uiImportsTypes = importProbe('src/ui/lintProbe.ts', '../types/deviceStatus');

    assert.deepEqual(await reportedRules('import/no-restricted-paths', uiImportsTypes), []);
  });

  test('reports a cycle when a module imports one that imports it back', async () => {
    const uuidsImportingTheirAdapter = importProbe('src/services/ble/bleUuids.ts', './ZiproRaveAdapter');

    assert.deepEqual(await reportedRules('import/no-cycle', uuidsImportingTheirAdapter), ['import/no-cycle']);
  });

  test('reports a bare built-in when a script imports one without node:', async () => {
    const bareBuiltin = { path: 'scripts/lintProbe.mjs', source: "import fs from 'fs';\n\nexport { fs };\n" };

    assert.deepEqual(await reportedRules('unicorn/prefer-node-protocol', bareBuiltin), [
      'unicorn/prefer-node-protocol',
    ]);
  });

  // eslint-config-prettier turns curly off, so it only holds when it is declared after that config.
  test('reports a missing brace when an if body stands on the same line', async () => {
    const bracelessIf = {
      path: 'src/services/lintProbe.ts',
      source: 'export function lintProbe(isReady: boolean): void {\n  if (isReady) return;\n}\n',
    };

    assert.deepEqual(await reportedRules('curly', bracelessIf), ['curly']);
  });

  test('reports a colour literal outside the theme', async () => {
    const hardCodedColour = {
      path: 'src/ui/components/lintProbe.ts',
      source: "export const lintProbe = { color: '#ffffff', backgroundColor: 'rgba(0, 0, 0, 0.5)' };\n",
    };

    assert.deepEqual(await reportedRules('no-restricted-syntax', hardCodedColour), [
      'no-restricted-syntax',
      'no-restricted-syntax',
    ]);
  });
});
