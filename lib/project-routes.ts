// Independent publisher navigation. Only literal, developer-selected routes
// are interpolated, never query text. Unverified URLs do not establish facts.
// The official indexes for each group are the shared roots below.
type Doc = {
  project: string;
  title: string;
  source: string;
  language: "ja" | "en";
  weight: number;
};
const japanese = /[ぁ-ヿ一-龥]/;
const words = (s: string) => s.trim().split(/\s+/);
type Sections = Record<string, string>;

export function projectRoutes(query: string): Doc[] {
  if (!query || query.length > 180 || /[\u0000-\u001f]/.test(query)) return [];
  const q = query.normalize("NFKC").trim().toLowerCase();
  if (
    /@|https?:\/\/|\b(?:site|filetype):|\b(?:release|changelog|news|outage|pricing|price|billing|jobs|alternatives|vs|stock|github\.com|reddit|stackoverflow|vulnerability)\b|最新|価格|料金|障害|ニュース|採用|比較|違い|脆弱性|リリース/.test(q)
  ) return [];
  const ja = (japanese.test(q) || /\bjapanese\b/.test(q)) && !/英語|\benglish\b/.test(q);
  const normalized = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const terms = " " + normalized(q) + " ";
  const has = (aliases: string) => aliases.split("|").some(x =>
    japanese.test(x) ? q.includes(x) : !!x && terms.includes(" " + normalized(x) + " ")
  );
  const guide = /\b(?:api|docs?|documentation|manual|official|developer guide|reference|tutorial|user guide)\b|公式|入門|ドキュメント|リファレンス|使い方|ガイド/.test(q);
  const hits: Doc[] = [];
  function add(project: string, label: string, path: string, localized: boolean, weight = 0.91) {
    const source = "https://" + path;
    if (hits.some(x => x.source === source)) return;
    hits.push({
      title: project + " · " + label,
      project, source, language: localized && ja ? "ja" : "en", weight,
    });
  }
  function pages(project: string, root: string, sections: Sections, localized = true, weight = 0.91) {
    for (const [page, aliases] of Object.entries(sections))
      if (has(aliases)) add(project, aliases.split("|")[0], root + page, localized, weight);
  }

  const mdn = "developer.mozilla.org/" + (ja ? "ja" : "en-US") + "/docs/Web/";
  if (has("html|html5") && (guide || has("element|tag|要素|タグ|mdn") || /<[a-z]+\b/.test(q))) {
    for (const tag of words(
      "article aside audio button canvas code datalist details dialog div embed fieldset footer form header iframe img input label link main meta nav ol option output picture progress script section select source span style summary table template textarea time track ul video"
    )) {
      if (has(tag)) add("MDN", "HTML " + tag, mdn + "HTML/Reference/Elements/" + tag, true);
    }
  }
  if (has("http|http status|mdn|https") || /ステータスコード/.test(q)) {
    for (const code of words(
      "100 101 103 200 201 202 204 205 206 301 302 303 304 307 308 400 401 403 404 405 406 407 408 409 410 411 412 413 414 415 416 417 418 422 425 426 428 429 431 451 500 501 502 503 504 505 506 507 508 510 511"
    ))
      if (has(code)) add("MDN", "HTTP " + code, mdn + "HTTP/Reference/Status/" + code, true);
    for (const header of words(
      "Accept-Language Accept-Encoding Access-Control-Allow-Origin Cache-Control Content-Disposition Content-Encoding Content-Length Content-Type ETag If-Modified-Since If-None-Match Last-Modified Referer Referrer-Policy Retry-After Set-Cookie User-Agent"
    ))
      if (has(header)) add("MDN", header, mdn + "HTTP/Reference/Headers/" + header, true);
    if (has("http method|http methods|httpメソッド|リクエストメソッド"))
      add("MDN", "HTTP methods", mdn + "HTTP/Reference/Methods", true, 0.78);
  }
  if (has("javascript|js|mdn|ブラウザ|web api|window")) {
    for (const member of words(
      "localStorage sessionStorage requestAnimationFrame cancelAnimationFrame setTimeout setInterval clearTimeout clearInterval postMessage matchMedia getComputedStyle"
    ))
      if (has(member)) add("MDN", "Window." + member, mdn + "API/Window/" + member, true);
  }

  // Service portals are intentionally lower-confidence than individual pages.
  if (guide && has("aws|amazon web services|amazon s3|amazon ec2|amazon dynamodb")) {
    pages("AWS", "docs.aws.amazon.com/" + (ja ? "ja_jp/" : ""), {
      "s3/": "S3|Simple Storage Service", "ec2/": "EC2|Elastic Compute Cloud",
      "lambda/": "Lambda", "rds/": "RDS", "ecs/": "ECS",
      "eks/": "EKS", "cli/": "AWS CLI", "cloudfront/": "CloudFront",
      "cloudwatch/": "CloudWatch", "dynamodb/": "DynamoDB",
      "cloudformation/": "CloudFormation", "apigateway/": "API Gateway",
      "step-functions/": "Step Functions", "glue/": "AWS Glue",
    }, true, 0.77);
  }
  if (guide && has("google cloud|gcp|bigquery")) {
    pages("Google Cloud", "docs.cloud.google.com/", {
      "bigquery/docs": "BigQuery", "run/docs": "Cloud Run", "compute/docs": "Compute Engine",
      "storage/docs": "Cloud Storage", "kubernetes-engine/docs": "Kubernetes Engine|GKE",
      "pubsub/docs": "Pub/Sub", "sql/docs": "Cloud SQL",
    }, false, 0.76);
  }
  if (guide && has("azure")) {
    pages("Microsoft Azure", "learn.microsoft.com/" + (ja ? "ja-jp" : "en-us") + "/azure/", {
      "azure-functions/": "Functions|関数", "virtual-machines/": "Virtual Machines|仮想マシン",
      "app-service/": "App Service", "aks/": "Kubernetes Service|AKS",
      "cosmos-db/": "Cosmos DB", "storage/blobs/": "Blob Storage",
    }, true, 0.77);
  }

  if (has("github") && has("rest|graphql")) {
    const root = "docs.github.com/" + (ja ? "ja/" : "en/");
    if (has("graphql")) add("GitHub", "GraphQL", root + "graphql", true, 0.80);
    if (has("rest")) {
      pages("GitHub REST", root + "rest/", {
        repos: "Repositories|repos|repository|リポジトリ",
        issues: "Issues|issue|課題",
        pulls: "Pull requests|pull request|プルリクエスト",
        users: "Users|ユーザー",
        orgs: "Organizations|組織",
      });
      add("GitHub", "REST API", root + "rest", true, 0.75);
    }
  }
  if (has("cloudflare")) {
    const root = "developers.cloudflare.com/";
    if (has("workers")) {
      pages("Cloudflare Workers", root + "workers/", {
        "runtime-apis/fetch/": "fetch",
        "runtime-apis/handlers/fetch/": "Fetch handler|fetchハンドラ",
        "wrangler/commands/": "Wrangler commands|wranglerコマンド",
        "wrangler/configuration/": "Wrangler configuration|wrangler.toml|wrangler.jsonc",
        "framework-guides/": "Framework guides|フレームワーク",
      }, false);
    }
    if (guide)
      pages("Cloudflare", root, {
        "d1/": "D1", "r2/": "R2", "pages/": "Pages", "kv/": "KV",
        "durable-objects/": "Durable Objects", "queues/": "Queues",
      }, false, 0.76);
  }

  // Only explicit JDK major versions with published EN and JA indexes.
  for (const version of ["17", "21"]) {
    if (!new RegExp("\\b(?:jdk|java(?: se)?)\\s*" + version + "\\b").test(q)) continue;
    const root = (ja ? "docs.oracle.com/javase/jp/" : "docs.oracle.com/en/java/javase/")
      + version + "/docs/api/java.base/java/";
    const packages: Sections = {
      lang: "String StringBuilder StringBuffer Object Integer Double Thread Runnable Math System Throwable Exception",
      util: "ArrayList LinkedList HashMap TreeMap HashSet TreeSet List Map Set Optional Collections Arrays Scanner Random Comparator UUID",
      "util/concurrent": "CompletableFuture ExecutorService Executors ConcurrentHashMap Future TimeUnit",
      "util/stream": "Stream Collectors IntStream",
      "util/regex": "Pattern Matcher",
      time: "LocalDate LocalDateTime ZonedDateTime Instant Duration Period ZoneId",
      "time/format": "DateTimeFormatter",
      "nio/file": "Files Path Paths",
      io: "File InputStream OutputStream BufferedReader FileReader IOException",
      math: "BigDecimal BigInteger",
    };
    for (const [folder, symbols] of Object.entries(packages))
      for (const symbol of words(symbols))
        if (has(symbol)) add("Java SE " + version, symbol, root + folder + "/" + symbol + ".html", true);
  }
  if (has("github actions"))
    pages("GitHub Actions", "docs.github.com/" + (ja ? "ja" : "en") + "/actions/", {
      "reference/workflows-and-actions/workflow-syntax": "Workflow syntax|ワークフロー構文|構文|yaml",
      "reference/workflows-and-actions/events-that-trigger-workflows": "Workflow events|trigger|triggers|イベント|トリガー",
      "reference/workflows-and-actions/variables": "Variables|変数",
      "concepts/workflows-and-actions/contexts": "Contexts|コンテキスト",
    });
  if (has("django") && !/\b\d+\.\d+\b/.test(q))
    pages("Django", "docs.djangoproject.com/" + (ja ? "ja" : "en") + "/stable/", {
      "topics/db/models/": "Models|model|モデル",
      "ref/models/fields/": "Model fields|Field types|フィールド",
      "ref/models/querysets/": "QuerySet|QuerySets|クエリセット",
      "topics/db/queries/": "Making queries|ORM|クエリ",
      "topics/forms/": "Forms|フォーム",
      "topics/http/urls/": "URL dispatcher|URLconf|URL ディスパッチャ",
      "topics/templates/": "Templates|テンプレート",
      "topics/migrations/": "Migrations|マイグレーション",
      "intro/tutorial01/": "Tutorial|チュートリアル",
    });
  if (has("fastapi"))
    pages("FastAPI", "fastapi.tiangolo.com/" + (ja ? "ja/" : "") + "tutorial/", {
      "body/": "Request body|リクエストボディ",
      "path-params/": "Path parameters|パスパラメータ",
      "query-params/": "Query parameters|クエリパラメータ",
      "response-model/": "Response model|response_model|レスポンスモデル",
      "dependencies/": "Dependencies|Depends|依存性注入",
      "cors/": "CORS", "middleware/": "Middleware|ミドルウェア",
      "background-tasks/": "Background tasks|BackgroundTasks|バックグラウンドタスク",
      "request-files/": "UploadFile|Request files|ファイルアップロード",
    });
  if (has("vue|vuejs") && !/\bvue\s*2\b/.test(q))
    pages("Vue", (ja ? "ja." : "") + "vuejs.org/guide/essentials/", {
      "reactivity-fundamentals": "Reactivity|reactive|ref|リアクティビティ",
      "computed": "Computed|算出プロパティ",
      "watchers": "Watchers|watch|watchEffect|ウォッチャ",
      "class-and-style": "Class and style|クラスとスタイル",
      "conditional": "Conditional rendering|v-if|v-show|条件付きレンダリング",
      "list": "List rendering|v-for|リストレンダリング",
      "forms": "Form input bindings|v-model|フォーム入力",
      "event-handling": "Event handling|v-on|イベントハンドリング",
      "lifecycle": "Lifecycle hooks|onMounted|ライフサイクル",
    });

  if (has("sqlite|sqlite3") && !has("python|パイソン")) {
    pages("SQLite", "www.sqlite.org/", {
      "lang_createtable.html": "CREATE TABLE", "lang_createindex.html": "CREATE INDEX",
      "lang_altertable.html": "ALTER TABLE", "lang_select.html": "SELECT",
      "lang_insert.html": "INSERT", "lang_update.html": "UPDATE",
      "lang_delete.html": "DELETE", "lang_upsert.html": "UPSERT",
      "lang_with.html": "CTE|WITH RECURSIVE|共通テーブル式",
      "lang_datefunc.html": "Date functions|strftime|datetime|日付関数",
      "lang_transaction.html": "Transactions|Transaction|トランザクション",
      "pragma.html": "PRAGMA", "fts5.html": "FTS5|全文検索",
      "json1.html": "JSON1|JSON functions|json_extract|json_each",
      "datatype3.html": "Data types|Datatypes|データ型",
      "windowfunctions.html": "Window functions|ウィンドウ関数",
      "foreignkeys.html": "Foreign keys|Foreign key|外部キー",
      "wal.html": "WAL|Write ahead logging",
    }, false);
  }
  if (has("redis") && (guide || has("command|commands|コマンド") || /^redis\s+[a-z]+$/.test(q))) {
    for (const cmd of words(
      "append decr del exists expire get getdel getex getset hdel hexists hget hgetall hincrby hkeys hlen hset incr incrby keys llen lpop lpush lrange mget mset multi ping publish rpop rpush sadd scan set setex setnx smembers srem subscribe ttl type xadd xread zadd zrange zrem"
    ))
      if (has(cmd)) add("Redis", cmd.toUpperCase(), "redis.io/docs/latest/commands/" + cmd + "/", false);
  }
  if (has("pytorch") || /\btorch\./.test(q)) {
    const generated = "docs.pytorch.org/docs/stable/generated/torch.";
    for (const fn of words(
      "arange cat concat empty eye flatten from_numpy linspace load matmul mean ones rand randn reshape save stack sum tensor transpose unsqueeze where zeros"
    ))
      if (has("torch " + fn)) add("PyTorch", "torch." + fn, generated + fn + ".html", false);
    for (const layer of words(
      "Module Linear Embedding Conv1d Conv2d Conv3d BatchNorm2d Dropout ReLU GELU Sequential CrossEntropyLoss MSELoss LayerNorm LSTM MultiheadAttention Transformer Softmax"
    ))
      if (has(layer)) add("PyTorch", "torch.nn." + layer, generated + "nn." + layer + ".html", false);
  }
  return hits.sort((a, b) => b.weight - a.weight).slice(0, 3);
}
