// Holds src/ and app/ to the "Where a new file goes" table in docs/agents/architecture.md: every file sits in a folder the
// table names, is named the way the table says, and exports what its name promises.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const modulePattern = /^(?!use[A-Z])[a-z][A-Za-z0-9]*\.ts$/;
const hookPattern = /^use[A-Z][A-Za-z0-9]*\.ts$/;
const componentPattern = /^[A-Z][A-Za-z0-9]*(\.tsx|\.types\.ts)$/;

const layout = [
  { folder: /^app(\/[a-z()-]+)*$/, names: [/^(_layout|[a-z]+(-[a-z]+)*)\.tsx$/] },
  { folder: /^src\/(config|types|ui)$/, names: [modulePattern] },
  { folder: /^src\/bootstrap$/, names: [modulePattern, hookPattern] },
  { folder: /^src\/store$/, names: [/^[a-z][A-Za-z0-9]*Store\.ts$/] },
  { folder: /^src\/ui\/components$/, names: [componentPattern] },
  { folder: /^src\/ui\/hooks$/, names: [hookPattern] },
  { folder: /^src\/ui\/navigation$/, names: [componentPattern, modulePattern] },
  { folder: /^src\/features\/[A-Za-z]+$/, names: [modulePattern] },
  { folder: /^src\/features\/[A-Za-z]+\/components$/, names: [componentPattern] },
  { folder: /^src\/features\/[A-Za-z]+\/hooks$/, names: [hookPattern] },
  {
    folder: /^src\/features\/[A-Za-z]+\/screens$/,
    names: [/^[A-Z][A-Za-z0-9]*Screen\.tsx$/, /^[a-z][A-Za-z0-9]*ViewModel\.ts$/],
  },
  // A capital letter marks a file named after the class or interface it holds.
  {
    folder: /^src\/services\/[A-Za-z]+(\/[a-z]+)?$/,
    names: [modulePattern, /^[A-Z][A-Za-z0-9]*\.ts$/, /^[a-z][A-Za-z0-9]*\.types\.ts$/],
  },
];
const testNamePattern = /^[A-Za-z0-9._-]+\.test\.tsx?$/;
const bannedFolderPattern = /\/(utils|helpers|common)(\/|$)/;

function findMisplacedFiles(files) {
  return files.filter((file) => {
    const folder = dirname(file);
    const isTest = basename(folder) === '__tests__';
    const rule = layout.find((candidate) => candidate.folder.test(isTest ? dirname(folder) : folder));
    const names = isTest ? [testNamePattern] : (rule?.names ?? []);

    return bannedFolderPattern.test(folder) || !rule || !names.some((name) => name.test(basename(file)));
  });
}

function readSourceFiles() {
  const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src', 'app'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });

  return listed
    .trim()
    .split('\n')
    .filter((file) => existsSync(join(repoRoot, file)) && !file.startsWith('src/__mocks__/'));
}

function promisedExport(file) {
  if (file.startsWith('app/')) {
    return null;
  }
  const name = basename(file, extname(file));
  if (dirname(file) === 'src/store') {
    return `use${name[0].toUpperCase()}${name.slice(1)}`;
  }
  const isNamedAfterItsExport = file.endsWith('.tsx') || hookPattern.test(basename(file)) || isClassFile(file);
  return isNamedAfterItsExport ? name : null;
}

function isClassFile(file) {
  return file.startsWith('src/services/') && /^[A-Z]/.test(basename(file));
}

function exportsPromisedName(file, source) {
  const name = promisedExport(file);
  const kinds = isClassFile(file) ? '(abstract )?class|interface' : '(async )?function|const|class';
  return name === null || new RegExp(`export (${kinds}) ${name}\\b`).test(source);
}

function findStrayHooks(file, source) {
  const exportedHooks = [...source.matchAll(/export (?:async )?(?:function|const) (use[A-Z]\w*)/g)].map(
    ([, hook]) => hook,
  );
  return exportedHooks.filter((hook) => hook !== promisedExport(file));
}

function readSource(file) {
  return readFileSync(join(repoRoot, file), 'utf8');
}

const sourceFiles = readSourceFiles();
const codeFiles = sourceFiles.filter((file) => !file.includes('/__tests__/'));

describe('source layout', () => {
  test('every file sits where the architecture table puts its kind', () => {
    assert.deepEqual(findMisplacedFiles(sourceFiles), []);
  });

  test('every component, hook, store and class file exports what it is named after', () => {
    assert.deepEqual(
      codeFiles.filter((file) => !exportsPromisedName(file, readSource(file))),
      [],
    );
  });

  test('every hook is exported from the file named after it', () => {
    assert.deepEqual(
      codeFiles.filter((file) => findStrayHooks(file, readSource(file)).length > 0),
      [],
    );
  });

  test('every feature hook mounted at boot is named use<Thing>Lifecycle', () => {
    const boot = readFileSync(join(repoRoot, 'src/bootstrap/useAppInitialization.ts'), 'utf8');
    const mountedHooks = [...boot.matchAll(/from '\.\.\/features\/[A-Za-z]+\/hooks\/(\w+)'/g)].map(([, name]) => name);

    assert.ok(mountedHooks.length > 0, 'no feature hook found in useAppInitialization.ts');
    assert.deepEqual(
      mountedHooks.filter((name) => !name.endsWith('Lifecycle')),
      [],
    );
  });

  test('reports a file in the wrong folder or under the wrong kind of name', () => {
    const misplaced = [
      'app/gearSetup.tsx',
      'app/training.ts',
      'src/utils/format.ts',
      'src/features/helpers/format.ts',
      'src/services/common/format.ts',
      'src/services/ble/utils/format.ts',
      'src/features/training/useRide.ts',
      'src/features/training/navigation/route.ts',
      'src/features/training/components/rideGesture.ts',
      'src/features/training/screens/TrainingSummary.tsx',
      'src/services/hr/useHeartRate.ts',
      'src/store/hrSource.ts',
      'src/ui/components/__tests__/fixtures.ts',
    ];

    assert.deepEqual(findMisplacedFiles(misplaced), misplaced);
  });

  test('reports a class file without its class and a hook hidden in another file', () => {
    assert.equal(exportsPromisedName('src/services/ble/Adapter.ts', 'export function connect() {}'), false);
    assert.equal(exportsPromisedName('src/services/ble/Adapter.ts', 'export const Adapter = {}'), false);
    assert.deepEqual(findStrayHooks('src/services/hr/hrSource.ts', 'export function useHrSource() {}'), [
      'useHrSource',
    ]);
  });
});
