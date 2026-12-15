/**
 * Tables and forms in text: a column title is the context its cells lack.
 *
 * Alone in a CSV row, "Petit" reads as an adjective and "Garcia" as a place; under a
 * "Nom" or "name" column both are surnames. A pasted CSV or TSV, a Markdown table, or a
 * form with its label on a line of its own ("Nom :", then "Martin") names its values on
 * a line no tagger connects to them. Port of pii-airlock's `tables.py`, keeping only the
 * person columns: the regex layer already finds e-mails, phones and IDs in any cell.
 *
 * Pure, no browser API.
 */

/** Column titles that mark every cell of the column as personal data (normalized). */
const EXACT_HEADERS: ReadonlyMap<string, string> = new Map([
  ...words(`name|full name|fullname|first name|firstname|last name|lastname|surname|
    given name|family name|nom|prenom|nom complet|nom de famille|vorname|nachname|person`, '|')
    .map((h) => [h, 'PERSON'] as const),
  ...words('dob birthdate birthday naissance geburtsdatum').map((h) => [h, 'DATE_OF_BIRTH'] as const),
  ...words('ssn nir avs ahv passport passeport').map((h) => [h, 'NATIONAL_ID'] as const),
]);
/** Title words that mark the column wherever they appear ("work email"). */
const HEADER_WORDS: ReadonlyMap<string, string> = new Map([
  ...words('email mail courriel').map((h) => [h, 'EMAIL_ADDRESS'] as const),
  ...words('phone telephone tel mobile portable natel telefon handy fax').map((h) => [h, 'PHONE_NUMBER'] as const),
  ...words('address adresse street rue strasse').map((h) => [h, 'ADDRESS'] as const),
  ['iban', 'IBAN_CODE'],
]);
/** Phrases inside a title. A machine's address names no one: null. */
const HEADER_PHRASES: ReadonlyMap<string, string | null> = new Map([
  ['date of birth', 'DATE_OF_BIRTH'],
  ['birth date', 'DATE_OF_BIRTH'],
  ['date de naissance', 'DATE_OF_BIRTH'],
  ['social security', 'NATIONAL_ID'],
  ['securite sociale', 'NATIONAL_ID'],
  ['e mail', 'EMAIL_ADDRESS'],
  ['ip address', null],
  ['mac address', null],
]);

/** Words that title a table's column, which taggers also read as people. */
const COLUMN_TITLES: ReadonlySet<string> = new Set(words(`
  area owner owners status name names team role type kind priority date due deadline
  description notes note summary title id version value key total amount price cost
  comment comments result results action actions item items task tasks category region
  country city email phone address source target input output details link url assignee
  assignees reviewer reviewers author authors contact contacts maintainer maintainers
  state stage phase week month year day quarter sprint milestone ticket issue component
  module service feature features environment default required example option options
  parameter argument command purpose label tag tags size count score level step steps
  progress estimate effort impact risk scope goal goals lead manager members
  search billing support docs documentation schedule start end time location`));

/**
 * Words that name a tool, a format, a keyword or a part of a project, never a person:
 * a cell made of one is no name. pii-airlock's `structure.py` `TECH_WORDS`.
 */
