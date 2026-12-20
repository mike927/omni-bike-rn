// Runs one of the two pre-PR reviewers on this branch against origin/main and saves its report.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const instructions =
  'Review this branch against origin/main. Apply REVIEW.md and the domain contracts in docs/domain-model.md. Report findings most severe first, each with file:line, the defect, a concrete failure scenario and a fix, then a one-line verdict.';

const readOnlyClaudeTools = [
  'Read',
  'Grep',
  'Glob',
  'Agent',
  'Bash(git diff:*)',
  'Bash(git log:*)',
  'Bash(git show:*)',
  'Bash(git status:*)',
  'Bash(git merge-base:*)',
  'Bash(git rev-parse:*)',
];

const writingGitFlags = ['Bash(*--output*)', 'Bash(*--ext-diff*)', 'Bash(*--textconv*)', 'Bash(*-o *)'];

export function buildReviewCommand(reviewer, branch) {
  if (reviewer === 'astra') {
    return {
      command: 'npx',
      commandArgs: [
        '--yes',
        '@openai/codex@latest',
        'exec',
        'review',
        '--base',
        'origin/main',
        '-m',
        'gpt-6.3-astra',
        '-c',
        'model_reasoning_effort="high"',
      ],
    };
  }

  if (reviewer === 'fable') {
    return {
      command: 'claude',
      commandArgs: [
        '-p',
        `/code-review high ${branch}\n\n${instructions}`,
        '--model',
        'claude-fable-5-2',
        '--effort',
        'high',
        '--allowedTools',
        readOnlyClaudeTools.join(','),
        '--disallowedTools',
        writingGitFlags.join(','),
      ],
    };
  }

  return null;
}

function readGit(...gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8' }).trim();
}

function main() {
  const reviewer = process.argv[2];
  const branch = readGit('rev-parse', '--abbrev-ref', 'HEAD');
  const reviewedCommit = readGit('rev-parse', '--short', 'HEAD');
  const reportDirectory = join('logs', 'reviews');
  const reportPath = join(reportDirectory, `${branch.replaceAll('/', '-')}-${reviewer}-${reviewedCommit}.md`);
  const reviewCommand = buildReviewCommand(reviewer, branch);

  if (!reviewCommand) {
    console.error('Usage: node scripts/review.mjs <fable|astra>');
    process.exit(1);
  }

  readGit('fetch', 'origin', 'main', '--quiet');
  mkdirSync(reportDirectory, { recursive: true });

  const reviewRun = spawnSync(reviewCommand.command, reviewCommand.commandArgs, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });

  const report = reviewRun.stdout?.trim() ?? '';

  if (reviewRun.status !== 0 || !report) {
    console.error(
      `${reviewer} review failed (exit ${reviewRun.status ?? 'none'}, ${report.length} characters of report)`,
    );
    process.exit(1);
  }

  writeFileSync(reportPath, `${report}\n`);
  process.stdout.write(`${reviewer} reviewed ${branch} at ${reviewedCommit}: ${reportPath}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
