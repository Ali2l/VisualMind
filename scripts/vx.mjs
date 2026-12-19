import { isMain } from './lib/is-main.mjs';

function run() {
  if (Number(process.versions.node.split('.')[0]) < 20) {
    console.error('vx requires Node.js 20 or newer.');
    process.exitCode = 1;
    return;
  }
  import('./lib/main.mjs').then(({ main }) => main(process.argv.slice(2))).catch(error => {
    const message = error.message.replace(/[\r\n]+/g, ' ');
    console.error('E000 internal: ' + message);
    if (process.env.VX_DEBUG === '1') console.error(error.stack);
    if (process.argv.slice(2).includes('--json')) {
      console.log(JSON.stringify({ ok: false, error: { code: 'E000', message, hint: null } }));
    }
    process.exitCode = 1;
  });
}

if (isMain(import.meta.url)) run();