const TECH_WORDS: ReadonlySet<string> = new Set(words(`
  api aws azure bash build bun cargo ci cli css docker dockerfile eslint git github gitlab
  go gradle homebrew html http https java javascript jest json kubernetes linux macos make
  makefile markdown maven mysql nginx node npm pnpm postgres prettier pytest python react
  readme redis ruby ruff rust shell sql svelte terraform typescript ubuntu vite vue
  webpack windows yaml yarn zsh
  kotlin scala clojure haskell erlang elixir ocaml fsharp csharp cpp fortran cobol perl php
  lua dart zig nim nix nixos nixpkgs gleam elm purescript rescript coffeescript haxe tcl lisp
  racket prolog groovy solidity matlab wasm webassembly mojo swift swiftui objc
  rails laravel symfony hibernate nestjs remix gatsby astro sveltekit redux rxjs ecto
  liveview flutter xamarin ionic electron tauri qt gtk numpy pandas scipy matplotlib pytorch
  tensorflow keras jupyter sklearn junit mockito xunit nunit rspec rubocop bundler composer
  phpunit sbt leiningen rebar opam cabal hackage hex dotnet aspnet blazor actix axum
  bazel cmake ninja meson gcc clang llvm msvc rustc rustup gdb lldb valgrind
  none null nil true false self this super props state string number boolean object array
  error exception class function return import export default const let var async await
  def lambda type interface enum struct impl fn void int float bool dict list tuple str
  bytes any path config settings button input form app main index utils service model
  view component test tests todo fixme
  darwin unix posix wsl ios android xcode vscode vim nvim neovim emacs tmux powershell
  cpython pypy jvm deno nodejs uv pip pipx conda poetry brew apt ripgrep grep sed awk curl
  wget ssh sudo systemd systemctl kubectl helm minikube ansible vagrant postgresql sqlite
  mongodb mariadb elasticsearch kibana grafana prometheus sentry jenkins circleci vercel
  netlify heroku cloudflare nextjs nuxt angular jquery lodash axios prisma sqlalchemy
  alembic celery rabbitmq kafka graphql grpc protobuf openapi swagger oauth jwt tls ssl
  dns tcp udp cpu gpu ram ssd utc gmt mit gpl bsd changelog license fastapi django flask
  pydantic presidio spacy tokio serde vitest playwright cypress babel rollup esbuild
  tailwind tailwindcss webkit safari chrome chromium firefox mozilla gecko khtml macintosh
  traceback stack stacktrace server client port ports flag flags host hostname localhost
  sdk gui tui stdin stdout stderr eof nan undefined infinity warning warn info debug trace
  fatal panic assert ok fail failed failure passed skipped pending running stopped exited
  healthy unhealthy terminated ready status restarts age image container command created
  filesystem size used avail mounted total pid tty stat started time mem rss vsz platform
  rootdir collected plugin plugins version versions package packages dependencies module
  modules release deploy staging production prod dev master origin head upstream branch
  commit merge rebase stash diff patch fork clone checkout wip fixup feat fix chore docs
  refactor perf revert bump compiling compiled finished updating pulled local
  bin dir src lib tmp usr var opt etc dist assets public vendor node_modules
  php os id ids span uuid sha hash url uri
  run add rename replace remove delete create update install uninstall read reads write
  writes performs executes copy recent normal maintained declined approved demande
  iban siret siren tva avs nir ssn chf eur usd gbp`));

/** Lowercase words inside names: "Jean de La Fontaine", "Ludwig van Beethoven". */
const PARTICLES: ReadonlySet<string> = new Set(words(
  'de du des la le van von der den di da del della dos y e bin al ter zu'));

/** Titles that say a table lists things, not people: beside one, "Name" titles options. */
const THING_TITLES: ReadonlySet<string> = new Set(words(`
  description desc purpose summary type kind default value values usage example version
  option options parameter argument command flag field method endpoint path url link
  package module service component feature required returns`));
/** Alone, these may title anything ("| Name | Description |"). */
const VAGUE_TITLES: ReadonlySet<string> = new Set(['name', 'nom']);
/** "Numéro de sécurité sociale"; a longer title is a sentence. */
const MOST_TITLE_WORDS = 4;
/** One capitalised cell under "Name" is too little to call the column people. */
const FEWEST_NAMES = 2;
/** Spaces, quotes and Markdown emphasis around a cell's value. */
const EDGES = ' \t\r"\'*_';

