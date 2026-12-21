import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const probeName = `lintProbe${process.pid}`;

// Import rules need no type information, so the probes skip the type-aware parser setup.
const withoutTypeInformation = {
  files: ['**/*.ts', '**/*.tsx'],
  languageOptions: { parserOptions: { project: false } },
};

async function lintProbes(ruleId, probes) {
  const probePaths = probes.map((probe) => join(repoRoot, probe.path));

  try {
    for (const [index, probe] of probes.entries()) {
      mkdirSync(dirname(probePaths[index]), { recursive: true });
      writeFileSync(probePaths[index], probe.source);
    }

    const eslint = new ESLint({
      cwd: repoRoot,
      overrideConfig: withoutTypeInformation,
      ruleFilter: (rule) => rule.ruleId === ruleId,
    });
    const lintResults = await eslint.lintFiles(probePaths);

    return lintResults.flatMap((lintResult) => lintResult.messages.map((message) => message.ruleId));
  } finally {
    for (const probePath of probePaths) {
      rmSync(probePath, { force: true });
    }
  }
}

function importProbe(path, importedPath) {
  return { path, source: `import * as probeTarget from '${importedPath}';\n\nexport { probeTarget };\n` };
}

const forbiddenImports = [
  { zone: 'src never imports app', probe: importProbe(`src/utils/${probeName}.ts`, '../../app/_layout') },
  {
    zone: 'features never import bootstrap',
    probe: importProbe(`src/features/${probeName}.ts`, '../bootstrap/useAppInitialization'),
  },
  {
    zone: 'services never import features',
    probe: importProbe(`src/services/${probeName}.ts`, '../features/training/sessionController'),
  },
  { zone: 'store never imports ui', probe: importProbe(`src/store/${probeName}.ts`, '../ui/theme') },
  { zone: 'ui imports only ui and types', probe: importProbe(`src/ui/${probeName}.ts`, '../services/hr/hrSource') },
  { zone: 'types import only types', probe: importProbe(`src/types/${probeName}.ts`, '../ui/theme') },
  { zone: 'config imports only config', probe: importProbe(`src/config/${probeName}.ts`, '../types/training') },
];

for (const { zone, probe } of forbiddenImports) {
  test(`layer boundary: ${zone}`, async () => {
    assert.deepEqual(await lintProbes('import/no-restricted-paths', [probe]), ['import/no-restricted-paths']);
  });
}

test('layer boundary: an allowed import passes', async () => {
  const uiImportsTypes = importProbe(`src/ui/${probeName}.ts`, '../types/deviceStatus');

  assert.deepEqual(await lintProbes('import/no-restricted-paths', [uiImportsTypes]), []);
});

test('two modules that import each other are a cycle', async () => {
  const cycle = [
    importProbe(`src/utils/${probeName}A.ts`, `./${probeName}B`),
    importProbe(`src/utils/${probeName}B.ts`, `./${probeName}A`),
  ];

  assert.deepEqual(await lintProbes('import/no-cycle', cycle), ['import/no-cycle', 'import/no-cycle']);
});

test('a script imports a Node built-in with the node: prefix', async () => {
  const bareBuiltin = { path: `scripts/${probeName}.mjs`, source: "import fs from 'fs';\n\nexport { fs };\n" };

  assert.deepEqual(await lintProbes('unicorn/prefer-node-protocol', [bareBuiltin]), ['unicorn/prefer-node-protocol']);
});
