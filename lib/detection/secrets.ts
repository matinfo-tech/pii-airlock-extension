/**
 * A secret under a key that says so, as pii-airlock's `recognizers.py`
 * `secret_assignments`: "DB_PASSWORD=hunter22", "password: s3cr3t!",
 * "aws_secret_access_key = wJalr…", "AccountKey=Zm9v…", "sig=…". The key says what the
 * value is. A password is chosen by a person, so any value counts. Under other secret
 * keys ("stripeApiKey", "secretName") only a value that looks generated counts, so
 * "secretName: db-credentials" stays readable.
 *
 * The rule in regex.ts only knows whole keys ("password=", not "DB_PASSWORD=") and
 * values of 8 characters or more; this finds the rest.
 */
import type { Detection } from './types';

/**
 * Code, not a value: a call (`getSecret()`), an index (`os.environ["…"]`, cut at the
 * quote), an attribute path without digits (`process.env.API_KEY`), a variable
 * reference (`$DB_PASS`, `${DB_PASS}`; `${DB_PASS:-hunter2}` holds a default, so it
 * stays a secret), or a type or empty value (`undefined`). As pii-airlock's `_CODE`,
 * `_NOT_VALUES` and `_variable_reference`, but narrower: a generated password can hold
 * `(` or `[`, so only these whole shapes count.
 */
const CODE_VALUE = [
  /^[A-Za-z_$][\w$.]*\(.*\)$/, // call
  /^[A-Za-z_$][\w$.]*\[(?:.*\])?$/, // index
  /^[A-Za-z_$][A-Za-z_$]*(?:\.[A-Za-z_$][A-Za-z_$]*)+$/, // attribute path
  /^\$[A-Z_][A-Z0-9_]*$|^\$\{[A-Za-z_]\w*\}$/, // variable reference
  /^(?:undefined|null|none|nil|true|false|boolean|string|str|int|bool|object|any|text|optional|required|hidden)$/i,
];
export const isCodeValue = (v: string): boolean => CODE_VALUE.some((re) => re.test(v));

/** A placeholder or a mask, not a value: "<your-password>", "{{token}}", "changeme", "****". */
export const isPlaceholder = (v: string): boolean =>
  /^(?:x+|\*+|\.+|-+|_+|<[^>]*>|\{\{[^}]*\}\}|your[_-].*|example.*|changeme|placeholder.*)$/i.test(v);

// key, spaces before the operator, operator, opening quote, value
const ASSIGNMENT = /(?<![\w.])([A-Za-z][\w.-]{0,63})["']?([ \t]*)([:=])[ \t]*(["']?)([^\s"'`,;&]+)/dg;
const VALUE_END = /[\s"'`,;]/g;
/** A value up to this long is searched for key=value pairs of its own ("args: --password=x"). */
const RESCAN = 256;
const SECRET_KEY = /pass(?:word|wd)|secret|token|credential|private[_.-]?key|access[_.-]?key|api[_.-]?key|account[_.-]?key|(?:^|[_.-])sig$/i;
const KEY_WORDS = /[_.-]|(?<=[a-z0-9])(?=[A-Z])/;
const PASSWORD_WORDS = new Set(['password', 'passwd', 'pwd', 'pass', 'passphrase', 'secret']);
const HEX = /^(?:[0-9a-f]{32,}|[0-9A-F]{32,})$/;

/** A path ("projects/demo/secrets/Abc123", "/var/run/x"), not base64 ("wJalr/K7MDENG/bPx"). */
const isPath = (v: string) =>
  v.includes('/') && (/^[/~.]/.test(v) || v.split('/').some((p) => /^[a-z]+$/.test(p)));

/** Mixed case and digits, or a long hex string: made by a machine, not a word. */
function generated(v: string): boolean {
  if (isCodeValue(v) || isPlaceholder(v) || isPath(v)) return false;
  return (/[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v)) || HEX.test(v);
}

type Match = RegExpExecArray & { indices: Array<[number, number]> };

function password(text: string, m: Match, key: string, word: string, value: string): boolean {
  if (value.length < 4) return false;
  if (value.startsWith('${') && value.includes(':-')) return true; // a default: "${DB_PASSWORD:-hunter2}"
  if (isCodeValue(value) || isPlaceholder(value) || [key.toLowerCase(), word].includes(value.toLowerCase())) return false;
  if (!value.replace(/^[*xX.]+|[*xX.]+$/g, '')) return false; // a mask: "********", "xxxx"
  const keyStart = m.indices[1]![0];
  const before = text.slice(text.lastIndexOf('\n', keyStart - 1) + 1, keyStart).replace(/[ \t"']+$/, '');
  if (/[{(,]$/.test(before)) return Boolean(m[4]); // an argument or a JSON field: a literal is quoted
  if (before && before !== '-' && !/(?:--|[;&?])$/.test(before)) {
    // Inside a sentence: a glued assignment ("set password=Tr0ub4dor&3"), or a value
    // that is not a plain word ("password: Xk9#mP2v", not "The secret: keep it simple").
    const glued = m[3] === '=' && !m[2] && m.indices[4]![0] === m.indices[3]![1];
    return glued || !/^\p{L}+$/u.test(value);
  }
  if (m[3] === '=' && m[2]) return Boolean(m[4]) || !/^\p{L}+$/u.test(value.replaceAll('_', '')); // "password = x": code unless quoted
  return !/^[ \t]*=/.test(text.slice(m.index + m[0].length)); // "password: Secret = ..." is a type
}

export function secretAssignments(text: string): Detection[] {
  const out: Detection[] = [];
  const re = new RegExp(ASSIGNMENT.source, ASSIGNMENT.flags);
  let pos = 0;
  for (;;) {
    re.lastIndex = pos;
    const m = re.exec(text) as Match | null;
    if (!m) break;
    const key = m[1]!;
    const start = m.indices[5]![0];
    let end = m.indices[5]![1];
    const keyStart = m.indices[1]![0];
    if (text[end] === '&' && !['?', '&'].includes(text[keyStart - 1] ?? '')) {
      // "&" ends a query parameter; elsewhere it is part of the value: "Tr0ub4dor&3"
      VALUE_END.lastIndex = end;
      const stop = VALUE_END.exec(text);
      end = stop ? stop.index : text.length;
    }
    const value = text.slice(start, end);
    const word = key.split(KEY_WORDS).pop()!.toLowerCase();
    const found = PASSWORD_WORDS.has(word)
      ? password(text, m, key, word, value)
      : value.length >= 16 && SECRET_KEY.test(key) && generated(value);
    if (found) {
      out.push({ entityType: 'SECRET_KEY', start, end, score: PASSWORD_WORDS.has(word) ? 0.9 : 0.85, value, source: 'regex' });
      pos = end;
    } else if (value.length <= RESCAN) {
      pos = start;
    } else {
      const query = value.indexOf('?');
      pos = query >= 0 ? start + query + 1 : end;
    }
  }
  return out;
}
