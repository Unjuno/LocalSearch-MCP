// Local project and identifier navigation inspired by the architecture in
// RustXNG v1.7.0 (src/engines/doc_catalog.rs). Independently implemented.
// Only fixed routes below can generate a result. No query text goes into
// the URL, no provider requests, document bodies, answer strings or state.
// These labels are navigational metadata. Fetch the source before citing it.
type Doc = {
  project: string;
  title: string;
  source: string;
  language: "ja" | "en";
  weight: number;
};

const jp = /[ぁ-ヿ一-龥]/;
const fold = (s: string) =>
  " " +
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9+#-]+/g, " ")
    .trim() +
  " ";
const words = (s: string) => s.trim().split(/\s+/);
const python = `
abc argparse array ast asyncio atexit base64 binascii bisect builtins bz2 calendar
cmath cmd code codecs collections colorsys compileall configparser
contextlib contextvars copy csv ctypes curses dataclasses datetime decimal difflib
dis doctest email enum errno exceptions faulthandler fcntl filecmp fileinput fnmatch
fractions ftplib functools gc getopt getpass gettext glob graphlib gzip hashlib heapq
hmac html http importlib inspect io ipaddress itertools json keyword linecache locale
logging lzma marshal math mimetypes mmap multiprocessing numbers operator os pathlib
pickle pickletools pkgutil platform plistlib poplib pprint profile pty pwd queue
quopri random re readline reprlib resource runpy sched secrets select selectors shelve
shlex shutil signal site smtplib socket socketserver sqlite3 ssl stat statistics
string struct subprocess sys sysconfig tarfile tempfile textwrap threading time timeit
tkinter token tokenize tomllib traceback tracemalloc types typing unicodedata unittest
urllib uuid venv warnings weakref xml zipapp zipfile zipimport zlib zoneinfo
collections.abc concurrent.futures http.client http.server os.path urllib.request
urllib.parse unittest.mock xml.etree.elementtree
`;
const pythonAliases: Record<string, string> = {
  argparse: "ArgumentParser|command line arguments|コマンドライン引数",
  asyncio: "async await|非同期処理|非同期入出力",
  collections: "defaultdict|namedtuple|deque|Counter",
  contextlib: "contextmanager|コンテキストマネージャ",
  csv: "DictReader|DictWriter",
  dataclasses: "dataclass|データクラス",
  datetime: "timedelta|strftime|strptime|日付と時刻",
  decimal: "十進数",
  functools: "lru_cache|singledispatch",
  glob: "ワイルドカード",
  heapq: "優先度付きキュー",
  itertools: "combinations|permutations",
  logging: "ログ出力",
  multiprocessing: "マルチプロセス",
  pathlib: "ファイルパス|パス操作",
  pickle: "直列化",
  re: "regex|regular expression|正規表現",
  sqlite3: "sqlite",
  subprocess: "外部コマンド|サブプロセス",
  tempfile: "一時ファイル",
  threading: "スレッド",
  typing: "type hints|型ヒント|型注釈",
  unittest: "単体テスト",
  venv: "virtual environment|仮想環境",
  zipfile: "zip archive",
};
const git = `
add am apply archive bisect blame branch bundle checkout cherry cherry-pick clean
clone commit config describe diff fetch format-patch fsck gc grep help init log
ls-files ls-remote merge mergetool mv notes pull push range-diff rebase reflog
remote reset restore revert rev-parse rm shortlog show sparse-checkout stash status
submodule switch tag worktree
`;
const gitAliases: Record<string, string> = {
  add: "ステージング",
  branch: "ブランチ",
  clone: "クローン",
  commit: "コミット",
  diff: "差分",
  fetch: "フェッチ",
  init: "リポジトリの初期化|リポジトリを初期化",
  log: "コミット履歴",
  merge: "マージ",
  pull: "プルする",
  push: "プッシュ",
  rebase: "リベース",
  revert: "コミットを打ち消",
  stash: "一時退避",
  submodule: "サブモジュール",
  tag: "タグ",
  worktree: "作業ツリー",
};
const jsMethods: Record<string, string> = {
  Array:
    "at concat copyWithin entries every fill filter find findIndex findLast findLastIndex flat flatMap forEach from includes indexOf isArray join keys lastIndexOf map of pop push reduce reduceRight reverse shift slice some sort splice toReversed toSorted toSpliced toString unshift values with",
  String:
    "at charAt charCodeAt codePointAt concat endsWith fromCharCode fromCodePoint includes indexOf lastIndexOf localeCompare match matchAll normalize padEnd padStart raw repeat replace replaceAll search slice split startsWith substring toLowerCase toUpperCase trim trimEnd trimStart",
  Object:
    "assign create defineProperties defineProperty entries freeze fromEntries getOwnPropertyDescriptor getOwnPropertyDescriptors getOwnPropertyNames getPrototypeOf hasOwn hasOwnProperty is keys setPrototypeOf values",
  Promise: "all allSettled any race reject resolve catch finally then",
  Map: "clear delete entries forEach get has keys set values",
  Set: "add clear delete entries forEach has keys values",
  Function: "apply bind call",
  Date: "now parse UTC toISOString getTime",
  JSON: "parse stringify",
  Math: "abs ceil floor max min pow random round sqrt trunc",
  Number: "isFinite isInteger isNaN isSafeInteger parseFloat parseInt toFixed toString",
  RegExp: "exec test",
};
const api = `
AbortController AbortSignal Blob BroadcastChannel Clipboard CustomEvent Document DOMParser
Element Event EventTarget File FileReader FormData Headers History HTMLCanvasElement
IntersectionObserver Location MessageChannel MutationObserver Navigator Node Notification
Performance ReadableStream Request ResizeObserver Response ServiceWorker Storage URL
URLSearchParams WebSocket Window Worker XMLHttpRequest
`;
const rust: Record<string, string> = {
  "vec/struct.Vec": "vector|可変長配列",
  "string/struct.String": "文字列",
  "option/enum.Option": "optional",
  "result/enum.Result": "エラー処理",
  "collections/struct.HashMap": "ハッシュマップ",
  "collections/struct.HashSet": "ハッシュ集合",
  "collections/struct.BTreeMap": "",
  "collections/struct.BTreeSet": "",
  "collections/struct.VecDeque": "",
  "collections/struct.BinaryHeap": "",
  "boxed/struct.Box": "",
  "rc/struct.Rc": "",
  "sync/struct.Arc": "",
  "sync/struct.Mutex": "",
  "sync/struct.RwLock": "",
  "cell/struct.RefCell": "",
  "path/struct.Path": "",
  "path/struct.PathBuf": "",
  "io/trait.Read": "",
  "io/trait.Write": "",
  "io/struct.BufReader": "",
  "fs/struct.File": "",
  "iter/trait.Iterator": "イテレータ",
  "iter/trait.IntoIterator": "",
  "future/trait.Future": "",
  "convert/trait.TryFrom": "",
  "marker/trait.Send": "",
  "marker/trait.Sync": "",
  "ops/trait.Deref": "",
  "ops/trait.Drop": "",
  "fmt/trait.Display": "",
  "fmt/trait.Debug": "",
  "clone/trait.Clone": "",
  "default/trait.Default": "",
  "str/trait.FromStr": "",
  "time/struct.Duration": "",
  "time/struct.Instant": "",
  "net/struct.TcpStream": "",
  "net/struct.TcpListener": "",
  "thread/fn.spawn": "",
  "fs/fn.read_to_string": "",
  "fs/fn.read": "",
  "fs/fn.write": "",
};
const go = `
archive/tar archive/zip bufio bytes cmp compress/gzip context database/sql embed
encoding/base64 encoding/binary encoding/csv encoding/hex encoding/json encoding/xml
errors flag fmt html html/template image io io/fs log log/slog maps math math/big
math/rand mime net net/http net/http/httptest net/url os os/exec path path/filepath
reflect regexp runtime slices sort strconv strings sync sync/atomic testing text/template
time unicode unicode/utf8 unsafe
`;
const node = `
assert async_hooks buffer child_process cluster console crypto dgram diagnostics_channel
dns domain events fs http http2 https module net os path perf_hooks process querystring
readline repl stream string_decoder test timers tls tty url util v8 vm wasi webcrypto
worker_threads zlib
`;
const pg = `
alter-table analyze begin commit copy create-database create-index create-table
create-view delete drop-table explain grant insert merge revoke rollback select
truncate update vacuum
`;
const hooks = `useCallback useContext useDebugValue useDeferredValue useEffect useId
useImperativeHandle useInsertionEffect useLayoutEffect useMemo useReducer useRef
useState useSyncExternalStore useTransition memo lazy createContext forwardRef
createElement cloneElement Suspense Fragment StrictMode`;
const docs =
  /\b(?:api|docs?|documentation|manual|official|tutorial|reference|guide|book|handbook|library|standard|package|examples?|syntax|usage|command|methods?|functions?)\b|公式|ドキュメント|文書|リファレンス|ライブラリ|入門|使い方|使う|書き方|チュートリアル|解説|関数|構文|コマンド|メソッド|日本語/;

