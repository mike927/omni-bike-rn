// Drives Metro without its TTY: `status` reports which checkout it serves; `reload` and `menu` send the
// broadcasts of Metro's `r` and `m` keys, only to a Metro this checkout started.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const port = process.env.RCT_METRO_PORT ?? '8081';
const broadcastsByCommand = { reload: 'reload', menu: 'devMenu' };

function readOutput(command, commandArgs) {
  try {
    return execFileSync(command, commandArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

export function parseCwd(lsofFields) {
  const cwdLine = lsofFields.split('\n').find((fieldLine) => fieldLine.startsWith('n'));

  return cwdLine ? cwdLine.slice(1) : null;
}

export function describeOwner(metroCwd, checkout) {
  if (!metroCwd) {
    return { servesThisCheckout: false, summary: `No Metro listens on :${port}.` };
  }

  if (realpathSync(metroCwd) === realpathSync(checkout)) {
    return { servesThisCheckout: true, summary: `Metro on :${port} serves this checkout.` };
  }

  return {
    servesThisCheckout: false,
    summary: `Metro on :${port} serves ${metroCwd}, not this checkout. Leave it running; start this checkout's own with npm start -- --port <free port> and set RCT_METRO_PORT to that port.`,
  };
}

function findMetroOwner() {
  const metroPid = readOutput('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']).split('\n')[0];
  const metroCwd = metroPid ? parseCwd(readOutput('lsof', ['-a', '-p', metroPid, '-d', 'cwd', '-Fn'])) : null;

  return describeOwner(metroCwd, readOutput('git', ['rev-parse', '--show-toplevel']) || process.cwd());
}

function sendBroadcast(method) {
  const socket = new WebSocket(`ws://localhost:${port}/message`);
  const timeout = setTimeout(() => {
    console.error(`Metro did not answer on :${port}`);
    process.exit(1);
  }, 3000);

  socket.addEventListener('open', () => {
    clearTimeout(timeout);
    socket.send(JSON.stringify({ version: 2, method }));
    process.stdout.write(`Sent ${method} to apps connected to Metro on :${port}\n`);
    socket.close();
  });

  socket.addEventListener('error', () => {
    clearTimeout(timeout);
    console.error(`Metro is not reachable on :${port}`);
    process.exit(1);
  });
}

function main() {
  const command = process.argv[2];
  const owner = findMetroOwner();

  if (command === 'status') {
    process.stdout.write(`${owner.summary}\n`);
    process.exit(owner.servesThisCheckout ? 0 : 1);
  }

  const broadcast = broadcastsByCommand[command];

  if (!broadcast) {
    console.error(`Usage: node scripts/metro.mjs <status|${Object.keys(broadcastsByCommand).join('|')}>`);
    process.exit(1);
  }

  if (!owner.servesThisCheckout) {
    console.error(owner.summary);
    process.exit(1);
  }

  sendBroadcast(broadcast);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
