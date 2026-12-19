import { fileURLToPath } from 'node:url';
import { build } from './lib/build-lib.mjs';
import { isMain } from './lib/is-main.mjs';

if (isMain(import.meta.url)) {
  try {
    build(fileURLToPath(new URL('../', import.meta.url)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