// Project names and method names are separate matching units. This avoids
// inviting a result from a common language word outside a technical context.
export function docCandidates(query: string): Doc[] {
  if (!query || query.length > 180 || /[\u0000-\u001f]/.test(query)) return [];
  const raw = query.normalize("NFKC").trim().toLowerCase();
  if (
    /\b(?:site|filetype):|https?:\/\/|\b(?:news|vulnerabilit\w*|changelog|release notes|stock price)\b|ニュース|最新情報|新着|脆弱性|リリースノート/.test(
      raw,
    )
  )
    return [];
  const text = fold(raw);
  const ja = (jp.test(raw) || /\bjapanese\b/.test(raw)) && !/英語|\benglish\b/.test(raw);
  const help = docs.test(raw);
  const has = (s: string) =>
    s.split("|").some((x) => x.length > 0 && (jp.test(x) ? raw.includes(x) : text.includes(fold(x))));
  const out: Doc[] = [];
  function add(brand: string, hostAndPath: string, label: string, weight = 0.94) {
    const localized = /[@~^%]/.test(hostAndPath);
    const site =
      "https://" +
      hostAndPath
        .replace("@", ja ? "ja/" : "")
        .replace("~", ja ? "ja/" : "en-US/")
        .replace("^", ja ? "ja." : "")
        .replace("%", ja ? "ja/" : "en/");
    const display = brand + " · " + label;
    out.push({
      title: display,
      source: site,
      project: brand,
      weight,
      language: localized && ja ? "ja" : "en",
    });
  }
  const isPython = has("python|python3|パイソン");
  const pythonDocs = "docs.python.org/@3/";
  if (
    isPython ||
    /\b(?:asyncio|argparse|pathlib|itertools|functools|dataclasses|subprocess|unittest|urllib|tkinter|venv|tomllib|shutil)\b/.test(
      raw,
    )
  ) {
    for (const mod of words(python)) {
      const named = has(mod);
      const known =
        /^(?:asyncio|argparse|pathlib|itertools|functools|dataclasses|subprocess|unittest|urllib|tkinter|venv|tomllib|shutil)/.test(
          mod,
        );
      if (!isPython && !known) continue;
      if (!named && !has(pythonAliases[mod] ?? "")) continue;
      const depth = mod.includes(".");

      add(
        "Python",
        pythonDocs + "library/" + mod + ".html",
        mod + " module",
        depth ? 0.98 : named ? 0.94 : 0.87,
      );
    }
    if (isPython) {
      const sections = {
        "library/functions.html": "builtins|built in functions|組み込み関数|組込み関数",
        "library/stdtypes.html": "dict|str|list|tuple|set|built in types|辞書型|リスト型|文字列型",
        "library/exceptions.html": "exceptions|例外",
        "library/index.html": "standard library|標準ライブラリ",
        "tutorial/index.html": "tutorial|入門|チュートリアル",
        "reference/index.html": "language reference|言語リファレンス",
        "reference/datamodel.html": "data model|データモデル",
        "reference/expressions.html": "expressions|式の評価",
        "reference/compound_stmts.html": "compound statements|複合文",
        "howto/regex.html": "regex tutorial|正規表現入門",
      };
      for (const [page, tags] of Object.entries(sections))
        if (has(tags)) add("Python", pythonDocs + page, tags.split("|")[0], 0.86);
    }
  }
  if (has("git|ギット") || /\bgit-/.test(raw)) {
    for (const cmd of words(git)) {
      if (cmd === "am" && !/\bgit[- ]am\b/.test(raw)) continue;
      if (has(cmd + "|git-" + cmd) || has(gitAliases[cmd] ?? ""))
        add(
          "Git",
          "git-scm.com/docs/git-" + cmd,
          "git " + cmd,
          has("git " + cmd + "|git-" + cmd) ? 0.98 : 0.9,
        );
    }
  }

  const rustDocs = "doc.rust-lang.org/";
  const isRust = has("rust|rustlang|rust言語") || /\bstd::/.test(raw);
  if (isRust) {
    for (const [path, aliases] of Object.entries(rust)) {
      const [mod, kind] = path.split("/");
      const id = kind.split(".")[1];
      const scoped = has(mod + "::" + id);
      if (!scoped && !has(id) && !has(aliases)) continue;
      if (!scoped && /^(?:read|write)$/.test(id)) continue;
      add("Rust", rustDocs + "std/" + path + ".html", "std::" + mod + "::" + id, scoped ? 0.98 : 0.9);
    }
    for (const mod of words(
      "alloc any borrow cell cmp collections convert default env error ffi fmt fs future hash io iter mem net num ops option path pin process rc result slice str string sync thread time vec",
    )) {
      if (has(mod)) add("Rust", rustDocs + "std/" + mod + "/", "std::" + mod, 0.73);
    }
    const chapters = {
      "ch03-01-variables-and-mutability": "mutability|変数",
      "ch04-01-what-is-ownership": "ownership|所有権",
      "ch04-02-references-and-borrowing": "borrowing|借用",
      "ch04-03-slices": "slices|スライス",
      "ch05-01-defining-structs": "structs|構造体",
      "ch06-01-defining-an-enum": "enums|列挙型",
      "ch06-02-match": "match|パターンマッチ",
      "ch08-01-vectors": "vectors|ベクタ",
      "ch10-01-syntax": "generics|ジェネリクス",
      "ch10-02-traits": "trait|traits|トレイト",
      "ch10-03-lifetime-syntax": "lifetime|lifetimes|ライフタイム",
      "ch13-01-closures": "closures|クロージャ",
      "ch13-02-iterators": "iterators|イテレータ",
    };
    for (const [page, aliases] of Object.entries(chapters))
      if (has(aliases)) add("Rust", rustDocs + "book/" + page + ".html", "Book · " + aliases.split("|")[0]);
    if (has("standard library|標準ライブラリ")) add("Rust", rustDocs + "std/", "std", 0.8);
    if (has("book|入門")) add("Rust", rustDocs + "book/", "Book", 0.75);
    if (has("reference|リファレンス")) add("Rust", rustDocs + "reference/", "Reference", 0.68);
  }
  if (has("golang|go言語|go programming|go language") || /\bGo\b/.test(query) || (has("go") && help)) {
    for (const path of words(go))
      if (has(path)) add("Go", "pkg.go.dev/" + path, path + " package", path.includes("/") ? 0.97 : 0.88);
  }
  if (has("node.js|nodejs|ノードジェイエス") || /\bnode:/.test(raw)) {
    for (const mod of words(node))
      if (has(mod)) add("Node.js", "nodejs.org/api/" + mod + ".html", "node:" + mod);
  }
  if (has("postgresql|postgres|ポストグレス")) {
    for (const cmd of words(pg)) {
      const statement = cmd.replace("-", " ");
      if (has(statement))
        add(
          "PostgreSQL",
          "www.postgresql.org/docs/current/sql-" + cmd.replace("-", "") + ".html",
          "SQL " + statement.toUpperCase(),
        );
    }
  }
  const mdn = "developer.mozilla.org/~docs/Web/";
  const js =
    has("javascript|mdn|ecmascript|ジャバスクリプト") ||
    (has("js") && !has("node.js|vue.js|next.js|express.js"));
  const objectBase = mdn + "JavaScript/Reference/Global_Objects/";
  const members = text.replaceAll(" prototype ", " ");
  for (const [obj, methods] of Object.entries(jsMethods)) {
    const object = has(obj);
    const array = obj === "Array" && raw.includes("配列");
    if (!object && !array) continue;
    const isMember = raw.includes(obj.toLowerCase() + ".");
    if (!js && !isMember) continue;
    const base = objectBase + obj;
    let found = false;
    for (const name of words(methods)) {
      const adjacent = members.includes(fold(obj + "." + name));
      if (!adjacent && (!js || !has(name) || /^(?:is|of|in|from|with|at|any|all|then|set)$/.test(name)))
        continue;
      add("JavaScript", base + "/" + name, obj + "." + name + "()", adjacent ? 0.98 : 0.9);
      found = true;
    }
    if (!found && js && !isMember && !raw.includes("." + obj.toLowerCase()))
      add("JavaScript", base, obj, 0.79);
  }
  if (
    js ||
    has("web api|dom") ||
    /\b(?:abortcontroller|intersectionobserver|mutationobserver|resizeobserver|urlsearchparams|xmlhttprequest|websocket|eventtarget)\b/.test(
      raw,
    )
  ) {
    for (const name of words(api)) if (has(name)) add("MDN", mdn + "API/" + name, name, 0.87);
    const pages = {
      "API/Fetch_API": "fetch api|フェッチ api",
      "API/Fetch_API/Using_Fetch": "using fetch|fetch 使い方|fetchの使い方",
      "API/Window/fetch": "fetch",
      "API/Window/setTimeout": "setTimeout",
      "API/Window/setInterval": "setInterval",
      "API/Window/localStorage": "localStorage",
      "API/EventTarget/addEventListener": "addEventListener",
      "API/Document/querySelector": "querySelector",
      "API/Document/getElementById": "getElementById",
      "API/Element/querySelectorAll": "element.querySelectorAll",
      "JavaScript/Reference/Operators/await": "await",
      "JavaScript/Reference/Operators/Optional_chaining": "optional chaining|オプショナルチェーン",
      "JavaScript/Reference/Statements/async_function": "async function|非同期関数",
      "JavaScript/Reference/Statements/import": "import",
      "JavaScript/Reference/Operators/Spread_syntax": "spread syntax|スプレッド構文",
      "HTTP/Guides/CORS": "cors|オリジン間リソース共有",
    };
    for (const [page, keys] of Object.entries(pages)) {
      if (has(keys)) add("MDN", mdn + page, keys.split("|")[0], page.endsWith("/fetch") ? 0.83 : 0.93);
    }
  }
  if (has("css|mdn")) {
    for (const property of words(
      "align-items animation aspect-ratio background background-color border border-radius box-sizing color cursor display filter flex flex-direction font-family font-size gap grid grid-template-columns height justify-content line-height margin max-width object-fit opacity overflow padding position text-align transform transition width z-index",
    ))
      if (has(property)) add("MDN", mdn + "CSS/Reference/Properties/" + property, "CSS " + property);
  }
  if (has("react|reactjs|リアクト") || /\buse[A-Z][a-zA-Z]+\b/.test(query)) {
    for (const hook of words(hooks))
      if (has(hook)) add("React", "^react.dev/reference/react/" + hook, hook, 0.97);
  }
  if (has("docker|ドッカー")) {
    for (const cmd of words("exec inspect logs ls port prune rm run start stop"))
      if (has("docker container " + cmd) || has("docker " + cmd))
        add("Docker", "docs.docker.com/reference/cli/docker/container/" + cmd + "/", "container " + cmd);
    if (has("dockerfile")) add("Docker", "docs.docker.com/reference/dockerfile/", "Dockerfile");
    if (has("compose")) add("Docker", "docs.docker.com/compose/", "Compose");
  }
  if (has("kubernetes|k8s|クバネティス")) {
    const topics = {
      "workloads/pods": "pod|pods",
      "workloads/controllers/deployment": "deployment|deployments",
      "workloads/controllers/statefulset": "statefulset",
      "workloads/controllers/daemonset": "daemonset",
      "services-networking/service": "service|services|サービス",
      "services-networking/ingress": "ingress",
      "storage/volumes": "volume|volumes|ボリューム",
      "configuration/configmap": "configmap",
      "configuration/secret": "secret|secrets|シークレット",
      "overview/working-with-objects/namespaces": "namespace|namespaces|名前空間",
      "architecture/nodes": "nodes|node|ノード",
    };
    for (const [page, tags] of Object.entries(topics))
      if (has(tags)) add("Kubernetes", "kubernetes.io/@docs/concepts/" + page + "/", tags.split("|")[0]);
  }
  if (has("typescript|タイプスクリプト")) {
    const sections = {
      "everyday-types": "everyday types|type alias|型エイリアス",
      narrowing: "narrowing|型の絞り込み",
      functions: "functions|関数",
      objects: "object types|オブジェクト型",
      classes: "classes|クラス",
      generics: "generic|generics|ジェネリクス",
      "keyof-types": "keyof",
      "typeof-types": "typeof",
      "conditional-types": "conditional types|条件型",
      "mapped-types": "mapped types",
      "template-literal-types": "template literal types",
    };
    for (const [page, tags] of Object.entries(sections))
      if (has(tags))
        add("TypeScript", "www.typescriptlang.org/docs/handbook/2/" + page + ".html", tags.split("|")[0]);
    if (has("utility types|ユーティリティ型"))
      add("TypeScript", "www.typescriptlang.org/docs/handbook/utility-types.html", "Utility types");
  }
  if (has("pandas|numpy|np|pd") && /\b(?:pandas|numpy)\b|\b(?:np|pd)\./.test(raw)) {
    if (has("numpy|np")) {
      for (const symbol of words(
        "array asarray ndarray empty ones zeros arange linspace reshape concatenate stack where mean median std sum max min sort argsort unique full eye dot matmul load save",
      ))
        if (has("numpy " + symbol + "|np " + symbol))
          add(
            "NumPy",
            "numpy.org/doc/stable/reference/generated/numpy." + symbol + ".html",
            "numpy." + symbol,
          );
    }
    if (has("pandas|pd")) {
      for (const symbol of words(
        "DataFrame Series Index read_csv read_json read_excel read_parquet read_sql concat merge merge_asof pivot_table crosstab to_datetime date_range isna notna",
      ))
        if (has(symbol))
          add(
            "pandas",
            "pandas.pydata.org/docs/reference/api/pandas." + symbol + ".html",
            "pandas." + symbol,
          );
    }
  }
  // Portal pages only answer short navigation requests. They should not
  // supersede an identifier match or a version-specific request.
  if (!out.length && help && !/\d|[?？]|\b(?:who|what|when|why|how)\b/.test(raw)) {
    const residue = raw
      .replace(
        /\b(?:api|docs?|documentation|manual|official|reference|site|website|guide|portal|the|show|find|please|me|for|where|is|language|japanese)\b/g,
        "",
      )
      .replace(
        /の|公式|日本語版?|ドキュメント|マニュアル|リファレンス|サイト|使い方|入門|を探す|ガイド|文書|\s+/g,
        "",
      );
    for (const [name, path] of portals) {
      if (!name.split("|").some((x) => x.toLowerCase().replaceAll(" ", "") === residue)) continue;
      add(name.split("|")[0], path, "Documentation", 0.81);
    }
  }
  // Mixed-script project requests often add a local-language topic after the
  // product. Offer one low-priority documentation index for further discovery.
  // Avoid broad English words and unrelated concepts on this fallback path.
  if (!out.length && ja && help && !/比較|違い|価格|障害|料金|代替|口コミ|転職|ゲーム|求人|脆弱性/.test(raw)) {
    const matches = portals.filter(([names]) => names.split("|").some(x =>
      !/^(?:Go|Bun|Swift|Java|Spark|Requests|pip|Rust|Express)$/i.test(x) && has(x)));
    const [project, path] = matches.sort(([a],[b]) => b.split("|")[0].length-a.split("|")[0].length)[0] ?? [];
    if (project) add(project.split("|")[0], path, "Documentation", 0.46);
  }
  // Localized and canonical editions remain separate sources. Prefer the
  // requested language and never synthesize a translation of a passage.
  if (ja && !/日本語のみ|日本語限定/.test(raw) && out[0]?.language === "ja") {
    const first = out[0];
    const alternate = first.source
      .replace(/^https:\/\/ja\./, "https://")
      .replace("developer.mozilla.org/ja/", "developer.mozilla.org/en-US/")
      .replace("docs.python.org/ja/", "docs.python.org/")
      .replace("kubernetes.io/ja/", "kubernetes.io/");
    if (alternate !== first.source && !out.some(x => x.source === alternate)) {
      out.push({...first, language: "en", source: alternate, weight: 0.55});
    }
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 3);
}

