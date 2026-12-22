/**
 * The REAL rules of firebase/database.rules.json, applied by a small evaluator (same idea as the Firebase emulator,
 * without Java): makeDb(tree).read(path, auth) and .write(method, path, body, auth).
 */
const fs = require('fs');
const path = require('path');

const RULES = JSON.parse(fs.readFileSync(path.join(__dirname, '../../database.rules.json'), 'utf8')).rules;
/* eslint-disable no-extend-native */
String.prototype.matches = function (re) { return re.test(String(this)); };
String.prototype.beginsWith = function (x) { return String(this).startsWith(x); };
String.prototype.contains = function (x) { return String(this).includes(x); };

const parts = (p) => p.split('/').filter(Boolean);
const getAt = (tree, p) => parts(p).reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), tree);
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
function setAt(tree, p, v) {
  const ks = parts(p); let n = tree;
  for (const k of ks.slice(0, -1)) { if (!n[k] || typeof n[k] !== 'object') n[k] = {}; n = n[k]; }
  if (v === null || v === undefined) delete n[ks.at(-1)]; else n[ks.at(-1)] = v;
}
class Snap {
  constructor(tree, p) { this.tree = tree; this.p = parts(p); }
  val() { const v = getAt(this.tree, this.p.join('/')); return v === undefined ? null : v; }
  exists() { return this.val() !== null; }
  isNumber() { return typeof this.val() === 'number'; }
  isString() { return typeof this.val() === 'string'; }
  isBoolean() { return typeof this.val() === 'boolean'; }
  hasChild(k) { return this.child(k).exists(); }
  hasChildren(ks) { const v = this.val(); if (!ks) return !!v && typeof v === 'object'; return ks.every((k) => this.child(k).exists()); }
  child(k) { return new Snap(this.tree, [...this.p, ...parts(String(k))].join('/')); }
  parent() { return new Snap(this.tree, this.p.slice(0, -1).join('/')); }
}
const evalExpr = (expr, ctx) => {
  if (expr === true || expr === false) return expr;
  const names = Object.keys(ctx);
  // eslint-disable-next-line no-new-func
  return !!Function(...names, `return (${expr});`)(...names.map((k) => ctx[k]));
};
/** Walks the rules along a path; calls visit(node, pathSoFar, vars) at each level. */
function walkRules(p, visit) {
  let node = RULES; const vars = {}; const ks = parts(p);
  for (let i = 0; i <= ks.length; i++) {
    if (!node) return;
    if (visit(node, ks.slice(0, i).join('/'), { ...vars })) return true;
    if (i === ks.length) return;
    const k = ks[i];
    if (node[k]) node = node[k];
    else { const v = Object.keys(node).find((x) => x.startsWith('$') && x !== '$other'); if (v) { vars[v] = k; node = node[v]; } else node = node.$other || null; }
  }
}

function makeDb(init) {
  let DB = clone(init);
  const ctx = (before, after, q, vars, auth) => ({ newData: new Snap(after, q), data: new Snap(before, q), now: Date.now(), auth, root: new Snap(before, ''), ...vars });
  return {
    get tree() { return DB; },
    read(p, auth) {
      return !!walkRules(p, (node, q, vars) => node['.read'] !== undefined && evalExpr(node['.read'], ctx(DB, DB, q, vars, auth)));
    },
    /** PUT / DELETE / PATCH (multi-path from any location), like the REST API. Returns true if accepted. */
    write(method, p, body, auth) {
      const before = clone(DB); const after = clone(DB);
      const targets = method === 'PATCH' ? Object.entries(body).map(([k, v]) => [`${p}/${k}`, v]) : [[p, method === 'DELETE' ? null : body]];
      for (const [q, v] of targets) setAt(after, q, clone(v));
      for (const [q] of targets) {
        const granted = walkRules(q, (node, at, vars) => node['.write'] !== undefined && evalExpr(node['.write'], ctx(before, after, at, vars, auth)));
        if (!granted) return false;
        let valid = true;
        const check = (x) => walkRules(x, (node, at, vars) => {
          if (at !== parts(x).join('/') || node['.validate'] === undefined || !new Snap(after, at).exists()) return false;
          if (!evalExpr(node['.validate'], ctx(before, after, at, vars, auth))) valid = false;
          return false;
        });
        const walk = (x) => { check(x); const v = getAt(after, x); if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(`${x}/${k}`); };
        const ks = parts(q); for (let i = 1; i < ks.length; i++) check(ks.slice(0, i).join('/'));
        walk(q);
        if (!valid) return false;
      }
      DB = after;
      return true;
    },
  };
}

module.exports = { RULES, makeDb, getAt };