/** A word of a name: letters, inner apostrophes and hyphens ("O'Neil", "Jean-Pierre"). */
const NAME_WORD = /[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*\.?/gu;
const WHOLE_NAME_WORD = new RegExp(`^(?:${NAME_WORD.source})$`, 'u');
/** Joined to a capitalised word inside a name ("McDonald", "LeBlanc", "JoAnn"). */
const NAME_PREFIXES = ['Mc', 'Mac', 'De', 'Di', 'Da', 'Du', 'La', 'Le', 'Van', 'Von', "O'", "D'",
  'Jo', 'Ja', 'Ka', 'Ke', 'Na', 'Ra', 'Sha', 'Ta', 'Ty', 'Mary', 'Lee', 'Anna', 'Ann', 'Rose']
  .sort((a, b) => b.length - a.length); // "Lee" before "Le"
/** "ESNext", "XMLHttpRequest": an acronym glued to a word. */
const ACRONYM_PREFIX = /^\p{Lu}{2,}\p{Ll}/u;

/** Cell delimiters, the strongest first: a Markdown row may hold commas, a TSV row semicolons. */
const DELIMITERS = ['|', '\t', ';', ','] as const;
/** One cell from `lastIndex`. Quotes group a CSV cell ("Dupont, Jean"); in Markdown a `"` is text. */
const CELL: Record<(typeof DELIMITERS)[number], RegExp> = {
  '|': /[^|\n]*/y,
  '\t': /[^\t"\n]*(?:"[^"\n]*"[^\t"\n]*)*/y,
  ';': /[^;"\n]*(?:"[^"\n]*"[^;"\n]*)*/y,
  ',': /[^,"\n]*(?:"[^"\n]*"[^,"\n]*)*/y,
};
/** A form's label alone on its line: "Nom :", "Date of birth:". */
const LABEL = /^[ \t*_]*(\p{L}[^:\n]{0,40}?)[ \t*_]*:[ \t*_\r]*$/du;

type Span = readonly [start: number, end: number];

/** What the tables and forms of a text say. Both lists are in text order, disjoint. */
export interface Columns {
  /** Cells under a title naming a person, trimmed. */
  names: Span[];
  /** The titles themselves ("Nom", "Prénom"): no one's name. */
  titles: Span[];
}

function words(list: string, sep: string | RegExp = /\s+/): string[] {
  return list.split(sep).map((w) => w.trim()).filter(Boolean);
}

function normalizeHeader(cell: string): string {
  const ascii = cell.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase();
  return ascii.split(/[\s_\-.]+/).filter(Boolean).join(' ');
}

/** Entity type for a column whose title says it holds personal data, else null. */
export function columnEntity(header: string): string | null {
  const h = normalizeHeader(header);
  const exact = EXACT_HEADERS.get(h);
  if (exact) return exact;
  for (const [phrase, entity] of HEADER_PHRASES) {
    if (` ${h} `.includes(` ${phrase} `)) return entity;
  }
  for (const word of h.split(' ')) {
    const entity = HEADER_WORDS.get(word);
    if (entity) return entity;
  }
  return null;
}

/** Whether a cell is a column title and nothing else ("Prénom", "E-mail", "City"). */
function isTitle(cell: string): boolean {
  const h = normalizeHeader(cell);
  return EXACT_HEADERS.has(h) || HEADER_WORDS.has(h) || HEADER_PHRASES.has(h) || COLUMN_TITLES.has(h);
}

/** CamelCase like `UserService` or `setCount`, which a name is not ("McDonald" is). */
function isIdentifier(word: string): boolean {
  const prefix = NAME_PREFIXES.find((p) => word.startsWith(p) && word.length > p.length);
  const rest = prefix ? word.slice(prefix.length) : word;
  return /\p{Ll}\p{Lu}/u.test(rest) || ACRONYM_PREFIX.test(rest);
}

/**
 * Whether a cell reads as a person's name: one to four capitalised words, with name
 * particles between them ("Jean de La Fontaine", "DUPONT, Jean"), none of them
 * technical, and not a lone column title ("Total", "Python", "TODO" are no names).
 */
function isName(cell: string): boolean {
  const parts = cell.replace(/,/g, ' ').split(/\s+/).filter(Boolean);
  const names = parts.filter((w) => !PARTICLES.has(w));
  const bare = (w: string) => w.replace(/\.+$/, '');
  return (
    parts.length > 0 && parts.length <= MOST_TITLE_WORDS
    && names.some((w) => bare(w).length > 1)
    && parts.every((w) => WHOLE_NAME_WORD.test(w))
    && names.every((w) => /^\p{Lu}/u.test(w) && !isIdentifier(w) && !TECH_WORDS.has(bare(w).toLowerCase()))
    && !(names.length === 1 && COLUMN_TITLES.has(names[0]!.toLowerCase()))
  );
}

function trim(text: string, start: number, end: number): Span {
  while (start < end && EDGES.includes(text[start]!)) start++;
  while (end > start && EDGES.includes(text[end - 1]!)) end--;
  return [start, end];
}

/** The cells of the line text[start:end], or null when a quote is left open. */
function split(delim: (typeof DELIMITERS)[number], text: string, start: number, end: number): Span[] | null {
  const line = text.slice(start, end);
  const cell = CELL[delim];
  const cells: Span[] = [];
  let pos = 0;
  for (;;) {
    cell.lastIndex = pos;
    const stop = pos + cell.exec(line)![0].length; // every pattern matches the empty string
    cells.push([start + pos, start + stop]);
    if (stop === line.length) return cells;
    if (line[stop] !== delim) return null;
    pos = stop + 1;
  }
}

/**
 * Whether "Name" or "Nom", the only title naming personal data, may title things. Its
 * cells are people when no other title says the rows are things, and every cell of the
 * column reads as a name ("id,Nom,Ville" over "1,Moreau,Lyon").
 */
function vague(text: string, titles: Span[], columns: Map<number, string>, rows: Span[][]): boolean {
  if (columns.size > 1) return false;
  const [column] = columns.keys();
  if (!VAGUE_TITLES.has(normalizeHeader(text.slice(...titles[column!]!)))) return false;
  if (titles.some((t) => THING_TITLES.has(normalizeHeader(text.slice(...t))))) return true;
  const cells = rows
    .map((row) => text.slice(...trim(text, ...row[column!]!)))
    .filter((c) => c.replace(/[-: ]/g, '')); // no empty cell, no Markdown rule "---"
  return cells.length < FEWEST_NAMES || !cells.every(isName);
}

/**
 * Read the table titled by lines[i] into `found`; the number of rows read. The rows of
 * a table of things are read too, and skipped: each of them would otherwise title the
 * rest in turn, which is quadratic on a long one.
 */
function table(text: string, lines: Span[], i: number, found: Columns): number {
  const [start, end] = lines[i]!;
  let things = 0;
  for (const delim of DELIMITERS) {
    if (!text.slice(start, end).includes(delim)) continue;
    const titles = split(delim, text, start, end);
    if (!titles || titles.some(([s, e]) => words(text.slice(s, e)).length > MOST_TITLE_WORDS)) continue;
    const columns = new Map<number, string>();
    titles.forEach(([s, e], k) => {
      const entity = columnEntity(text.slice(s, e));
      if (entity) columns.set(k, entity);
    });
    if (!columns.size) continue;
    const rows: Span[][] = [];
    for (let j = i + 1; j < lines.length; j++) {
      const row = split(delim, text, ...lines[j]!);
      if (!row || row.length !== titles.length) break;
      rows.push(row);
    }
    if (!rows.length) continue;
    if (vague(text, titles, columns, rows)) {
      things = Math.max(things, rows.length);
      continue;
    }
    for (const row of rows) {
      for (const [k, entity] of columns) {
        const [s, e] = trim(text, ...row[k]!);
        if (entity === 'PERSON' && isName(text.slice(s, e))) found.names.push([s, e]);
      }
    }
    for (const [s, e] of titles) {
      if (isTitle(text.slice(s, e))) found.titles.push(trim(text, s, e));
    }
    return rows.length;
  }
  return things;
}

/** Read a form label at lines[i] ("Nom :") and its value on the next line. */
function form(text: string, lines: Span[], i: number, found: Columns): void {
  const [start, end] = lines[i]!;
  const label = LABEL.exec(text.slice(start, end));
  if (!label || words(label[1]!).length > MOST_TITLE_WORDS) return;
  const entity = columnEntity(label[1]!);
  if (entity === null || i + 1 === lines.length) return;
  const [s, e] = trim(text, ...lines[i + 1]!);
  if (entity === 'PERSON' && isName(text.slice(s, e))) found.names.push([s, e]);
  if (isTitle(label[1]!)) {
    const [ls, le] = label.indices![1]!;
    found.titles.push([start + ls, start + le]);
  }
}

/**
 * The cells under a column title naming a person, and the titles. A table is a title
 * line followed by lines with as many cells, split at the same delimiter (`|`, tab, `;`
 * or `,`); a form label is a title alone on its line, its value on the next one.
 */
export function findColumns(text: string): Columns {
  const found: Columns = { names: [], titles: [] };
  const lines: Span[] = [];
  let pos = 0;
  for (const line of text.split('\n')) {
    lines.push([pos, pos + line.length]);
    pos += line.length + 1;
  }
  for (let i = 0; i < lines.length; ) {
    const rows = table(text, lines, i, found);
    if (!rows) form(text, lines, i, found);
    i += 1 + rows;
  }
  return found;
}

/** Whether [start, end) lies in one of `spans` (in text order, disjoint): binary search. */
function inside(spans: Span[], start: number, end: number): boolean {
  let lo = 0;
  let hi = spans.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (spans[mid]![0] <= start) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && end <= spans[lo - 1]![1];
}

/**
 * Whether the columns already say what text[start:end] is: inside a cell typed as a
 * name ("Garcia" under "name" is no place), or made of titles only ("Nom,Prénom").
 */
export function settledByColumns(columns: Columns, text: string, start: number, end: number): boolean {
  if (inside(columns.names, start, end)) return true;
  const found = [...text.slice(start, end).matchAll(NAME_WORD)];
  return found.length > 0
    && found.every((m) => inside(columns.titles, start + m.index!, start + m.index! + m[0].length));
}
