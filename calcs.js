dash.loader('kaitou', {
  description: 'Googleドライブから書き出した「回答」シート（一番左のシート）のCSVを、1回答1行に直したもの',
  fn: ({answer, items}) => {
    const strs = [];
    const walk = (v, d) => {
      if (d > 6 || v == null) return;
      if (typeof v === 'string') { strs.push(v); return; }
      if (Array.isArray(v)) { v.forEach((x) => walk(x, d + 1)); return; }
      if (typeof v === 'object') Object.values(v).forEach((x) => walk(x, d + 1));
    };
    walk(answer, 0); walk(items, 0);
    const asCsv = (s) => {
      if (s.includes('タイムスタンプ')) return s;
      const b = s.replace(/\s/g, '');
      if (b.length < 40 || !/^[A-Za-z0-9+/=_-]+$/.test(b)) return null;
      try {
        const bin = atob(b.replace(/-/g, '+').replace(/_/g, '/'));
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        const t = new TextDecoder('utf-8').decode(bytes);
        return t.includes('タイムスタンプ') ? t : null;
      } catch (e) { return null; }
    };
    let text = null;
    for (const s of strs) { text = asCsv(s); if (text) break; }
    if (!text) throw new Error('日報の「回答」シートを読めませんでした。スプレッドシートの一番左が「回答」シートか確認してください');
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
    const columns = out[0].map((h) => h.replace(/^﻿/, ''));
    const data = out.slice(1).filter((r) => r.some((x) => x !== '')).map((r) => Object.fromEntries(columns.map((h, i) => [h, r[i] === '' || r[i] == null ? null : r[i]])));
    return {data, columns};
  }
});

dash.calc('rows', {
  title: '日報（整形済み）',
  description: 'フォーム回答を1日報1行に整えたもの。0〜5時の送信は前日扱い。月は締め日の翌日から次の月に切り替わる（締め日の指定がない月は月末締め）',
  inputs: ['kaitou'],
  fn: (kaitou) => {
    // 締め日の指定（月: その月の最終日）。書いていない月は月末締め
    const CLOSE = {'2026-12': '2026-12-29'};
    const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
    const closeOf = (y, m) => CLOSE[iso(y, m, 1).slice(0, 7)] || iso(y, m + 1, 0);
    const periodOf = (day) => {
      const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)) - 1;
      let k = m - 1;
      while (day > closeOf(y, k)) k++;
      const p = closeOf(y, k - 1);
      return {month: iso(y, k, 1).slice(0, 7), mStart: iso(Number(p.slice(0, 4)), Number(p.slice(5, 7)) - 1, Number(p.slice(8, 10)) + 1), mEnd: closeOf(y, k)};
    };
    return kaitou.map((r) => {
    const [d, t] = String(r['タイムスタンプ'] || '').split(' ');
    const [y, m, dd] = (d || '').split('/').map(Number);
    const h = Number(String(t || '12').split(':')[0]);
    const day = new Date(Date.UTC(y, m - 1, dd - (h < 5 ? 1 : 0))).toISOString().slice(0, 10);
    const n = (k) => Number(r[k]) || 0;
    return {
      day, ...periodOf(day), name: r['名前'],
      posts: n('動画投稿数(TikTok)') + n('動画投稿数(Instagram)'),
      ttPosts: n('動画投稿数(TikTok)'), igPosts: n('動画投稿数(Instagram)'),
      reach: n('リーチ数'),
      prof: n('プロフ表示回数(TikTok)') + n('プロフ表示回数(Instagram)'),
      dm: n('動画からのDM獲得数（TikTok）') + n('動画からのDM獲得数（Instagram）'),
      sched: n('日程確定数'), bridge: n('ブリッジ数'), rapo: n('ラポ数'), apo: n('本アポ数'), contract: n('契約数')
    };
    }).filter((r) => r.name && r.day);
  }
});

