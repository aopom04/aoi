// ダッシュボードの「dash」の代わりをする小さな仕組み（このサイト用）
(function () {
  const loaders = {}, calcs = {}, draws = {}, cache = {}, onDataFns = [];
  let raw = null, failed = null;
  const parseCsv = (text) => {
    const out = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; }
      else if (c !== '\r') f += c;
    }
    if (f !== '' || row.length) { row.push(f); out.push(row); }
    const cols = out[0].map((h) => h.replace(/^﻿/, ''));
    return out.slice(1).filter((r) => r.some((x) => x !== '')).map((r) => Object.fromEntries(cols.map((h, i) => [h, r[i] === '' || r[i] == null ? null : r[i]])));
  };
  const get = (name) => {
    if (name in cache) return cache[name];
    let v;
    if (loaders[name]) v = loaders[name].fn({answer: raw[name], items: []}).data;
    else if (calcs[name]) v = calcs[name].fn(...calcs[name].inputs.map(get));
    else if (raw && name in raw) v = parseCsv(raw[name]);
    else v = [];
    return (cache[name] = v);
  };
  const runDraw = (name) => {
    const fn = draws[name]; if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => { try { fn(el); } catch (e) { console.error(name, e); } });
  };
  window.dash = {
    loader: (name, def) => { loaders[name] = def; },
    calc: (name, def) => { calcs[name] = def; },
    data: (name) => {
      if (failed) return {status: 'error', data: null, error: failed};
      if (!raw) return {status: 'loading', data: null};
      try { return {status: 'ok', data: get(name)}; } catch (e) { console.error(name, e); return {status: 'error', data: null, error: e}; }
    },
    draw: (name, fn) => { if (fn) { draws[name] = fn; if (raw) runDraw(name); } else runDraw(name); },
    onData: (fn) => { onDataFns.push(fn); if (raw) fn(); },
    setLink: (id) => { try { history.replaceState(null, '', '#' + id); } catch (e) { location.hash = id; } }
  };
  window.dashStart = async (files) => {
    try {
      const entries = await Promise.all(Object.entries(files).map(async ([k, url]) => {
        const r = await fetch(url + '?v=' + Date.now()); if (!r.ok) throw new Error(url); return [k, await r.text()];
      }));
      raw = Object.fromEntries(entries);
    } catch (e) { failed = e; }
    onDataFns.forEach((f) => f());
    Object.keys(draws).forEach(runDraw);
  };
})();
