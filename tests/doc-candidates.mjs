// Development-only checks for navigation and identifier resolution.
// No network, no page text, and no private or benchmark inputs.
import { strict as assert } from "node:assert";
import { docCandidates } from "../lib/doc-candidates.ts";
import { validateCatalog } from "../lib/catalog.ts";

const checks = [
  ["Pythonの型ヒント", "docs.python.org/ja/3/library/typing.html"],
  ["Python collections.abc", "docs.python.org/3/library/collections.abc.html"],
  ["pathlib.Path()", "docs.python.org/3/library/pathlib.html"],
  ["Pythonの正規表現 英語", "docs.python.org/3/library/re.html"],
  ["git cherry-pick", "git-scm.com/docs/git-cherry-pick"],
  ["Gitの差分", "git-scm.com/docs/git-diff"],
  ["std::collections::BTreeSet", "doc.rust-lang.org/std/collections/struct.BTreeSet.html"],
  ["Rust 借用", "doc.rust-lang.org/book/ch04-02-references-and-borrowing.html"],
  ["Go archive/zip", "pkg.go.dev/archive/zip"],
  ["Node.js child_process", "nodejs.org/api/child_process.html"],
  ["Postgres create database", "www.postgresql.org/docs/current/sql-createdatabase.html"],
  [
    "Array.prototype.flatMapの使い方",
    "developer.mozilla.org/ja/docs/Web/JavaScript/Reference/Global_Objects/Array/flatMap",
  ],
  ["CSS object-fit", "developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/object-fit"],
  ["useReducer 日本語", "ja.react.dev/reference/react/useReducer"],
  ["Docker container exec", "docs.docker.com/reference/cli/docker/container/exec/"],
  ["TypeScript 条件型", "www.typescriptlang.org/docs/handbook/2/conditional-types.html"],
  ["K8s configmap", "kubernetes.io/docs/concepts/configuration/configmap/"],
  ["pd.read_parquet", "pandas.pydata.org/docs/reference/api/pandas.read_parquet.html"],
  ["NumPy linspace", "numpy.org/doc/stable/reference/generated/numpy.linspace.html"],
  ["Flutter documentation", "docs.flutter.dev/"],
];
for (const [query, tail] of checks) {
  const rows = docCandidates(query);
  assert.equal(rows[0]?.source, "https://" + tail, query);
  assert.ok(rows.length <= 3);
  assert.deepEqual(docCandidates(query), rows);
  assert.ok(rows.every((x) => x.weight > 0 && x.weight <= 1 && !("snippet" in x)));
  validateCatalog(rows.map(({ source, title, language }) => ({ source, title, language })));
}
for (const q of [
  "",
  "Weather in spring",
  "map",
  "branch",
  "read",
  "set",
  "Python unicorn transport",
  "Array.prototype.doesNotExist",
  "MyGit log",
  "Rusty anchors",
  "Git news",
  "https://example.org/git/add",
  "z".repeat(190),
])
  assert.deepEqual(docCandidates(q), [], q);
console.log("PASS project and identifier navigation, locale, fixed URL boundary, unrelated requests");
