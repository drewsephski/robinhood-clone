// Keep emulator boot separate from the CLI's short Metro attach and reload
// windows. CLI 1.0.48 waits 120s for the port but allows 240s for AVD boot.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

const env = { ...process.env };
const port = env.PAPER_ANDROID_PORT ?? '8085';
const sdk =
  env.ANDROID_HOME ||
  env.ANDROID_SDK_ROOT ||
  join(homedir(), process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk');
if (existsSync(sdk)) {
  env.ANDROID_HOME = sdk;
  env.PATH = [join(sdk, 'platform-tools'), join(sdk, 'emulator'), env.PATH].join(delimiter);
}
env.AGENT_CLI_DETACH_TIMEOUT_MS ??= '360000';
env.AGENT_CLI_DEV_APP_WAIT_MS ??= '240000';
env.npm_config_prefer_offline = 'true';
function expo(...args) {
  const check = spawnSync('npx', ['@expo/agent-cli', ...args], {
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (check.error) throw check.error;
  if (check.status !== 0) process.exit(check.status ?? 1);
}
const args = process.argv.slice(2);
if (!args.includes('--reuse'))
  expo('dev', '--android', '--go', '--localhost', '--port', port, '--detach', '--wait-ready');
// A fresh process fetches the current bundle. A second reload while the
// debugger is attaching can invalidate the runtime target under test.
expo('runtime:stop', '--android', '--port', port, '--app-id', 'host.exp.exponent');
expo(
  'navigate',
  '/login',
  '--android',
  '--dev-server-url',
  'http://127.0.0.1:' + port,
  '--attach-timeout',
  '90s',
);
expo(
  'smoke',
  '--android',
  '--port',
  port,
  '--no-start',
  '--no-reload',
  '--timeout',
  '5m',
  ...args.filter((arg) => arg !== '--reuse'),
);