dash.calc('latest', {
  title: '直近の報告日のまとめ',
  description: '一番新しい報告日の人数・DM、直近7日とその前7日のDM、今月の契約とアポ',
  inputs: ['rows'],
  fn: (rows) => {
    const last = rows.reduce((a, r) => r.day > a ? r.day : a, '');
    const shift = (s, k) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
    const in14 = rows.filter((r) => r.day > shift(last, -14) && r.day <= last);
    const active = [...new Set(in14.map((r) => r.name))];
    const today = rows.filter((r) => r.day === last);
    const rep = new Set(today.map((r) => r.name));
    const sum = (list, k) => list.reduce((a, r) => a + r[k], 0);
    const dm7 = sum(rows.filter((r) => r.day > shift(last, -7) && r.day <= last), 'dm');
    const dm7prev = sum(rows.filter((r) => r.day > shift(last, -14) && r.day <= shift(last, -7)), 'dm');
    const cur = rows.find((r) => r.day === last) || {};
    const mon = rows.filter((r) => r.month === cur.month);
    return [{
      day: last, month: cur.month, mStart: cur.mStart, reporters: rep.size, active: active.length,
      missingNames: active.filter((n) => !rep.has(n)).join('、'),
      dm: sum(today, 'dm'), dm7, dm7prev, dm7diff: dm7 - dm7prev,
      monthContract: sum(mon, 'contract'), monthApo: sum(mon, 'apo')
    }];
  }
});

dash.calc('members', {
  title: 'メンバー別・月別の合計',
  description: '月ごと・メンバーごとに日報を合計したもの',
  inputs: ['rows'],
  fn: (rows) => {
    const by = new Map();
    const ks = ['posts', 'ttPosts', 'igPosts', 'reach', 'prof', 'dm', 'sched', 'bridge', 'rapo', 'apo', 'contract'];
    for (const r of rows) {
      const key = r.month + '_' + r.name;
      const g = by.get(key) || Object.assign({key, month: r.month, name: r.name, dayset: new Set()}, Object.fromEntries(ks.map((k) => [k, 0])));
      for (const k of ks) g[k] += r[k];
      g.dayset.add(r.day); by.set(key, g);
    }
    return [...by.values()].map(({dayset, ...g}) => Object.assign(g, {days: dayset.size, schedRate: g.dm ? Math.round(g.sched / g.dm * 1000) / 10 : null}));
  }
});

dash.calc('funnel', {
  title: '月別ファネル',
  description: '月ごとのDM獲得→日程確定→ブリッジ→ラポ→アポ→契約の合計と、前の段からの通過率',
  inputs: ['rows'],
  fn: (rows) => {
    const stages = [['dm', 'DM獲得'], ['sched', '日程確定'], ['bridge', 'ブリッジ'], ['rapo', 'ラポ'], ['apo', 'アポ'], ['contract', '契約']];
    const months = [...new Set(rows.map((r) => r.month))];
    const out = [];
    for (const m of months) {
      const mr = rows.filter((r) => r.month === m);
      let prev = null;
      stages.forEach(([k, label], i) => {
        const value = mr.reduce((a, r) => a + r[k], 0);
        out.push({key: m + '_' + k, month: m, stage: label, order: i, value, rate: prev ? Math.round(value / prev * 1000) / 10 : null});
        prev = value;
      });
    }
    return out;
  }
});

