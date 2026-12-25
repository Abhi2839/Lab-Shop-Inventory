const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const useExternalMongo = Boolean(process.env.MONGODB_URI);
const serverPort = Number(process.env.PORT) || 5000;

const serverEnv = {
  ...process.env,
  PORT: String(serverPort),
  ...(useExternalMongo ? {} : { USE_IN_MEMORY_DB: 'true', SEED_DEMO: 'true' }),
};

const server = spawn(process.execPath, ['server.js'], {
  cwd: path.join(rootDir, 'server'),
  env: serverEnv,
  stdio: 'inherit',
});

const viteBin = path.join(rootDir, 'client', 'node_modules', 'vite', 'bin', 'vite.js');
const client = spawn(process.execPath, [viteBin], {
  cwd: path.join(rootDir, 'client'),
  env: {
    ...process.env,
    VITE_API_PROXY: `http://localhost:${serverPort}`,
  },
  stdio: 'inherit',
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (!server.killed) server.kill('SIGINT');
  if (!client.killed) client.kill('SIGINT');
  process.exit(code);
}

server.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`Backend server exited with code ${code ?? 0}`);
    shutdown(code ?? 1);
  }
});

client.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`Frontend dev server exited with code ${code ?? 0}`);
    shutdown(code ?? 1);
  }
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
