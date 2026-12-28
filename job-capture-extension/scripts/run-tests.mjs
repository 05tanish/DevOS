import esbuild from 'esbuild';
import fs from 'fs-extra';
import path from 'path';
import { execFileSync } from 'child_process';

const testOutDir = path.resolve('.test-dist');
await fs.remove(testOutDir);
await fs.ensureDir(testOutDir);

const testFiles = fs
  .readdirSync(path.resolve('tests'))
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => path.resolve('tests', f));

if (testFiles.length === 0) {
  console.log('No extension test files found.');
  process.exit(0);
}

await esbuild.build({
  entryPoints: testFiles,
  bundle: true,
  outdir: testOutDir,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  outExtension: { '.js': '.mjs' },
});

const builtTests = fs
  .readdirSync(testOutDir)
  .filter((f) => f.endsWith('.mjs'))
  .map((f) => path.join(testOutDir, f));

execFileSync(process.execPath, ['--test', ...builtTests], { stdio: 'inherit' });
await fs.remove(testOutDir);
