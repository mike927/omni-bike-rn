// Runs the pre-PR reviewers (both by default) on this branch against origin/main and saves their reports.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const reviewers = ['fable', 'astra'];
const instructions =
  'Review this branch against origin/main. Apply REVIEW.md and the domain contracts in docs/domain-model.md. Do not edit files. Report findings most severe first, each with file:line, the defect, a concrete failure scenario and a fix, then a one-line verdict.';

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
        '--no-install',
        'codex',
        'exec',
        'review',
        '--base',
        'origin/main',
        '-m',
        'gpt-6.3-astra',
        '-c',
        'model_reasoning_effort="high"',
        '-c',
        'sandbox_mode="read-only"',
      ],
    };
  }

  if (reviewer === 'fable') {
    return {
      command: 'claude',
      commandArgs: [
        '-p',
        `/code-review high ${branch}`,
        '--append-system-prompt',
        instructions,
        '--model',
        'claude-fable-5-2',
        '--effort',
        'high',
        '--permission-mode',
        'dontAsk',
        '--tools',
        'Read,Grep,Glob,Agent,Bash',
        '--allowedTools',
        readOnlyClaudeTools.join(','),
        '--disallowedTools',
        writingGitFlags.join(','),
      ],
    };
  }

  return null;
}

export function topicSlug(branch) {
  return branch.split('/').at(-1);
}

function readGit(...gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8' }).trim();
}

function readWorkingState() {
  return { commit: readGit('rev-parse', 'HEAD'), changes: readGit('status', '--porcelain') };
}

function runReviewer(reviewer, branch) {
  const { command, commandArgs } = buildReviewCommand(reviewer, branch);

  return new Promise((resolve) => {
    const reviewProcess = spawn(command, commandArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    let report = '';
    let errorOutput = '';

    reviewProcess.stdout.setEncoding('utf8');
    reviewProcess.stderr.setEncoding('utf8');

    reviewProcess.stdout.on('data', (chunk) => {
      report += chunk;
    });
    reviewProcess.stderr.on('data', (chunk) => {
      errorOutput += chunk;
    });
    reviewProcess.on('error', (spawnError) => resolve({ reviewer, report: '', failure: spawnError.message }));
    reviewProcess.on('close', (exitCode) => {
      const failure = exitCode === 0 && report.trim() ? null : `exit ${exitCode}: ${errorOutput.trim().slice(-600)}`;

      resolve({ reviewer, report: report.trim(), failure });
    });
  });
}

async function main() {
  const requestedReviewers = process.argv[2] ? [process.argv[2]] : reviewers;

  if (!requestedReviewers.every((reviewer) => reviewers.includes(reviewer))) {
    console.error(`Usage: npm run review [-- ${reviewers.join('|')}]`);
    process.exit(1);
  }

  const branch = readGit('rev-parse', '--abbrev-ref', 'HEAD');
  const stateBefore = readWorkingState();

  if (stateBefore.changes) {
    console.error('Commit or discard every change first: a review covers one commit.');
    process.exit(1);
  }
  const reportDirectory = join('.scratch', topicSlug(branch), 'reviews');

  readGit('fetch', 'origin', 'main', '--quiet');
  mkdirSync(reportDirectory, { recursive: true });

  const reviewResults = await Promise.all(requestedReviewers.map((reviewer) => runReviewer(reviewer, branch)));
  const stateAfter = readWorkingState();
  const branchMoved = stateAfter.commit !== stateBefore.commit || stateAfter.changes !== '';
  const reviewedCommit = stateBefore.commit.slice(0, 7);

  for (const { reviewer, report, failure } of reviewResults) {
    if (failure) {
      console.error(`${reviewer} review failed (${failure})`);
      continue;
    }

    const reportPath = join(reportDirectory, `${reviewer}-${reviewedCommit}.md`);

    writeFileSync(reportPath, `${report}\n`);
    process.stdout.write(`${reviewer} reviewed ${branch} at ${reviewedCommit}: ${reportPath}\n`);
  }

  if (branchMoved) {
    console.error('The branch changed during the review: rerun it on the final commit.');
  }

  const anyFailed = reviewResults.some((reviewResult) => reviewResult.failure);

  process.exit(anyFailed || branchMoved ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
