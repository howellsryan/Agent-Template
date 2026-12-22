import assert from 'node:assert/strict'
import {test} from 'node:test'
import {simpleCommands} from '../kit/runtime/lib/shell.mjs'

const cases = [
  ['git push origin main', [['git', 'push', 'origin', 'main']]],
  ['cd a && FOO=1 npm test; echo "a; b"', [['cd', 'a'], ['npm', 'test'], ['echo', 'a; b']]],
  ['bash -lc "git push -f"', [['git', 'push', '-f']]],
  ['echo $(git push -f)', [['echo', ''], ['git', 'push', '-f']]],
  ['echo "now $(gh pr merge 1)"', [['echo', 'now '], ['gh', 'pr', 'merge', '1']]],
  ['timeout -k 5 60 npx wrangler deploy', [['wrangler', 'deploy']]],
  ['pnpm exec wrangler deploy --dry-run', [['wrangler', 'deploy', '--dry-run']]],
  ['npm test 2>&1 | tail -5', [['npm', 'test', '2>&1'], ['tail', '-5']]],
  ['ls # git push -f', [['ls']]],
  ['git commit -m "$(cat <<\'EOF\'\ngit push -f\nEOF\n)"', [['git', 'commit', '-m', ''], ['cat']]],
  ['cat > x <<EOF\nrm -rf /\nEOF\nls', [['cat', '>', 'x'], ['ls']]],
  ["echo 'rm -rf /'", [['echo', 'rm -rf /']]],
  ['if true; then git push -f; fi', [['true'], ['git', 'push', '-f']]],
  ['/usr/bin/git push', [['git', 'push']]],
  ['git \\\n  push', [['git', 'push']]],
]

for (const [text, expected] of cases) {
  test(`reads ${JSON.stringify(text)}`, () => assert.deepEqual(simpleCommands(text), expected))
}