const portals: [string, string][] = [
  ["Python|Python3|パイソン", "docs.python.org/@3/"],
  ["Git|ギット", "git-scm.com/docs"],
  ["Rust", "doc.rust-lang.org/"],
  ["Docker|ドッカー", "docs.docker.com/"],
  ["Kubernetes|k8s", "kubernetes.io/@docs/"],
  ["JavaScript|JS", "developer.mozilla.org/~docs/Web/JavaScript"],
  ["MDN", "developer.mozilla.org/~"],
  ["HTML", "developer.mozilla.org/~docs/Web/HTML"],
  ["CSS", "developer.mozilla.org/~docs/Web/CSS"],
  ["Web API", "developer.mozilla.org/~docs/Web/API"],
  ["Linux kernel", "docs.kernel.org/"],
  ["Ubuntu", "documentation.ubuntu.com/"],
  ["Debian", "www.debian.org/doc/"],
  ["Visual Studio Code|VSCode", "code.visualstudio.com/docs"],
  ["PowerShell", "learn.microsoft.com/en-us/powershell/"],
  ["Azure", "learn.microsoft.com/en-us/azure/"],
  ["Android", "developer.android.com/docs"],
  ["Firebase", "firebase.google.com/docs"],
  ["Vercel", "vercel.com/docs"],
  ["SQLite", "sqlite.org/docs.html"],
  ["Supabase", "supabase.com/docs"],
  ["Stripe", "docs.stripe.com/"],
  ["OpenCV", "docs.opencv.org/"],
  ["Figma", "help.figma.com/"],
  ["Blender", "docs.blender.org/manual/%latest/"],
  ["Godot", "docs.godotengine.org/%stable/"],
  ["Shopify", "shopify.dev/docs"],
  ["WordPress", "developer.wordpress.org/"],
  ["Tauri", "v2.tauri.app/"],
  ["Electron", "www.electronjs.org/docs/latest/"],
  ["Spring Boot", "docs.spring.io/spring-boot/"],
  ["Maven", "maven.apache.org/guides/"],
  ["TypeScript", "www.typescriptlang.org/docs/"],
  ["React|ReactJS|リアクト", "^react.dev/"],
  ["React Native", "reactnative.dev/docs/getting-started"],
  ["Node.js|NodeJS", "nodejs.org/api/"],
  ["Deno", "docs.deno.com/"],
  ["Bun", "bun.com/docs"],
  ["npm", "docs.npmjs.com/"],
  ["pnpm", "pnpm.io/@installation"],
  ["Next.js|NextJS", "nextjs.org/docs"],
  ["Nuxt", "nuxt.com/docs"],
  ["Angular", "angular.dev/"],
  ["Vue|Vue.js|VueJS", "^vuejs.org/guide/introduction.html"],
  ["Svelte", "svelte.dev/docs/svelte/overview"],
  ["Vite", "^vite.dev/guide/"],
  ["Tailwind CSS|Tailwind", "tailwindcss.com/docs/installation"],
  ["Express|Express.js", "expressjs.com/%"],
  ["Redux", "redux.js.org/"],
  ["Django", "docs.djangoproject.com/%stable/"],
  ["FastAPI", "fastapi.tiangolo.com/@"],
  ["Flask", "flask.palletsprojects.com/en/stable/"],
  ["Pydantic", "docs.pydantic.dev/latest/"],
  ["pip", "pip.pypa.io/en/stable/"],
  ["Requests", "requests.readthedocs.io/en/latest/"],
  ["pytest", "docs.pytest.org/en/stable/"],
  ["PyTorch", "docs.pytorch.org/docs/stable/index.html"],
  ["NumPy", "numpy.org/doc/stable/"],
  ["pandas", "pandas.pydata.org/docs/"],
  ["SciPy", "docs.scipy.org/doc/scipy/"],
  ["scikit-learn", "scikit-learn.org/stable/"],
  ["Matplotlib", "matplotlib.org/stable/"],
  ["Jupyter", "docs.jupyter.org/en/latest/"],
  ["Polars", "docs.pola.rs/"],
  ["TensorFlow", "www.tensorflow.org/api_docs"],
  ["Hugging Face", "huggingface.co/docs"],
  ["Cargo", "doc.rust-lang.org/cargo/"],
  ["Tokio", "docs.rs/tokio/latest/tokio/"],
  ["Serde", "serde.rs/"],
  ["Go|Golang|Go言語", "go.dev/doc/"],
  ["Kotlin", "kotlinlang.org/docs/home.html"],
  ["Swift", "www.swift.org/documentation/"],
  ["Java", "docs.oracle.com/en/java/"],
  ["Gradle", "docs.gradle.org/current/userguide/userguide.html"],
  ["Dart", "dart.dev/"],
  ["Flutter", "docs.flutter.dev/"],
  ["PHP", "www.php.net/manual/%"],
  ["Ruby", "www.ruby-lang.org/%documentation/"],
  ["Ruby on Rails|Rails", "guides.rubyonrails.org/"],
  ["Laravel", "laravel.com/docs"],
  ["Elixir", "hexdocs.pm/elixir/"],
  ["Julia", "docs.julialang.org/en/v1/"],
  ["Redis", "redis.io/docs/latest/"],
  ["MongoDB", "www.mongodb.com/docs/"],
  ["MySQL", "dev.mysql.com/doc/"],
  ["MariaDB", "mariadb.com/docs/"],
  ["Postgres|PostgreSQL", "www.postgresql.org/docs/current/"],
  ["DuckDB", "duckdb.org/docs/stable/"],
  ["Elasticsearch", "www.elastic.co/docs/"],
  ["GraphQL", "graphql.org/learn/"],
  ["Nginx", "nginx.org/en/docs/"],
  ["Terraform", "developer.hashicorp.com/terraform/docs"],
  ["Ansible", "docs.ansible.com/"],
  ["Helm", "helm.sh/docs/"],
  ["Apache Kafka|Kafka", "kafka.apache.org/documentation/"],
  ["Apache Spark|Spark", "spark.apache.org/docs/latest/"],
  ["AWS", "docs.aws.amazon.com/@"],
  ["Google Cloud|GCP", "cloud.google.com/docs"],
  ["GitHub", "docs.github.com/%"],
  ["GitHub Actions", "docs.github.com/%actions"],
  ["GitLab", "docs.gitlab.com/"],
  ["Cloudflare Workers", "developers.cloudflare.com/workers/"],
  ["Cloudflare", "developers.cloudflare.com/"],
  ["OpenAI", "platform.openai.com/docs/"],
  ["Model Context Protocol|MCP", "modelcontextprotocol.io/"],
];
