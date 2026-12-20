// Fail-closed redaction: a value is shown only if it is recognisably harmless.
// Every function returns { text, secret }; `secret` means something literal was hidden.

export const REDACTED = "<redacted>";

/** @typedef {{ text: string; secret: boolean }} Redaction */

const SECRET_SUBSTRING = /(token|secret|passw(or)?d|pwd|api[-_]?key|apikey|auth|credential|private[-_]?key|dsn|session|cookie|bearer|passphrase|access[-_]?key|master[-_]?key)/i;
const SECRET_WORDS = new Set(["pass", "pw", "pat", "key", "creds", "sid", "pin", "pk", "sk"]);
const TOKEN_PREFIX =
  /(?<![A-Za-z0-9])(gh[pousr]_|github_pat_|sk-|[sr]k_(live|test)_|xox[abeoprs]-|xapp-|AKIA|ASIA|AIza|ya29\.|eyJ|glpat-|npm_|pypi-|SG\.|whsec_|sbp_|hf_|dop_v1_|shpat_|lin_api_|ntn_)[\w.=-]{6,}/;
const FLAG = /^--?[A-Za-z][\w-]*$/;
const HEADER_FLAG = /^(-H|--headers?)$/;
// `--header Name value`, or `--header=Name value`: the word after a bare name is its value.
const BARE_NAME = /^[A-Za-z][\w-]*\s*(:\s*)?$/;
const HEADER_FLAG_WITH_NAME = /^(-H|--headers?)=[A-Za-z][\w-]*\s*(:\s*)?$/;
// `name=value`, optionally behind a flag that takes an assignment (`--env=NAME=value`).
const ASSIGNED = /^(\s*(?:(?:--env|--set|-e)=)?(?:--?)?[A-Za-z_][\w.-]*)=([\s\S]*)$/;
// redis-cli takes its password after `-a`, which means something else almost everywhere else.
const REDIS_CLI = /(^|[\s\\/=;&|(])redis-cli(\.exe)?($|[\s;&|)])/i;
const REDIS_PASSWORD_FLAG = /^(-a|--pass)$/;
// A trailing `@ref` on a git install URL. Only a dotted host and an obvious ref qualify.
const GIT_REF = /^(git\+[a-z]+:\/\/[\w-]+(?:\.[\w-]+)+\/[^@?#]*)(@(?:v?\d+(?:\.\d+)*|main|master|[0-9a-f]{7,40}))$/;
const IMAGE_DIGEST = /@sha256:[0-9a-f]{64}$/;
const HEADER = /^([A-Za-z][\w-]*):(\s*)([\s\S]*)$/;
const PATH_START = /^((~|\.{1,2})?[\\/]|[A-Za-z]:[\\/])/;
const SCHEME = /[a-z][a-z0-9+.:-]*:\/\//i;
// `${...}` references are swapped for placeholders while a value is inspected.
// DEFAULTED marks one that carries a literal fallback, so it isn't a pure reference.
const MARK = "\u0001";
const DEFAULTED = "\u0002";
const MARKS = /[\u0001\u0002](\d+)[\u0001\u0002]/g;

/** @type {Redaction} */
const hidden = { text: REDACTED, secret: true };
/** @type {(text: string) => Redaction} */
const shown = (text) => ({ text, secret: false });

/** @param {string} name */
export function isSecretName(name) {
  const words = String(name).replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/);
  return SECRET_SUBSTRING.test(name) || words.some((w) => SECRET_WORDS.has(w));
}

/** @type {(w: string) => string} */
const residue = (w) => w.replace(MARKS, "");
/**
 * Nothing literal is left once references (and an auth scheme) are removed.
 * @type {(w: string) => boolean}
 */
const isPure = (w) => w.includes(MARK) && !w.includes(DEFAULTED) && /^\s*((Bearer|Basic|token)\s*)?$/i.test(residue(w));
/** @type {(value: string) => Redaction} */
const unlessPure = (value) => (value === "" || isPure(value) ? shown(value) : hidden);
/** @type {(prefix: string, result: Redaction, suffix?: string) => Redaction} */
const wrap = (prefix, result, suffix = "") => ({ text: prefix + result.text + suffix, secret: result.secret });
/** @type {(results: Redaction[], separator: string) => Redaction} */
const combine = (results, separator) => ({
  text: results.map((r) => r.text).join(separator),
  secret: results.some((r) => r.secret),
});

/**
 * Letters-then-few-digits pieces joined by separators; random strings don't look like this.
 * @param {string} value
 */
function looksLikeName(value) {
  if (!/^[\w .+@:/\\^~()-]*$/.test(value)) return false;
  const parts = value.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (parts.length === 1 && /\d/.test(parts[0]) && parts[0].length > 6) return false;
  return parts.every((p) => p.length <= 24 && /^(MacOS|([A-Z]?[a-z]+([A-Z][a-z]{2,})*)\d{0,4}|[vV]?\d{1,5}|[A-Z]{1,5})$/.test(p));
}

// `user:password@host` or `user/password@host`, the way DSNs without a scheme write it.
const USERINFO = /[:/][^@]*[^:/@]@/;
const PACKAGE_SPEC = /^((npm|jsr):)?@[\w.-]+\/[\w.-]+(@[\w.^~-]+)?$|^[\w.-]+\/[\w.-]+@(latest|next|v?\d+(\.\d+)*)$/;
const VERSION_TAG = /^v?\d+(\.\d+)*([-.][a-z]+\d*)*$/i;
/**
 * `name:Secret123`: letters and digits after a colon that aren't a version tag.
 * @type {(text: string) => boolean}
 */
const hasSecretPart = (text) =>
  [...text.matchAll(/:([^:/@]*)/g)].some(([, p]) => /[A-Za-z]/.test(p) && /\d/.test(p) && !VERSION_TAG.test(p));

// These mean port, package or uid in some tools and a password in others.
const AMBIGUOUS_FLAG = /^(-[puk]|--user)$/;
const PORTS = /^\d+(:\d+)?$|^((\d{1,3}\.){3}\d{1,3}:)?\d{1,5}(:\d{1,5})?(\/(tcp|udp|sctp))?$/;
/** @type {(v: string) => boolean} */
const isPlainForAmbiguousFlag = (v) => PORTS.test(v) || PATH_START.test(v) || PACKAGE_SPEC.test(v);

/** @param {string} word @returns {Redaction} */
function atom(word) {
  const r = residue(word).replace(IMAGE_DIGEST, "");
  if (/^(&&|;|--?|\d{1,5}(:\d{1,5})?|true|false)?$/i.test(r)) return shown(word);
  if (r.startsWith("-")) {
    const ok = r.startsWith("--") ? FLAG.test(r) && looksLikeName(r) : /^-[A-Za-z]{1,2}$/.test(r);
    return ok ? shown(word) : hidden;
  }
  if (!PACKAGE_SPEC.test(r) && (USERINFO.test(r) || hasSecretPart(r))) return hidden;
  return looksLikeName(r) ? shown(word) : hidden;
}

/** @param {string} value @returns {Redaction} */
function url(value) {
  const ref = value.match(GIT_REF);
  if (ref) return wrap("", url(ref[1]), ref[2]);
  const [, scheme, rest] = /** @type {RegExpMatchArray} */ (value.match(/^([a-z][a-z0-9+.:-]*:\/\/)([\s\S]*)$/i));
  const whole = { text: `${scheme}${REDACTED}`, secret: true };
  let secret = false;
  let userinfo = "";
  let after = rest;
  // The last "@" ends the credentials, even if the password holds "@" or "/".
  const at = rest.lastIndexOf("@");
  if (at >= 0) {
    const before = rest.slice(0, at);
    if (/[?#]/.test(before)) return whole;
    const referenced = before.includes(MARK) && /^:?$/.test(residue(before));
    secret = !referenced;
    userinfo = `${referenced ? before : REDACTED}@`;
    after = rest.slice(at + 1);
  }
  const [, host, path, query, fragment] = /** @type {RegExpMatchArray} */ (after.match(/^([^/?#]*)([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/));
  const hostOk = host
    .split(",")
    .every((h) => /^(\[[0-9a-f:.]+\]|([\w.-]|[\u0001\u0002]\d+[\u0001\u0002])*)(:(\d{1,5}|[\u0001\u0002]\d+[\u0001\u0002]))?$/i.test(h));
  if (!hostOk || TOKEN_PREFIX.test(host)) return whole;
  const segments = path.split("/").map((s) => (isPure(s) || (!TOKEN_PREFIX.test(s) && looksLikeName(residue(s))) ? shown(s) : hidden));
  const p = combine(segments, "/");
  /** @param {string | undefined} part */
  const tail = (part) => {
    if (!part) return shown("");
    const literal = part
      .slice(1)
      .split("&")
      .some((pair) => {
        const v = pair.slice(pair.indexOf("=") + 1);
        return v !== "" && !isPure(v);
      });
    return literal ? { text: `${part[0]}${REDACTED}`, secret: true } : shown(part);
  };
  const q = tail(query);
  const f = tail(fragment);
  return { text: scheme + userinfo + host + p.text + q.text + f.text, secret: secret || p.secret || q.secret || f.secret };
}

/**
 * `Server=db;Password=x;` style strings.
 * @param {string} value
 */
function connectionString(value) {
  const parts = value.split(/([;&])/).map((part) => {
    if (/^[;&]?$/.test(part.trim())) return shown(part);
    const m = part.match(/^(\s*([A-Za-z_][\w ]*?)\s*=)([\s\S]*)$/);
    if (!m) return hidden;
    const plain = /^(server|host|port|database|db|data source|initial catalog)$/i.test(m[2]);
    // A plain key's value is one word; more than that is a command, not a host name.
    return wrap(m[1], plain && !/\s/.test(m[3].trim()) ? atom(m[3]) : unlessPure(m[3]));
  });
  return combine(parts, "");
}

/**
 * `Name: value` as passed to a header flag: the value is always hidden unless referenced.
 * @param {string} value
 */
function header(value) {
  const m = value.match(HEADER);
  return m ? wrap(`${m[1]}:${m[2]}`, unlessPure(m[3])) : unlessPure(value);
}

/**
 * One value: an argument, a word of a shell string, an env or header value.
 * @param {string} value
 * @returns {Redaction}
 */
function word(value) {
  if (isPure(value)) return shown(value);
  if (TOKEN_PREFIX.test(residue(value))) return hidden;

  const match = value.match(HEADER);
  if (match && !match[3].startsWith("//") && (match[2] || isSecretName(match[1]))) return header(value);

  const spaced = /\s/.test(value);
  // `--password=two words`: the name covers the whole value, not just its first word.
  const assigned = spaced && value.match(ASSIGNED);
  if (assigned && isSecretName(assigned[1]) && !isPure(assigned[2].split(/\s/)[0])) {
    return wrap(`${assigned[1]}=`, unlessPure(assigned[2]));
  }
  const headerFlag = value.match(/^((?:-H|--headers?)=)([\s\S]*)$/);
  if (spaced && headerFlag) return wrap(headerFlag[1], header(headerFlag[2]));

  if (PATH_START.test(value) && !/\s-|=|:\/\//.test(value)) {
    const last = /** @type {string} */ (value.split(/\s+/).at(-1));
    if ((!spaced || /[\\/]/.test(last)) && looksLikeName(residue(value))) return shown(value);
    if (!spaced) return hidden;
  }
  // Flags mean a shell command, which is read word by word below.
  if (/^\s*[A-Za-z_][\w ]*=[^\s]*.*[;&]/.test(value) && !/\s-/.test(value) && !SCHEME.test(value)) return connectionString(value);
  if (spaced) {
    // Quoting and pipes can't be parsed reliably without a shell: hide the lot.
    if (/["'\\`|<>]|\$\(/.test(value)) return hidden;
    return combine(list(value.trim().split(/\s+/), true), " ");
  }

  const scheme = value.match(SCHEME);
  if (scheme) {
    const prefix = value.slice(0, scheme.index);
    if (!prefix) return url(value);
    const assigned = prefix.match(/^(--?[\w-]+|[A-Za-z_]\w*)=$/);
    if (!assigned || isSecretName(assigned[1])) return hidden;
    return wrap(prefix, url(value.slice(scheme.index)));
  }

  const flag = value.match(/^(--?[A-Za-z][\w-]*)=([\s\S]*)$/);
  if (flag) {
    const [, name, v] = flag;
    // `-eTOKEN=x` style: the flag and the variable name are glued together.
    const glued = !name.startsWith("--") && name.length > 3;
    if (glued || isSecretName(name)) return wrap(`${name}=`, unlessPure(v));
    if (AMBIGUOUS_FLAG.test(name) && !isPlainForAmbiguousFlag(v)) return wrap(`${name}=`, unlessPure(v));
    if (atom(name).secret) return hidden;
    return wrap(`${name}=`, HEADER_FLAG.test(name) ? header(v) : word(v));
  }

  const pair = value.match(/^([A-Za-z_][\w.-]*=)([\s\S]*)$/);
  if (pair) {
    const plain = /^(true|false)?$/i.test(pair[2]) || (/^\d{1,5}$/.test(pair[2]) && !isSecretName(pair[1]));
    return wrap(pair[1], plain ? shown(pair[2]) : unlessPure(pair[2]));
  }

  return atom(value);
}

/**
 * A command line, where a flag changes what the next word means.
 * @param {string[]} words
 * @returns {Redaction[]}
 */
function list(words, inShell = false, redis = false) {
  /** @type {Redaction[]} */
  const out = [];
  let hideRest = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prev = i > 0 ? words[i - 1] : "";
    const isFlag = /^--?[A-Za-z][\w-]*(=|$)/.test(w);
    if (hideRest || (redis && REDIS_PASSWORD_FLAG.test(prev))) out.push(unlessPure(w));
    else if (FLAG.test(prev) && !prev.startsWith("--no-") && isSecretName(prev) && !isFlag) out.push(unlessPure(w));
    else if (HEADER_FLAG.test(prev)) out.push(header(w));
    else if (!isFlag && (HEADER_FLAG_WITH_NAME.test(prev) || (HEADER_FLAG.test(words[i - 2] ?? "") && BARE_NAME.test(prev))))
      out.push(unlessPure(w));
    // `docker -e NAME` passes a variable through by name.
    else if (/^(-e|--env)$/.test(prev) && /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(w)) out.push(shown(w));
    else if (AMBIGUOUS_FLAG.test(prev) && !isFlag && !isPlainForAmbiguousFlag(w)) out.push(unlessPure(w));
    else if (/^(Bearer|Basic)$/i.test(prev)) out.push(unlessPure(w));
    else out.push(word(w));
    // In an unquoted shell string a header value can span several words.
    if (inShell && (HEADER_FLAG.test(w) || HEADER_FLAG_WITH_NAME.test(w) || (/^[\w-]+:$/.test(w) && isSecretName(w)))) hideRest = true;
    redis ||= REDIS_CLI.test(w);
  }
  return out;
}

/**
 * Masks `${...}` references, judges their defaults, runs `inspect`, restores them.
 * @param {string} value
 * @param {(masked: string) => Redaction} inspect
 * @returns {Redaction}
 */
function withReferences(value, inspect) {
  /** @type {string[]} */
  const refs = [];
  let secret = false;
  let masked = value.replaceAll(MARK, "").replaceAll(DEFAULTED, "");
  /** @type {(text: string) => string} */
  const restore = (text) => text.replace(MARKS, (_, i) => restore(refs[i]));
  for (let previous; previous !== masked; ) {
    previous = masked;
    masked = masked.replace(/\$\{([^{}]*)\}/g, (ref, /** @type {string} */ body) => {
      const fallback = body.match(/^([A-Za-z_]\w*)(:?[-=?+])([\s\S]*)$/);
      let display = ref;
      let mark = MARK;
      if (fallback) {
        const [, name, operator, def] = fallback;
        const inner = word(def);
        if (def && !isPure(def)) mark = DEFAULTED;
        if (mark === DEFAULTED && (isSecretName(name) || inner.secret)) {
          secret = true;
          display = `\${${name}${operator}${REDACTED}}`;
        }
      } else if (!/^((input|env):)?[\w.-]+$/.test(body)) {
        secret = true;
        display = REDACTED;
      }
      return `${mark}${refs.push(display) - 1}${mark}`;
    });
  }
  // A bare $VAR is a shell reference too.
  masked = masked.replace(/\$[A-Z_][A-Z0-9_]*(?![\w$])/g, (ref) => `${MARK}${refs.push(ref) - 1}${MARK}`);
  const result = inspect(masked);
  return { text: restore(result.text), secret: secret || result.secret };
}

/**
 * True if anything is left once references and an auth scheme are removed.
 * @param {unknown} value
 */
export function hasLiteral(value) {
  let found = false;
  const { secret } = withReferences(String(value), (masked) => {
    found = masked !== "" && !isPure(masked);
    return shown(masked);
  });
  return found || secret;
}

/** @type {(value: unknown) => Redaction} */
export const redactValue = (value) => withReferences(String(value), word);

/**
 * A whole argument vector. Non-strings can't be classified, so they are hidden.
 * @param {unknown[]} args
 * @param {unknown} [command]
 * @returns {Redaction[]}
 */
export function redactArgs(args, command = "") {
  /** @param {unknown} a */
  const isRedis = (a) => typeof a === "string" && REDIS_CLI.test(a);
  return args.map((a, i) => {
    if (typeof a !== "string" && typeof a !== "number") return hidden;
    // Two words of context: a flag, and the name it may have introduced.
    const before = args.slice(Math.max(0, i - 2), i).map(String);
    const redis = isRedis(command) || args.slice(0, i).some(isRedis);
    return withReferences(String(a), (masked) => /** @type {Redaction} */ (list([...before, masked], false, redis).at(-1)));
  });
}
