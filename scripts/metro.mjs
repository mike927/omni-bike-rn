// Drives Metro without its TTY: `status` finds the Metro that serves this checkout; `reload` and `menu` send
// the broadcasts of Metro's `r` and `m` keys, only to that Metro.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const candidatePorts = process.env.RCT_METRO_PORT
  ? [process.env.RCT_METRO_PORT]
  : Array.from({ length: 10 }, (_, offset) => String(8081 + offset));
const broadcastsByCommand = { reload: 'reload', menu: 'devMenu' };

function resolveReal(path) {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

export function findOwnPort(projectRootsByPort, checkout) {
  const ownEntry = Object.entries(projectRootsByPort).find(
    ([, projectRoot]) => resolveReal(projectRoot) === resolveReal(checkout),
  );

  return ownEntry ? ownEntry[0] : null;
}

export function describeMetros(projectRootsByPort, checkout) {
  const ownPort = findOwnPort(projectRootsByPort, checkout);

  if (ownPort) {
    return { ownPort, summary: `Metro on :${ownPort} serves this checkout. Use RCT_METRO_PORT=${ownPort}.` };
  }

  const otherMetros = Object.entries(projectRootsByPort).map(([port, projectRoot]) => `:${port} serves ${projectRoot}`);
  const others = otherMetros.length ? ` (${otherMetros.join('; ')}; leave them running)` : '';

  return {
    ownPort: null,
    summary: `No Metro serves this checkout${others}. Start one with npm start -- --port <free port>.`,
  };
}

// Expo sends the project root through encodeURI, so a path with spaces arrives as %20.
export function decodeProjectRoot(header) {
  try {
    return header ? decodeURI(header) : null;
  } catch {
    return header;
  }
}

async function readProjectRoot(port) {
  try {
    const response = await fetch(`http://localhost:${port}/status`, { signal: AbortSignal.timeout(1000) });

    return decodeProjectRoot(response.headers.get('x-react-native-project-root'));
  } catch {
    return null;
  }
}

async function findMetros() {
  const projectRoots = await Promise.all(candidatePorts.map(readProjectRoot));

  return Object.fromEntries(
    candidatePorts.map((port, index) => [port, projectRoots[index]]).filter(([, projectRoot]) => projectRoot),
  );
}

function sendBroadcast(port, method) {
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

async function main() {
  const command = process.argv[2];
  const broadcast = broadcastsByCommand[command];

  if (command !== 'status' && !broadcast) {
    console.error(`Usage: node scripts/metro.mjs <status|${Object.keys(broadcastsByCommand).join('|')}>`);
    process.exit(1);
  }

  const checkout = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const metros = describeMetros(await findMetros(), checkout);

  if (command === 'status' || !metros.ownPort) {
    (metros.ownPort ? process.stdout : process.stderr).write(`${metros.summary}\n`);
    process.exit(metros.ownPort ? 0 : 1);
  }

  sendBroadcast(metros.ownPort, broadcast);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