dash.calc('profiles', {
  title: 'メンバー別の強みと課題',
  description: '報告率・投稿ペース・DM獲得力・DM→日程・アポ→契約と、動画のインサイト（平均視聴率・スキップ率・プロフ遷移率）をその月のチーム中央値と比べ、一番上回る指標を強み、一番下回る指標を課題にしたもの。スキップ率は低いほど良い。母数が少ない指標は比べない',
  inputs: ['rows', 'videos'],
  fn: (rows, videos) => {
    const last = rows.reduce((a, r) => r.day > a ? r.day : a, '');
    const r1 = (v) => Math.round(v * 10) / 10;
    const metrics = [
      {k: 'inputRate', label: '報告率', unit: '%', f: (g) => g.days / g.span * 100, ok: (g) => true},
      {k: 'postsPerDay', label: '投稿ペース', unit: '本/日', f: (g) => g.posts / g.days, ok: (g) => g.days >= 3},
      {k: 'dmPer10', label: 'DM獲得力', unit: '件/投稿10本', f: (g) => g.dm / g.posts * 10, ok: (g) => g.posts >= 5},
      {k: 'schedRate', label: 'DM→日程', unit: '%', f: (g) => g.sched / g.dm * 100, ok: (g) => g.dm >= 3},
      {k: 'closeRate', label: 'アポ→契約', unit: '%', f: (g) => g.contract / g.apo * 100, ok: (g) => g.apo >= 2},
      {k: 'viewRate', label: '平均視聴率', unit: '%', f: (g) => g.vr, ok: (g) => g.vn >= 3},
      {k: 'skipRate', label: 'スキップ率', unit: '%', f: (g) => g.sk, ok: (g) => g.sn >= 3, low: true},
      {k: 'profRate', label: 'プロフ遷移率', unit: '%', f: (g) => g.pr, ok: (g) => g.pn >= 3}
    ];
    const by = new Map();
    for (const r of rows) {
      const key = r.month + '_' + r.name;
      const g = by.get(key) || {key, month: r.month, name: r.name, mStart: r.mStart, mEnd: r.mEnd, dayset: new Set(), posts: 0, dm: 0, sched: 0, apo: 0, contract: 0};
      g.posts += r.posts; g.dm += r.dm; g.sched += r.sched; g.apo += r.apo; g.contract += r.contract;
      g.dayset.add(r.day); by.set(key, g);
    }
    const groups = [...by.values()].map((g) => {
      const span = Math.round((Date.parse(last < g.mEnd ? last : g.mEnd) - Date.parse(g.mStart)) / 86400000) + 1;
      const vs = (videos || []).filter((v) => v.name === g.name && v.day >= g.mStart && v.day <= g.mEnd);
      const avg = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
      const ar = vs.map((v) => v.avgRate).filter((v) => v != null), sk = vs.map((v) => v.skip).filter((v) => v != null), pr = vs.map((v) => v.profRate).filter((v) => v != null);
      return Object.assign(g, {days: g.dayset.size, span, vr: avg(ar), vn: ar.length, sk: avg(sk), sn: sk.length, pr: avg(pr), pn: pr.length});
    });
    const median = (a) => { const s = a.slice().sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
    const med = {};
    for (const m of new Set(groups.map((g) => g.month))) {
      const gs = groups.filter((g) => g.month === m && g.days >= 3);
      med[m] = Object.fromEntries(metrics.map((x) => [x.k, median(gs.filter(x.ok).map(x.f))]));
    }
    return groups.map((g) => {
      const out = {key: g.key, month: g.month, name: g.name, days: g.days};
      const scored = [];
      for (const x of metrics) {
        const v = x.ok(g) && g.days >= 1 ? x.f(g) : null;
        out[x.k] = v == null ? null : r1(v);
        const md = med[g.month][x.k];
        if (v != null && md) scored.push({x, v, md, ratio: x.low ? (v ? md / v : 2) : v / md});
      }
      const say = (s) => `${s.x.label} ${r1(s.v)}${s.x.unit}（チーム中央値 ${r1(s.md)}）`;
      if (g.days < 3) { out.strength = 'データ不足（報告3日未満）'; out.issue = 'まず毎日の報告から'; return out; }
      const best = scored.slice().sort((a, b) => b.ratio - a.ratio)[0];
      const worst = scored.slice().sort((a, b) => a.ratio - b.ratio)[0];
      out.strength = best && best.ratio >= 1.1 ? say(best) : '目立つ強みはまだなし';
      out.issue = worst && worst.ratio <= 0.9 && worst !== best ? say(worst) : '大きな課題なし';
      return out;
    });
  }
});

dash.calc('daily2', {
  title: '日別のチーム合計（投稿・DM・ブリッジ）',
  description: '報告日ごとの動画投稿数・DM獲得数・ブリッジ数と報告人数',
  inputs: ['rows'],
  fn: (rows) => {
    const by = new Map();
    for (const r of rows) {
      const g = by.get(r.day) || {day: r.day, posts: 0, dm: 0, bridge: 0, names: new Set()};
      g.posts += r.posts; g.dm += r.dm; g.bridge += r.bridge; g.names.add(r.name); by.set(r.day, g);
    }
    return [...by.values()].sort((a, b) => a.day < b.day ? -1 : 1).map(({names, ...g}) => Object.assign(g, {reporters: names.size}));
  }
});

dash.calc('plat7', {
  title: '媒体別・メンバー別（直近7日）',
  description: '直近の報告日までの7日間の、TikTok・Instagram別の投稿・プロフ表示・DM獲得の合計。最後の行はチーム合計',
  inputs: ['kaitou'],
  fn: (kaitou) => {
    const dayOf = (ts) => { const [d, t] = String(ts || '').split(' '); const [y, m, dd] = (d || '').split('/').map(Number); const h = Number(String(t || '12').split(':')[0]); return new Date(Date.UTC(y, m - 1, dd - (h < 5 ? 1 : 0))).toISOString().slice(0, 10); };
    const rs = kaitou.filter((r) => r['名前'] && r['タイムスタンプ']).map((r) => ({day: dayOf(r['タイムスタンプ']), r}));
    const last = rs.reduce((a, x) => x.day > a ? x.day : a, '');
    const x = new Date(last + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - 7); const from = x.toISOString().slice(0, 10);
    const cols = {ttPosts: '動画投稿数(TikTok)', igPosts: '動画投稿数(Instagram)', ttProf: 'プロフ表示回数(TikTok)', igProf: 'プロフ表示回数(Instagram)', ttDm: '動画からのDM獲得数（TikTok）', igDm: '動画からのDM獲得数（Instagram）'};
    const zero = () => Object.fromEntries(Object.keys(cols).map((k) => [k, 0]));
    const by = new Map();
    const tot = Object.assign({key: 'チーム合計', name: 'チーム合計'}, zero());
    for (const {day, r} of rs) {
      if (day <= from || day > last) continue;
      const name = r['名前'];
      const g = by.get(name) || Object.assign({key: name, name}, zero());
      for (const [k, c] of Object.entries(cols)) { const v = Number(r[c]) || 0; g[k] += v; tot[k] += v; }
      by.set(name, g);
    }
    const out = [...by.values()].map((g) => Object.assign(g, {dm: g.ttDm + g.igDm}));
    out.sort((a, b) => b.dm - a.dm || (b.ttPosts + b.igPosts) - (a.ttPosts + a.igPosts));
    out.push(Object.assign(tot, {dm: tot.ttDm + tot.igDm}));
    return out.map((g) => Object.assign(g, {from: from, to: last}));
  }
});

dash.calc('videos', {
  title: '前日に投稿した動画のインサイト',
  description: '日報に入力された前日投稿の動画の数字（Instagram 6項目・TikTok 5項目）と、そこから出した%。合格ラインは、平均視聴率が30秒以下の動画で60%・31秒以上で50%、スキップ率が50%以下。列名に「Instagram」「TikTok」が入っている欄を読む',
  inputs: ['kaitou'],
  fn: (kaitou) => {
    const cols = Object.keys(kaitou[0] || {});
    const isIg = (c) => /Instagram|インスタ/i.test(c), isTt = (c) => /TikTok|ティックトック/i.test(c);
    const find = (plat, word) => cols.find((c) => c.includes(word) && (plat === 'ig' ? isIg(c) : isTt(c)));
    const spec = {
      Instagram: {len: find('ig', '動画の長さ'), views: find('ig', '閲覧数'), avg: find('ig', '平均再生時間') || find('ig', '平均視聴時間'), skip: find('ig', 'スキップ率'), prof: find('ig', 'プロフィールへのアクセス'), follow: find('ig', 'フォロー数')},
      TikTok: {len: find('tt', '動画の長さ'), views: find('tt', '動画視聴数'), avg: find('tt', '平均視聴時間'), full: find('tt', 'フル視聴'), follow: find('tt', '新しいフォロワー')}
    };
    const dayOf = (ts) => { const [d, t] = String(ts || '').split(' '); const [y, m, dd] = (d || '').split('/').map(Number); const h = Number(String(t || '12').split(':')[0]); return new Date(Date.UTC(y, m - 1, dd - (h < 5 ? 1 : 0))).toISOString().slice(0, 10); };
    const num = (r, c) => { if (!c) return null; const v = Number(String(r[c] ?? '').replace(/[,%秒\s]/g, '')); return Number.isFinite(v) && String(r[c] ?? '').trim() !== '' ? v : null; };
    const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
    const out = [], seen = new Set();
    for (const r of kaitou) {
      if (!r['名前'] || !r['タイムスタンプ']) continue;
      const day = dayOf(r['タイムスタンプ']);
      for (const [platform, s] of Object.entries(spec)) {
        if (!s.len || !s.views || !s.avg) continue;
        const len = num(r, s.len), views = num(r, s.views), avg = num(r, s.avg);
        if (!len || !views) continue;
        const line = len <= 30 ? 60 : 50;
        const avgRate = avg == null ? null : r1(avg / len * 100);
        const skip = platform === 'Instagram' ? num(r, s.skip) : null;
        const full = platform === 'TikTok' ? num(r, s.full) : null;
        const prof = platform === 'Instagram' ? num(r, s.prof) : null;
        const follow = num(r, s.follow);
        let key = day + '_' + r['名前'] + '_' + platform;
        if (seen.has(key)) key += '_2';
        seen.add(key);
        out.push({
          key, day, name: r['名前'], platform,
          len, views, avgSec: avg, avgRate, line,
          pass: avgRate == null ? '—' : avgRate >= line ? '合格' : '未達',
          skip, skipPass: skip == null ? '—' : skip <= 50 ? '合格' : '未達', full,
          prof, profRate: prof == null ? null : r2(prof / views * 100),
          follow, followRate: follow == null ? null : r2(follow / views * 100)
        });
      }
    }
    return out;
  }
});

dash.calc('videoSum', {
  title: '前日の動画・媒体別のまとめ',
  description: '一番新しい報告日の動画について、媒体ごとの本数・平均視聴率の合格本数・平均視聴率の平均・再生数の合計',
  inputs: ['videos'],
  fn: (videos) => {
    const last = videos.reduce((a, v) => v.day > a ? v.day : a, '');
    return ['Instagram', 'TikTok'].map((p) => {
      const vs = videos.filter((v) => v.day === last && v.platform === p);
      const rated = vs.filter((v) => v.avgRate != null);
      return {platform: p, day: last, count: vs.length, passCount: vs.filter((v) => v.pass === '合格').length,
        avgRate: rated.length ? Math.round(rated.reduce((a, v) => a + v.avgRate, 0) / rated.length * 10) / 10 : null,
        views: vs.reduce((a, v) => a + v.views, 0)};
    });
  }
});

dash.calc('cmp', {
  title: '前日・7日前との比較（チーム合計）',
  description: '直近の報告日の動画投稿・DM獲得・ブリッジを、前日と7日前（先週の同じ曜日）と比べたもの。直近7日の合計とその前7日の合計も',
  inputs: ['daily2'],
  fn: (daily2) => {
    const last = daily2.reduce((a, d) => d.day > a ? d.day : a, '');
    const shift = (s, k) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
    const at = (day, k) => { const d = daily2.find((r) => r.day === day); return d ? d[k] : 0; };
    const sum = (k, a, b) => daily2.filter((r) => r.day > a && r.day <= b).reduce((s, r) => s + r[k], 0);
    return [['posts', '動画投稿', '本'], ['dm', 'DM獲得', '件'], ['bridge', 'ブリッジ', '件']].map(([k, label, unit]) => ({
      metric: k, label, unit, day: last,
      today: at(last, k), prev1: at(shift(last, -1), k), prev7: at(shift(last, -7), k),
      sum7: sum(k, shift(last, -7), last), sumPrev7: sum(k, shift(last, -14), shift(last, -7))
    }));
  }
});

dash.calc('platCmp', {
  title: '媒体別・直近7日とその前7日',
  description: 'TikTok・Instagram別の投稿とDM獲得の、直近7日とその前7日の合計（頭にpが付く列がその前7日）。メンバー別と、最後の行はチーム合計',
  inputs: ['kaitou'],
  fn: (kaitou) => {
    const dayOf = (ts) => { const [d, t] = String(ts || '').split(' '); const [y, m, dd] = (d || '').split('/').map(Number); const h = Number(String(t || '12').split(':')[0]); return new Date(Date.UTC(y, m - 1, dd - (h < 5 ? 1 : 0))).toISOString().slice(0, 10); };
    const shift = (s, k) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
    const rs = kaitou.filter((r) => r['名前'] && r['タイムスタンプ']).map((r) => ({day: dayOf(r['タイムスタンプ']), r}));
    const last = rs.reduce((a, x) => x.day > a ? x.day : a, '');
    const a7 = shift(last, -7), a14 = shift(last, -14);
    const cols = {TtPosts: '動画投稿数(TikTok)', IgPosts: '動画投稿数(Instagram)', TtDm: '動画からのDM獲得数（TikTok）', IgDm: '動画からのDM獲得数（Instagram）'};
    const blank = (key) => { const o = {key, name: key}; for (const k of Object.keys(cols)) { o[k[0].toLowerCase() + k.slice(1)] = 0; o['p' + k] = 0; } return o; };
    const by = new Map(), tot = blank('チーム合計');
    for (const {day, r} of rs) {
      const cur = day > a7 && day <= last, prev = day > a14 && day <= a7;
      if (!cur && !prev) continue;
      const name = r['名前'];
      const g = by.get(name) || blank(name);
      for (const [k, c] of Object.entries(cols)) {
        const v = Number(r[c]) || 0, f = cur ? k[0].toLowerCase() + k.slice(1) : 'p' + k;
        g[f] += v; tot[f] += v;
      }
      by.set(name, g);
    }
    return [...by.values(), tot].map((g) => Object.assign(g, {dm: g.ttDm + g.igDm, pDm: g.pTtDm + g.pIgDm}));
  }
});

dash.calc('weekPosts', {
  title: '週ごと・メンバー別の動画投稿',
  description: '月曜はじまりの週ごとに、曜日別の動画投稿数をTikTokとInstagramに分けたもの。報告がない日は null、最新の報告日より先の日は空文字。その週か前の週に報告がある人を出す',
  inputs: ['rows'],
  fn: (rows) => {
    const shift = (s, k) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
    const monday = (s) => shift(s, -((new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7));
    const last = rows.reduce((a, r) => r.day > a ? r.day : a, '');
    const by = new Map();
    for (const r of rows) {
      const k = r.day + '_' + r.name;
      const g = by.get(k) || {tt: 0, ig: 0};
      g.tt += r.ttPosts; g.ig += r.igPosts; by.set(k, g);
    }
    const out = [];
    for (const week of [...new Set(rows.map((r) => monday(r.day)))].sort()) {
      const days = [0, 1, 2, 3, 4, 5, 6].map((i) => shift(week, i));
      const names = [...new Set(rows.filter((r) => r.day >= shift(week, -7) && r.day <= days[6]).map((r) => r.name))];
      for (const name of names) {
        const cell = (f) => days.map((d) => { const g = by.get(d + '_' + name); return g ? g[f] : d > last ? '' : null; });
        const tt = cell('tt'), ig = cell('ig');
        const sum = (l) => l.reduce((a, v) => a + (Number(v) || 0), 0);
        out.push({key: week + '_' + name, week, days, name, tt, ig, ttSum: sum(tt), igSum: sum(ig)});
      }
    }
    return out;
  }
});

dash.calc('dailyPerson', {
  title: '日別・メンバー別（投稿・DM・ブリッジ）',
  description: '報告日ごと・メンバーごとの動画投稿数・DM獲得数・ブリッジ数',
  inputs: ['rows'],
  fn: (rows) => {
    const by = new Map();
    for (const r of rows) {
      const key = r.day + '_' + r.name;
      const g = by.get(key) || {key, day: r.day, name: r.name, posts: 0, dm: 0, bridge: 0};
      g.posts += r.posts; g.dm += r.dm; g.bridge += r.bridge; by.set(key, g);
    }
    return [...by.values()].sort((a, b) => a.day < b.day ? -1 : 1);
  }
});

dash.calc('cmpPerson', {
  title: '前日・7日前との比較（メンバー別）',
  description: 'チームの直近の報告日を基準に、メンバーごとの動画投稿・DM獲得・ブリッジを前日・7日前と比べたもの。直近7日とその前7日の合計も。報告がない日は0として数える',
  inputs: ['dailyPerson'],
  fn: (dailyPerson) => {
    const last = dailyPerson.reduce((a, d) => d.day > a ? d.day : a, '');
    const shift = (s, k) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
    const out = [];
    for (const name of [...new Set(dailyPerson.map((d) => d.name))]) {
      const mine = dailyPerson.filter((d) => d.name === name);
      const at = (day, k) => { const d = mine.find((r) => r.day === day); return d ? d[k] : 0; };
      const sum = (k, a, b) => mine.filter((r) => r.day > a && r.day <= b).reduce((s, r) => s + r[k], 0);
      for (const [k, unit] of [['posts', '本'], ['dm', '件'], ['bridge', '件']]) {
        out.push({key: name + '_' + k, name, metric: k, unit, day: last,
          today: at(last, k), prev1: at(shift(last, -1), k), prev7: at(shift(last, -7), k),
          sum7: sum(k, shift(last, -7), last), sumPrev7: sum(k, shift(last, -14), shift(last, -7))});
      }
    }
    return out;
  }
});

dash.calc('diag', {
  title: '課題タイプ診断（直近30日）',
  description: '直近30日の1本あたりの再生（動画のインサイトが3本以上あれば閲覧数、なければ日報のリーチ）と、再生1万あたりのDMを、チームの中央値と比べて4タイプに分けたもの。報告7日以上の人だけ。次にやることはタイプと、インサイトがある場合はスキップ率・平均視聴率・プロフ遷移率で決める',
  inputs: ['rows', 'videos'],
  fn: (rows, videos) => {
    const last = rows.reduce((a, r) => r.day > a ? r.day : a, '');
    const x = new Date(last + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - 30); const from = x.toISOString().slice(0, 10);
    const r0 = (v) => Math.round(v), r1 = (v) => Math.round(v * 10) / 10;
    const median = (a) => { const s = a.slice().sort((p, q) => p - q); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
    const by = new Map();
    for (const r of rows) {
      if (r.day <= from || r.day > last) continue;
      const g = by.get(r.name) || {name: r.name, days: new Set(), posts: 0, reach: 0, dm: 0};
      g.days.add(r.day); g.posts += r.posts; g.reach += r.reach; g.dm += r.dm; by.set(r.name, g);
    }
    const ppl = [...by.values()].filter((g) => g.days.size >= 7 && g.posts > 0).map((g) => {
      const vs = (videos || []).filter((v) => v.name === g.name && v.day > from && v.day <= last);
      const useV = vs.length >= 3;
      const avg = (k) => { const a = vs.map((v) => v[k]).filter((v) => v != null); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; };
      const views = useV ? vs.reduce((s, v) => s + v.views, 0) : g.reach;
      const perPost = useV ? views / vs.length : g.reach / g.posts;
      return {name: g.name, days: g.days.size, posts: g.posts, dm: g.dm, useV, perPost, dmPer1man: views ? g.dm / views * 10000 : 0,
        skip: useV ? avg('skip') : null, avgRate: useV ? avg('avgRate') : null, line: useV ? avg('line') : null, profRate: useV ? avg('profRate') : null,
        postsPerDay: g.posts / g.days.size};
    });
    const medV = median(ppl.map((p) => p.perPost)), medD = median(ppl.map((p) => p.dmPer1man));
    const best = ppl.filter((p) => p.perPost >= medV && p.dmPer1man >= medD && p.dm > 0).sort((a, b) => b.dm - a.dm)[0];
    const model = best ? best.name + 'さん' : '伸びている人';
    return ppl.map((p) => {
      const seen = p.perPost >= medV, conv = p.dmPer1man >= medD && p.dm > 0;
      const type = seen && conv ? 'A' : seen ? 'B' : conv ? 'C' : 'D';
      const label = {
        A: 'よく見られて、DMにもつながる',
        B: 'よく見られるが、DMにつながらない',
        C: '見られる数は少ないが、DMにつながる',
        D: '見られる数も、DMも少ない'
      }[type];
      let acts;
      if (type === 'A') acts = ['伸びた動画の台本を1本、チームに共有する（冒頭・構成・最後の一言）', 'プロフィールと固定投稿の作り方を、ほかのメンバーに見せる', '今の投稿ペース（1日' + r1(p.postsPerDay) + '本）を続ける'];
      if (type === 'B') {
        acts = (p.profRate != null && p.profRate < 2)
          ? ['動画の最後に「続きはプロフで」など、プロフに来る理由を一言入れる', 'キャプションの1行目で、誰の・どんな悩みの動画かを書く', '自分の動画の「最後の5秒」を見直し、プロフに来たくなる一言を自分の言葉で入れる']
          : ['プロフィール1行目を「誰の・何の悩みを解決するか」に書き直す', '固定投稿3本を、DMにつながる内容（実績・ビフォーアフター・よくある質問）にする', '動画とキャプションの最後に「〇〇とDMしてね」のキーワードを入れる'];
      }
      if (type === 'C') {
        acts = [];
        if (p.skip != null && p.skip > 50) acts.push('冒頭2秒にテロップで「結論か悩み」を出す（スキップ率 ' + r1(p.skip) + '%）');
        else acts.push('冒頭2秒にテロップで「結論か悩み」を出す');
        if (p.avgRate != null && p.line != null && p.avgRate < p.line) acts.push('動画を短くするか、中盤のテンポを上げる（平均視聴率 ' + r1(p.avgRate) + '%）');
        else acts.push('自分の動画か、ほかの伸びているアカウントの動画から1本選び、「冒頭3秒」がなぜ効いたかを書き出して、次の1本に活かす');
        acts.push(p.postsPerDay < 2 ? '投稿をTikTok・インスタ各1本、毎日にそろえる（今は1日' + r1(p.postsPerDay) + '本）' : 'トレンドの音源・お題を週2本入れる');
      }
      if (type === 'D') acts = ['1on1で、次の1本の台本を一緒に作る', '自分の動画か、ほかの伸びているアカウントの動画から1本選び、「なぜ伸びたか」を書き出して、自分らしさを残したまま次の1本に活かす', 'プロフィール1行目を「誰の・何の悩みを解決するか」に書き直す'];
      const warn = medV && p.perPost > medV * 10 ? 'リーチの入力がアカウント全体の累計になっている可能性があります' : '';
      return {key: p.name, name: p.name, type, typeLabel: label,
        perPost: r0(p.perPost), dmPer1man: r1(p.dmPer1man), medPerPost: r0(medV), medDm: r1(medD), dm: p.dm, posts: p.posts,
        basis: (p.useV ? '動画1本あたり閲覧 ' : '投稿1本あたりリーチ ') + r0(p.perPost).toLocaleString() + '（中央値 ' + r0(medV).toLocaleString() + '）／ 再生1万あたりDM ' + r1(p.dmPer1man) + '（中央値 ' + r1(medD) + '）',
        mode: p.useV ? '動画のインサイトで判定' : '日報のリーチで仮判定',
        act1: acts[0], act2: acts[1], act3: acts[2], warn, from: from, to: last};
    });
  }
});

dash.calc('videoCmp', {
  title: '前日の動画と、その人の前回の動画の比較',
  description: '同じ人・同じ媒体で、一つ前に報告された動画の再生・平均視聴率・スキップ率',
  inputs: ['videos'],
  fn: (videos) => {
    const last = videos.reduce((a, v) => v.day > a ? v.day : a, '');
    return videos.filter((v) => v.day === last).map((v) => {
      const prev = videos.filter((p) => p.name === v.name && p.platform === v.platform && p.day < last).sort((a, b) => a.day < b.day ? 1 : -1)[0];
      return {key: v.key, prevDay: prev ? prev.day : null, prevViews: prev ? prev.views : null, prevAvgRate: prev ? prev.avgRate : null, prevSkip: prev ? prev.skip : null};
    });
  }
});

dash.calc('goal', {
  title: '今月の目標の進み具合',
  description: '目標（集客売上 月2000万円）に対する今月の集客売上・契約（売上シートの数字。なければ日報の契約×70万円）と残り。残りの契約件数は、残りの売上÷70万円。必要なDMは、売上シートの直近3か月（確定分）の「DM÷契約」×必要な契約件数。今月のDMは日報の合計',
  inputs: ['latest', 'rows', 'salesM'],
  fn: (latest, rows, salesM) => {
    const L = latest[0] || {};
    const GOAL = 2000, PRICE = 70, need = Math.ceil(GOAL / PRICE);
    const month = L.month || '';
    const md = (s) => Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10));
    const period = month ? Number(month.slice(5, 7)) + '月分（' + md(L.mStart) + '〜）・' : '';
    const sum = (list, k) => list.reduce((a, r) => a + r[k], 0);
    const cur = (salesM || []).find((r) => r.month === month);
    const sales = cur ? cur.sales : (L.monthContract || 0) * PRICE;
    const con = cur ? cur.contract : (L.monthContract || 0);
    const remainSales = Math.max(0, Math.round((GOAL - sales) * 10) / 10);
    const dm = sum(rows.filter((r) => r.month === month), 'dm');
    const base = (salesM || []).filter((r) => r.month < month && r.status === '確定').sort((a, b) => a.month < b.month ? -1 : 1).slice(-3);
    const bDm = sum(base, 'dm'), bCon = sum(base, 'contract');
    const dmPerCon = bCon ? Math.round(bDm / bCon * 10) / 10 : null;
    const needDm = bCon ? Math.ceil(need * bDm / bCon) : null;
    const ml = (m) => Number(m.slice(5, 7)) + '月';
    return [{month, need, contract: con, sales, remainSales, remain: Math.ceil(remainSales / PRICE), pct: Math.round(sales / GOAL * 1000) / 10,
      salesFrom: period + (cur ? '売上シート（' + cur.status + '）' : '日報の契約数×70万円'),
      dm, needDm, dmRemain: needDm == null ? null : Math.max(0, needDm - dm), dmPct: needDm ? Math.round(dm / needDm * 1000) / 10 : null,
      baseLabel: base.length ? ml(base[0].month) + '〜' + ml(base[base.length - 1].month) : null, dmPerCon}];
  }
});

dash.calc('salesM', {
  title: '月別の集客売上（売上シート）',
  description: 'TKM リアルタイム分析の月別の数字を整えたもの。DM→ブリッジ→アポ→クロージング→契約の通過率と、目標（月2000万円）に対する達成率',
  inputs: ['sales'],
  fn: (sales) => {
    const n = (v) => { const x = Number(String(v ?? '').replace(/[,%\s]/g, '')); return Number.isFinite(x) ? x : 0; };
    const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : null;
    return sales.map((r) => {
      const o = {month: String(r['月']), status: r['状態'], sales: n(r['集客売上（万円）']), dm: n(r['集客DM数']), bridge: n(r['集客ブリッジ数']),
        apo: n(r['集客アポ数']), clo: n(r['集客クロージング数']), contract: n(r['集客契約数']), unit: n(r['集客契約単価（万円）'])};
      return Object.assign(o, {key: o.month, goalPct: pct(o.sales, 2000), dmToBridge: pct(o.bridge, o.dm), bridgeToApo: pct(o.apo, o.bridge), apoToClo: pct(o.clo, o.apo), cloToCon: pct(o.contract, o.clo)});
    }).filter((r) => /^\d{4}-\d{2}$/.test(r.month)).sort((a, b) => a.month < b.month ? -1 : 1);
  }
});
