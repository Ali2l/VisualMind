import { makeFixtureRepo, runFixtureCli } from '../../scripts/lib/fixture-repo.mjs';
import { isMain } from '../../scripts/lib/is-main.mjs';

export { makeFixtureRepo };

if (isMain(import.meta.url)) runFixtureCli();
