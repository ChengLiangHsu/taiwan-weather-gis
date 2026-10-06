import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

export function loadTS(path, mocks = {}) {
  const url = new URL(path, import.meta.url);
  const code = ts.transpileModule(readFileSync(url, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  const require = createRequire(url);
  vm.runInThisContext(`(function(module,exports,require){${code}\n})`, { filename: url.pathname })(module, module.exports, name => name in mocks ? mocks[name] : require(name));
  return module.exports;
}
