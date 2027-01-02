(function () {
  const AOI = ['#2F6DB3', '#00A39A', '#7A74C4'];
  const barEnd = (x0, x1, y, h) => { const r = Math.min(4, Math.max(0, x1 - x0) / 2, h / 2); return `M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z`; };
  const fmt = d3.format(',');
  const L = () => { const s = dash.data('latest'); return s.status === 'ok' && s.data && s.data[0] ? s.data[0] : null; };
  const unskel = (el, id) => { if (dash.data(id).status !== 'loading') el.classList.remove('dash-skeleton'); };
  const dayLabel = (v) => { const [y, m, d] = String(v).split('-'); return `${Number(m)}/${Number(d)}`; };
  const simple = (name, field, f) => dash.draw(name, (el) => {
    const r = L(); unskel(el, 'latest');
    el.textContent = r ? (f ? f(r[field]) : fmt(r[field])) : '—';
  });
  simple('lDay', 'day', dayLabel);
  simple('lRep', 'reporters'); simple('lAct', 'active'); simple('lDm', 'dm');
  simple('lDm7', 'dm7'); simple('lDm7p', 'dm7prev');
  simple('kRep', 'reporters'); simple('kAct', 'active'); simple('kDm7', 'dm7');
  simple('kCon', 'monthContract'); simple('kApo', 'monthApo');
  const tone = (v) => v > 0 ? 'ap2-good' : v < 0 ? 'ap2-bad' : '';
  dash.draw('lDir', (el) => {
    const r = L();
    el.textContent = !r ? '—' : r.dm7diff > 0 ? '増えています' : r.dm7diff < 0 ? '減っています' : '横ばいです';
    el.className = r ? tone(r.dm7diff) : '';
  });
  dash.draw('kDm7d', (el) => {
    const r = L();
    el.textContent = r ? (r.dm7diff > 0 ? '+' : '') + fmt(r.dm7diff) + '件' : '—';
    el.className = r ? tone(r.dm7diff) : '';
  });
  dash.draw('missing', (el) => {
    const r = L();
    el.replaceChildren();
    if (!r) return;
    const names = r.missingNames ? r.missingNames.split('、') : [];
    if (!names.length) { const li = document.createElement('li'); li.className = 'ok'; li.textContent = '全員報告済み'; el.append(li); return; }
    for (const n of names) { const li = document.createElement('li'); li.textContent = '未報告：' + n; el.append(li); }
  });

  window.APM2 = window.APM2 || null;
  const curMonth = () => {
    const s = dash.data('members');
    const months = s.status === 'ok' ? [...new Set(s.data.map((r) => r.month))].sort().reverse() : [];
    if (!window.APM2 || !months.includes(window.APM2)) window.APM2 = months[0] || null;
    return {month: window.APM2, months};
  };
  const mLabel = (m) => { if (!m) return '—'; const [y, mo] = String(m).split('-'); return `${y}年${Number(mo)}月`; };
  const redrawMonth = () => ['rank', 'funnel', 'members', 'profiles', 'mLabel1', 'mLabel2', 'mLabel3'].forEach((n) => dash.draw(n));
  dash.draw('mLabel3', (el) => { el.textContent = mLabel(curMonth().month); });
  dash.draw('profiles', (el) => {
    const s = dash.data('profiles');
    if (s.status !== 'loading') el.classList.remove('dash-skeleton');
    el.replaceChildren();
    if (s.status === 'error') { el.textContent = '強みと課題を読み込めませんでした'; return; }
    if (s.status !== 'ok') { el.textContent = '—'; return; }
    const {month} = curMonth();
    const list = s.data.filter((r) => r.month === month).sort((a, b) => b.days - a.days || (a.name < b.name ? -1 : 1));
    for (const r of list) {
      const card = document.createElement('div'); card.className = 'ap2-pc';
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = r.name;
      const sm = document.createElement('small'); sm.textContent = '報告 ' + r.days + '日'; nm.append(sm);
      card.append(nm);
      for (const [cls, label, field] of [['s', '強み', 'strength'], ['i', '課題', 'issue']]) {
        const row = document.createElement('div'); row.className = 'row';
        const tag = document.createElement('span'); tag.className = 'tag ' + cls; tag.textContent = label;
        const tx = document.createElement('span'); tx.textContent = r[field];
        tx.dataset.source = 'profiles'; tx.dataset.field = field; tx.dataset.where = 'key=' + r.key;
        row.append(tag, tx); card.append(row);
      }
      el.append(card);
    }
  });
  dash.draw('month', (sel) => {
    const {month, months} = curMonth();
    sel.replaceChildren(...months.map((m) => new Option(mLabel(m), m)));
    if (month) sel.value = month;
    sel.onchange = () => { window.APM2 = sel.value; redrawMonth(); };
  });
  dash.draw('mLabel1', (el) => { el.textContent = mLabel(curMonth().month); });
  dash.draw('mLabel2', (el) => { el.textContent = mLabel(curMonth().month); });

  const tipAt = (tip, el, ev, text, W) => {
    tip.textContent = text; tip.style.display = 'block';
    const [px, py] = d3.pointer(ev, el);
    tip.style.left = Math.max(0, Math.min(px + 10, W - tip.offsetWidth)) + 'px';
    tip.style.top = Math.max(0, py - 32) + 'px';
  };

  dash.draw('rank', (el) => {
    const s = dash.data('members');
    unskel(el, 'members');
    el.replaceChildren();
    if (s.status === 'error') { el.textContent = 'メンバー別の数字を読み込めませんでした'; return; }
    if (s.status !== 'ok') { el.textContent = '—'; return; }
    const {month} = curMonth();
    const data = s.data.filter((r) => r.month === month).sort((a, b) => b.dm - a.dm || b.contract - a.contract);
    if (!data.length) { el.textContent = 'この月の報告はありません'; return; }
    const W = el.clientWidth || 400, rowH = 28, m = {t: 4, r: 64, b: 4};
    const H = m.t + m.b + rowH * data.length;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'メンバー別のDM獲得数の横棒グラフ');
    const names = svg.append('g').selectAll('text').data(data).join('text').text((d) => d.name)
      .attr('x', 0).attr('y', (d, i) => m.t + i * rowH + rowH / 2).attr('dominant-baseline', 'middle');
    const lw = d3.max(names.nodes(), (n) => n.getComputedTextLength()) || 60;
    const x0 = lw + 10;
    const x = d3.scaleLinear().domain([0, Math.max(1, d3.max(data, (d) => d.dm))]).range([x0, W - m.r]);
    const tip = document.createElement('div'); tip.className = 'ap2-tip'; el.append(tip);
    const g = svg.append('g').selectAll('g').data(data).join('g').attr('transform', (d, i) => `translate(0,${m.t + i * rowH})`);
    g.append('path').attr('d', (d) => barEnd(x0, Math.max(x0 + 4, x(d.dm)), 6, rowH - 12))
      .style('fill', (d) => d.dm ? AOI[0] : 'var(--cds-chart-muted)');
    g.append('text').attr('x', (d) => Math.max(x0 + 4, x(d.dm)) + 6).attr('y', rowH / 2).attr('dominant-baseline', 'middle')
      .text((d) => d.dm);
    g.append('rect').attr('x', 0).attr('y', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, d) => tipAt(tip, el, ev, `${d.name}　DM ${d.dm}・日程 ${d.sched}・アポ ${d.apo}・契約 ${d.contract}`, W))
      .on('pointerleave', () => { tip.style.display = 'none'; });
  });

  dash.draw('funnel', (el) => {
    const s = dash.data('funnel');
    unskel(el, 'funnel');
    el.replaceChildren();
    if (s.status === 'error') { el.textContent = 'ファネルを読み込めませんでした'; return; }
    if (s.status !== 'ok') { el.textContent = '—'; return; }
    const {month} = curMonth();
    const rows = s.data.filter((r) => r.month === month).sort((a, b) => a.order - b.order);
    rows.forEach((r) => {
      if (r.rate != null) {
        const a = document.createElement('div'); a.className = 'ap2-arrow' + (r.rate < 50 ? ' low' : '');
        const pct = document.createElement('span'); pct.textContent = r.rate + '%';
        pct.dataset.source = 'funnel'; pct.dataset.field = 'rate'; pct.dataset.where = 'key=' + encodeURIComponent(r.key);
        a.append('↓ ', pct);
        el.append(a);
      }
      const box = document.createElement('div'); box.className = 'ap2-step';
      box.style.borderLeftColor = AOI[0];
      const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = r.stage;
      const val = document.createElement('span'); val.className = 'val'; val.textContent = fmt(r.value);
      val.dataset.source = 'funnel'; val.dataset.field = 'value'; val.dataset.where = 'key=' + encodeURIComponent(r.key);
      box.append(lab, val); el.append(box);
    });
  });

  const arrow = (cur, prev, higherBetter = true) => {
    const sp = document.createElement('span');
    if (cur == null || prev == null) return sp;
    const d = cur - prev;
    sp.textContent = d > 0 ? '↑' : d < 0 ? '↓' : '→';
    const good = d === 0 ? null : (d > 0) === higherBetter;
    sp.className = 'ap2-arw ' + (good == null ? 'ap2-flat' : good ? 'ap2-good' : 'ap2-bad');
    sp.setAttribute('aria-label', good == null ? '変わらず' : good ? '良くなった' : '悪くなった');
    return sp;
  };
  const mk = (text, src, field, where) => { const sp = document.createElement('span'); sp.textContent = text; sp.dataset.source = src; sp.dataset.field = field; sp.dataset.where = where; return sp; };
  const C = (metric) => { const s = dash.data('cmp'); return s.status === 'ok' ? s.data.find((r) => r.metric === metric) : null; };
  dash.draw('kDayDm', (el) => {
    const r = C('dm'); unskel(el, 'cmp'); el.replaceChildren();
    if (!r) { el.textContent = '—'; return; }
    el.append(mk(fmt(r.today), 'cmp', 'today', 'metric=dm'), ' ', arrow(r.today, r.prev1));
  });
  dash.draw('kDayCmp', (el) => {
    const r = C('dm'); el.replaceChildren();
    if (!r) { el.textContent = '—'; return; }
    el.append('前日 ', mk(fmt(r.prev1), 'cmp', 'prev1', 'metric=dm'), '件 ', arrow(r.today, r.prev1), '　7日前 ', mk(fmt(r.prev7), 'cmp', 'prev7', 'metric=dm'), '件 ', arrow(r.today, r.prev7));
  });
  dash.draw('kDm7a', (el) => { const r = L(); el.replaceChildren(); if (r) el.append(arrow(r.dm7, r.dm7prev)); });
  dash.draw('mixCmp', (el) => {
    const r = C(el.dataset.metric); el.replaceChildren();
    if (!r) { el.textContent = '—'; return; }
    const w = 'metric=' + r.metric;
    el.append(dayLabel(r.day) + '　', mk(fmt(r.today), 'cmp', 'today', w), r.unit,
      '　前日 ', mk(fmt(r.prev1), 'cmp', 'prev1', w), ' ', arrow(r.today, r.prev1),
      '　7日前 ', mk(fmt(r.prev7), 'cmp', 'prev7', w), ' ', arrow(r.today, r.prev7));
    el.append(document.createElement('br'), '直近7日 ', mk(fmt(r.sum7), 'cmp', 'sum7', w), r.unit, '（その前の7日 ', mk(fmt(r.sumPrev7), 'cmp', 'sumPrev7', w), '） ', arrow(r.sum7, r.sumPrev7));
  });
  const pct = (v) => v == null ? '—' : v + '%';
  const tdText = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };

  window.APV = window.APV || 'views';
  document.querySelectorAll('select[data-ctl="vSort"]').forEach((sel) => {
    sel.value = window.APV;
    sel.addEventListener('change', () => { window.APV = sel.value; dash.draw('videos'); });
  });
  dash.onData(() => {
    const s = dash.data('videos');
    const none = s.status === 'ok' && s.data.length === 0;
    document.querySelectorAll('[data-ctl="vEmpty"]').forEach((el) => { el.hidden = !none; });
    document.querySelectorAll('[data-ctl="vBody"]').forEach((el) => { el.hidden = none; });
  });
  dash.draw('vDay', (el) => {
    const s = dash.data('videoSum');
    el.textContent = s.status === 'ok' && s.data && s.data[0] && s.data[0].day ? dayLabel(s.data[0].day) + 'の報告分' : '—';
  });
  dash.draw('vSum', (el) => {
    const s = dash.data('videoSum');
    if (s.status !== 'loading') el.classList.remove('dash-skeleton');
    el.replaceChildren();
    if (s.status !== 'ok' || !s.data || !s.data[0] || !s.data[0].day) return;
    s.data.forEach((r, i) => {
      const card = document.createElement('div'); card.className = 'ap2-card';
      const h = document.createElement('h3'); h.textContent = r.platform + '・平均視聴率の平均';
      const big = document.createElement('div'); big.className = 'ap2-big'; big.textContent = pct(r.avgRate);
      big.dataset.source = 'videoSum'; big.dataset.field = 'avgRate'; big.dataset.row = String(i);
      const sub = document.createElement('div'); sub.className = 'ap2-sub';
      const pc = document.createElement('span'); pc.textContent = r.passCount; pc.dataset.source = 'videoSum'; pc.dataset.field = 'passCount'; pc.dataset.row = String(i);
      const ct = document.createElement('span'); ct.textContent = r.count; ct.dataset.source = 'videoSum'; ct.dataset.field = 'count'; ct.dataset.row = String(i);
      sub.append('合格 ', pc, ' ／ ', ct, ' 本');
      card.append(h, big, sub); el.append(card);
    });
  });
  dash.draw('videos', (tb) => {
    const s = dash.data('videos');
    tb.replaceChildren();
    if (s.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 11; td.textContent = '動画の数字を読み込めませんでした'; return; }
    if (s.status !== 'ok') return;
    const last = s.data.reduce((a, v) => v.day > a ? v.day : a, '');
    const rows = s.data.filter((v) => v.day === last);
    const k = window.APV;
    rows.sort((a, b) => (b[k] ?? -1) - (a[k] ?? -1));
    rows.forEach((v, i) => {
      const tr = tb.insertRow(); tr.dataset.key = v.key;
      tdText(tr, String(i + 1));
      tdText(tr, v.name); tdText(tr, v.platform);
      tdText(tr, fmt(v.views)); tdText(tr, fmt(v.len));
      tdText(tr, pct(v.avgRate)); tdText(tr, v.pass, v.pass === '合格' ? 'ap2-good' : v.pass === '未達' ? 'ap2-bad' : '');
      tdText(tr, v.platform === 'Instagram' ? pct(v.skip) : pct(v.full), v.platform === 'Instagram' && v.skip != null ? (v.skip <= 50 ? 'ap2-good' : 'ap2-bad') : '');
      tdText(tr, pct(v.profRate)); tdText(tr, pct(v.followRate));
      const vc = dash.data('videoCmp'); const c = vc.status === 'ok' ? vc.data.find((x) => x.key === v.key) : null;
      const td = tr.insertCell();
      if (c && c.prevDay) {
        td.append('再生', arrow(v.views, c.prevViews), '　視聴率', arrow(v.avgRate, c.prevAvgRate));
        if (v.platform === 'Instagram') td.append('　スキップ', arrow(v.skip, c.prevSkip, false));
      } else td.textContent = '初回';
    });
  });

  dash.draw('p7Range', (el) => {
    const s = dash.data('plat7');
    const t = s.status === 'ok' ? s.data.find((r) => r.key === 'チーム合計') : null;
    if (!t) { el.textContent = '—'; return; }
    const x = new Date(t.from + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1);
    el.textContent = dayLabel(x.toISOString().slice(0, 10)) + '〜' + dayLabel(t.to);
  });
  dash.draw('p7Cards', (el) => {
    const s = dash.data('plat7');
    if (s.status !== 'loading') el.classList.remove('dash-skeleton');
    el.replaceChildren();
    const t = s.status === 'ok' ? s.data.find((r) => r.key === 'チーム合計') : null;
    if (!t) return;
    for (const [label, a, b] of [['TikTok', 'ttPosts', 'ttDm'], ['Instagram', 'igPosts', 'igDm']]) {
      const card = document.createElement('div'); card.className = 'ap2-card';
      const h = document.createElement('h3'); h.textContent = label + '・DM獲得（7日合計）';
      const big = document.createElement('div'); big.className = 'ap2-big'; big.textContent = fmt(t[b]);
      big.dataset.source = 'plat7'; big.dataset.field = b; big.dataset.where = 'key=チーム合計';
      const sub = document.createElement('div'); sub.className = 'ap2-sub';
      const ps = document.createElement('span'); ps.textContent = fmt(t[a]); ps.dataset.source = 'plat7'; ps.dataset.field = a; ps.dataset.where = 'key=チーム合計';
      sub.append('動画投稿 ', ps, ' 本');
      const pc = dash.data('platCmp'); const pt = pc.status === 'ok' ? pc.data.find((r) => r.key === 'チーム合計') : null;
      card.append(h, big, sub);
      if (pt) {
        const pk = b === 'ttDm' ? 'pTtDm' : 'pIgDm';
        const sub2 = document.createElement('div'); sub2.className = 'ap2-sub';
        sub2.append('その前の7日 ', mk(fmt(pt[pk]), 'platCmp', pk, 'key=チーム合計'), '件 ', arrow(t[b], pt[pk]));
        card.append(sub2);
      }
      el.append(card);
    }
  });
  dash.draw('plat7', (tb) => {
    const s = dash.data('plat7');
    tb.replaceChildren();
    if (s.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 9; td.textContent = '媒体別の数字を読み込めませんでした'; return; }
    if (s.status !== 'ok') return;
    for (const r of s.data) {
      const tr = tb.insertRow(); tr.dataset.key = r.key;
      if (r.key === 'チーム合計') tr.className = 'tot';
      for (const c of ['name', 'ttPosts', 'ttProf', 'ttDm', 'igPosts', 'igProf', 'igDm', 'dm']) tdText(tr, c === 'name' ? r.name : fmt(r[c]));
      const pc = dash.data('platCmp'); const p = pc.status === 'ok' ? pc.data.find((x) => x.key === r.key) : null;
      const td = tr.insertCell();
      if (p) td.append(arrow(r.dm, p.pDm), ' 前 ', mk(fmt(p.pDm), 'platCmp', 'pDm', 'key=' + r.key)); else td.textContent = '—';
    }
  });

  dash.draw('mix', (el) => {
    const s = dash.data('daily2');
    unskel(el, 'daily2');
    el.replaceChildren();
    if (s.status === 'error') { el.textContent = '推移を読み込めませんでした'; return; }
    if (s.status !== 'ok' || !s.data.length) { el.textContent = '—'; return; }
    const key = el.dataset.metric, unit = el.dataset.unit || '';
    const data = s.data.slice(-30);
    const W = el.clientWidth || 300, H = 150, m = {t: 10, r: 8, b: 22, l: 28};
    const x = d3.scalePoint().domain(data.map((d) => d.day)).range([m.l + 16, W - m.r - 14]);
    const y = d3.scaleLinear().domain([0, Math.max(1, d3.max(data, (d) => d[key]))]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '直近30日の日別の' + (el.dataset.label || key) + 'の折れ線グラフ');
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(3).tickSize(-(W - m.l - m.r)).tickFormat(d3.format('d')))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'));
    const step = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor((W - m.l) / 64))));
    svg.append('g').attr('transform', `translate(0,${H - m.b + 4})`)
      .call(d3.axisBottom(x).tickValues(data.filter((d, i) => i % step === 0).map((d) => d.day)).tickFormat(dayLabel).tickSize(0))
      .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)'));
    const color = AOI[Number(el.dataset.color || 0)];
    const area = d3.area().x((d) => x(d.day)).y0(H - m.b).y1((d) => y(d[key]));
    svg.append('path').datum(data).attr('d', area).style('fill', color).style('opacity', 0.12);
    svg.append('path').datum(data).attr('fill', 'none').style('stroke', color).attr('stroke-width', 2)
      .attr('d', d3.line().x((d) => x(d.day)).y((d) => y(d[key])));
    svg.append('g').selectAll('circle').data(data).join('circle')
      .attr('cx', (d) => x(d.day)).attr('cy', (d) => y(d[key])).attr('r', 4).style('fill', color).style('stroke', '#FFFFFF').attr('stroke-width', 2);
    const tip = document.createElement('div'); tip.className = 'ap2-tip'; el.append(tip);
    const bw = x.step();
    svg.append('g').selectAll('rect').data(data).join('rect')
      .attr('x', (d) => x(d.day) - bw / 2).attr('y', m.t).attr('width', bw).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, d) => tipAt(tip, el, ev, `${dayLabel(d.day)}　${el.dataset.label} ${d[key]}${unit}・報告 ${d.reporters}人`, W))
      .on('pointerleave', () => { tip.style.display = 'none'; });
  });

  const TYPES = [
    ['B', 'よく見られるが、DMにつながらない', 'プロフとDMの誘い方を直す'],
    ['A', 'よく見られて、DMにもつながる', 'やり方をチームに共有'],
    ['D', '見られる数も、DMも少ない', '台本から一緒に作る'],
    ['C', '見られる数は少ないが、DMにつながる', '見られる数を増やす']
  ];
  const SHORT = {A: 'お手本', B: 'DMへの誘い方を直す', C: '見てもらう数を増やす', D: '基礎から一緒に'};
  dash.draw('diagRange', (el) => {
    const s = dash.data('diag');
    const r = s.status === 'ok' && s.data[0] ? s.data[0] : null;
    if (!r) { el.textContent = '—'; return; }
    const x = new Date(r.from + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1);
    el.textContent = dayLabel(x.toISOString().slice(0, 10)) + '〜' + dayLabel(r.to);
  });
  dash.draw('diagQuad', (el) => {
    const s = dash.data('diag');
    if (s.status !== 'loading') el.classList.remove('dash-skeleton');
    el.replaceChildren();
    if (s.status === 'error') { el.textContent = '診断を読み込めませんでした'; return; }
    if (s.status !== 'ok') { el.textContent = '—'; return; }
    for (const [t, label, hint] of TYPES) {
      const box = document.createElement('div'); box.className = 'ap2-q ' + t;
      const h = document.createElement('h4'); h.textContent = label;
      const p = document.createElement('p'); p.textContent = '→ ' + hint;
      const names = document.createElement('div'); names.className = 'names';
      const list = s.data.filter((r) => r.type === t);
      if (!list.length) { const sp = document.createElement('em'); sp.textContent = '該当なし'; names.append(sp); }
      for (const r of list) { const sp = document.createElement('span'); sp.textContent = r.name; sp.dataset.source = 'diag'; sp.dataset.field = 'name'; sp.dataset.where = 'key=' + r.key; names.append(sp); }
      box.append(h, p, names); el.append(box);
    }
    const ax = document.createElement('div'); ax.className = 'ap2-qaxis';
    const a1 = document.createElement('span'); a1.textContent = '↑ 上の段：1本あたりよく見られている';
    const a2 = document.createElement('span'); a2.textContent = '右の列：見られた分がDMになっている →';
    ax.append(a1, a2); el.append(ax);
  });
  dash.draw('diag', (el) => {
    const s = dash.data('diag');
    if (s.status !== 'loading') el.classList.remove('dash-skeleton');
    el.replaceChildren();
    if (s.status !== 'ok') return;
    const order = {A: 0, B: 1, C: 2, D: 3};
    const list = s.data.slice().sort((a, b) => order[a.type] - order[b.type] || b.dm - a.dm);
    for (const r of list) {
      const card = document.createElement('div'); card.className = 'ap2-dc ' + r.type;
      const hd = document.createElement('div'); hd.className = 'hd';
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = r.name;
      const bd = document.createElement('span'); bd.className = 'bd'; bd.textContent = SHORT[r.type];
      hd.append(nm, bd);
      const sent = document.createElement('div'); sent.className = 'sent'; sent.textContent = r.typeLabel;
      sent.dataset.source = 'diag'; sent.dataset.field = 'typeLabel'; sent.dataset.where = 'key=' + r.key;

      const basis = document.createElement('div'); basis.className = 'basis'; basis.textContent = r.basis + '・' + r.mode;
      basis.dataset.source = 'diag'; basis.dataset.field = 'basis'; basis.dataset.where = 'key=' + r.key;
      const lbl = document.createElement('div'); lbl.className = 'lbl'; lbl.textContent = '次にやること';
      const ol = document.createElement('ol');
      for (const k of ['act1', 'act2', 'act3']) { const li = document.createElement('li'); li.textContent = r[k]; li.dataset.source = 'diag'; li.dataset.field = k; li.dataset.where = 'key=' + r.key; ol.append(li); }
      card.append(hd, sent, basis, lbl, ol);
      if (r.warn) { const w = document.createElement('div'); w.className = 'warn'; w.textContent = '⚠ ' + r.warn; card.append(w); }
      el.append(card);
    }
  });

  window.APP = window.APP || null;
  const curPerson = () => {
    const s = dash.data('cmpPerson');
    if (s.status !== 'ok') return {name: null, names: []};
    const score = new Map();
    for (const r of s.data) score.set(r.name, (score.get(r.name) || 0) + r.sum7 + r.sumPrev7);
    const names = [...score.keys()].filter((n) => score.get(n) > 0).sort((a, b) => score.get(b) - score.get(a));
    if (!window.APP) { try { window.APP = localStorage.getItem('aoiPerson'); } catch (e) { window.APP = null; } }
    if (!window.APP || !names.includes(window.APP)) window.APP = names[0] || null;
    return {name: window.APP, names};
  };
  dash.draw('pSel', (sel) => {
    const {name, names} = curPerson();
    sel.replaceChildren(...names.map((n) => new Option(n, n)));
    if (name) sel.value = name;
    sel.onchange = () => {
      window.APP = sel.value;
      try { localStorage.setItem('aoiPerson', sel.value); } catch (e) { /* 保存できない環境では覚えない */ }
      ['mixP', 'mixCmpP', 'pName', 'meDiag', 'me7', 'ooRows', 'ooWho'].forEach((n) => dash.draw(n));
    };
  });
  dash.draw('pName', (el) => { el.textContent = curPerson().name || '—'; });
  dash.draw('mixCmpP', (el) => {
    const {name} = curPerson(); const s = dash.data('cmpPerson'); el.replaceChildren();
    const r = s.status === 'ok' && name ? s.data.find((x) => x.name === name && x.metric === el.dataset.metric) : null;
    if (!r) { el.textContent = '—'; return; }
    const w = 'key=' + r.key;
    el.append(dayLabel(r.day) + '　', mk(fmt(r.today), 'cmpPerson', 'today', w), r.unit,
      '　前日 ', mk(fmt(r.prev1), 'cmpPerson', 'prev1', w), ' ', arrow(r.today, r.prev1),
      '　7日前 ', mk(fmt(r.prev7), 'cmpPerson', 'prev7', w), ' ', arrow(r.today, r.prev7));
    el.append(document.createElement('br'), '直近7日 ', mk(fmt(r.sum7), 'cmpPerson', 'sum7', w), r.unit, '（その前の7日 ', mk(fmt(r.sumPrev7), 'cmpPerson', 'sumPrev7', w), '） ', arrow(r.sum7, r.sumPrev7));
  });
  dash.draw('mixP', (el) => {
    const t = dash.data('daily2'), p = dash.data('dailyPerson');
    if (t.status !== 'loading' && p.status !== 'loading') el.classList.remove('dash-skeleton');
    el.replaceChildren();
    if (t.status === 'error' || p.status === 'error') { el.textContent = '推移を読み込めませんでした'; return; }
    const {name} = curPerson();
    if (t.status !== 'ok' || p.status !== 'ok' || !name) { el.textContent = '—'; return; }
    const key = el.dataset.metric, unit = el.dataset.unit || '';
    const mine = new Map(p.data.filter((r) => r.name === name).map((r) => [r.day, r]));
    const data = t.data.slice(-30).map((d) => ({day: d.day, v: mine.has(d.day) ? mine.get(d.day)[key] : 0, rep: mine.has(d.day)}));
    const W = el.clientWidth || 300, H = 150, m = {t: 10, r: 8, b: 22, l: 28};
    const x = d3.scalePoint().domain(data.map((d) => d.day)).range([m.l + 16, W - m.r - 14]);
    const y = d3.scaleLinear().domain([0, Math.max(1, d3.max(data, (d) => d.v))]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', name + 'さんの直近30日の日別の' + (el.dataset.label || key) + 'の折れ線グラフ');
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(3).tickSize(-(W - m.l - m.r)).tickFormat(d3.format('d')))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'));
    const step = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor((W - m.l) / 64))));
    svg.append('g').attr('transform', `translate(0,${H - m.b + 4})`)
      .call(d3.axisBottom(x).tickValues(data.filter((d, i) => i % step === 0).map((d) => d.day)).tickFormat(dayLabel).tickSize(0))
      .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)'));
    const color = AOI[Number(el.dataset.color || 0)];
    svg.append('path').datum(data).attr('d', d3.area().x((d) => x(d.day)).y0(H - m.b).y1((d) => y(d.v))).style('fill', color).style('opacity', 0.12);
    svg.append('path').datum(data).attr('fill', 'none').style('stroke', color).attr('stroke-width', 2)
      .attr('d', d3.line().x((d) => x(d.day)).y((d) => y(d.v)));
    svg.append('g').selectAll('circle').data(data).join('circle')
      .attr('cx', (d) => x(d.day)).attr('cy', (d) => y(d.v)).attr('r', 4)
      .style('fill', (d) => d.rep ? color : '#FFFFFF').style('stroke', color).attr('stroke-width', 2);
    const tip = document.createElement('div'); tip.className = 'ap2-tip'; el.append(tip);
    const bw = x.step();
    svg.append('g').selectAll('rect').data(data).join('rect')
      .attr('x', (d) => x(d.day) - bw / 2).attr('y', m.t).attr('width', bw).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, d) => tipAt(tip, el, ev, `${dayLabel(d.day)}　${el.dataset.label} ${d.v}${unit}${d.rep ? '' : '・未報告'}`, W))
      .on('pointerleave', () => { tip.style.display = 'none'; });
  });

  dash.draw('meDiag', (el) => {
    const s = dash.data('diag'); el.replaceChildren();
    if (s.status !== 'ok') { el.textContent = '—'; return; }
    const {name} = curPerson();
    const r = s.data.find((x) => x.name === name);
    if (!r) { const p = document.createElement('p'); p.className = 'ap2-note2'; p.textContent = 'この人は直近30日の報告が7日未満のため、タイプ診断はまだ出せません。'; el.append(p); return; }
    const card = document.createElement('div'); card.className = 'ap2-dc ' + r.type;
    const hd = document.createElement('div'); hd.className = 'hd';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = '今の課題';
    const bd = document.createElement('span'); bd.className = 'bd'; bd.textContent = SHORT[r.type];
    hd.append(nm, bd);
    const sent = document.createElement('div'); sent.className = 'sent'; sent.textContent = r.typeLabel;
    sent.dataset.source = 'diag'; sent.dataset.field = 'typeLabel'; sent.dataset.where = 'key=' + r.key;
    const basis = document.createElement('div'); basis.className = 'basis'; basis.textContent = r.basis + '・' + r.mode;
    basis.dataset.source = 'diag'; basis.dataset.field = 'basis'; basis.dataset.where = 'key=' + r.key;
    const lbl = document.createElement('div'); lbl.className = 'lbl'; lbl.textContent = '次にやること';
    const ol = document.createElement('ol');
    for (const k of ['act1', 'act2', 'act3']) { const li = document.createElement('li'); li.textContent = r[k]; li.dataset.source = 'diag'; li.dataset.field = k; li.dataset.where = 'key=' + r.key; ol.append(li); }
    card.append(hd, sent, basis, lbl, ol);
    if (r.warn) { const w = document.createElement('div'); w.className = 'warn'; w.textContent = '⚠ ' + r.warn; card.append(w); }
    el.append(card);
  });
  dash.draw('me7', (el) => {
    const s = dash.data('cmpPerson'); el.replaceChildren();
    const {name} = curPerson();
    if (s.status !== 'ok' || !name) { el.textContent = '—'; return; }
    const labels = {posts: '動画投稿', dm: 'DM獲得', bridge: 'ブリッジ'};
    for (const k of ['posts', 'dm', 'bridge']) {
      const r = s.data.find((x) => x.name === name && x.metric === k);
      if (!r) continue;
      const row = document.createElement('div'); row.className = 'ap2-me7row';
      const lab = document.createElement('span'); lab.className = 'l'; lab.textContent = labels[k];
      const v = document.createElement('span'); v.className = 'v';
      v.append(mk(fmt(r.sum7), 'cmpPerson', 'sum7', 'key=' + r.key), r.unit, ' ', arrow(r.sum7, r.sumPrev7));
      const p = document.createElement('span'); p.className = 'p';
      p.append('前の7日 ', mk(fmt(r.sumPrev7), 'cmpPerson', 'sumPrev7', 'key=' + r.key), r.unit);
      row.append(lab, v, p); el.append(row);
    }
  });

  dash.draw('members', (tb) => {
    const s = dash.data('members');
    tb.replaceChildren();
    if (s.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 13; td.textContent = 'メンバー表を読み込めませんでした'; return; }
    if (s.status !== 'ok') return;
    const {month} = curMonth();
    const rows = s.data.filter((r) => r.month === month).sort((a, b) => b.dm - a.dm || b.posts - a.posts);
    const cols = ['name', 'days', 'ttPosts', 'igPosts', 'reach', 'prof', 'dm', 'sched', 'bridge', 'rapo', 'apo', 'contract', 'schedRate'];
    for (const r of rows) {
      const tr = tb.insertRow(); tr.dataset.key = r.key;
      for (const c of cols) {
        const td = tr.insertCell();
        td.textContent = c === 'name' ? r.name : c === 'schedRate' ? (r.schedRate == null ? '—' : r.schedRate + '%') : fmt(r[c]);
      }
    }
  });

  // 週ごとの投稿数（月曜はじまり）
  const curWeek = () => {
    const s = dash.data('weekPosts');
    const weeks = s.status === 'ok' ? [...new Set(s.data.map((r) => r.week))].sort().reverse() : [];
    if (!weeks.includes(window.APW2)) window.APW2 = weeks[0] || null;
    return {week: window.APW2, weeks};
  };
  const md = (d) => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
  dash.draw('week', (sel) => {
    const s = dash.data('weekPosts'); if (s.status !== 'ok') return;
    const {week, weeks} = curWeek();
    const end = new Map(s.data.map((r) => [r.week, r.days[6]]));
    sel.replaceChildren(...weeks.map((w, i) => new Option(`${w.slice(0, 4)}年 ${md(w)}〜${md(end.get(w))}` + (i === 0 ? '（最新）' : ''), w)));
    if (week) sel.value = week;
    sel.onchange = () => { window.APW2 = sel.value; dash.draw('weekTbl'); };
  });
  dash.draw('weekTbl', (tbl) => {
    const s = dash.data('weekPosts');
    tbl.replaceChildren();
    if (s.status === 'error') { tbl.insertRow().insertCell().textContent = '週ごとの投稿数を読み込めませんでした'; return; }
    if (s.status !== 'ok') return;
    const {week} = curWeek();
    const list = s.data.filter((r) => r.week === week).sort((a, b) => (b.ttSum + b.igSum) - (a.ttSum + a.igSum) || (a.name < b.name ? -1 : 1));
    if (!list.length) return;
    const hr = tbl.createTHead().insertRow();
    const th = (text, sub) => { const c = document.createElement('th'); c.scope = 'col'; c.textContent = text; if (sub) { const m = document.createElement('small'); m.textContent = sub; c.append(m); } hr.append(c); };
    th('媒体');
    list[0].days.forEach((d, i) => th('月火水木金土日'[i], md(d)));
    th('計');
    const block = (name, tt, ig, ttSum, igSum, cls) => {
      const tb = tbl.createTBody(); if (cls) tb.className = cls;
      const nr = tb.insertRow(); nr.className = 'nm';
      const nc = document.createElement('th'); nc.colSpan = 9; nc.scope = 'rowgroup'; nc.textContent = name; nr.append(nc);
      for (const [label, vals, sum] of [['TikTok', tt, ttSum], ['Instagram', ig, igSum]]) {
        const tr = tb.insertRow(); tr.insertCell().textContent = label;
        for (const v of vals) { const td = tr.insertCell(); td.textContent = v === null ? '—' : v === '' ? '' : fmt(v); if (!v) td.className = 'z'; }
        const t = tr.insertCell(); t.className = 'sum'; t.textContent = fmt(sum);
      }
    };
    const tot = (f) => list[0].days.map((d, i) => { const v = list.map((r) => r[f][i]); return v.every((x) => x === '') ? '' : v.reduce((a, x) => a + (Number(x) || 0), 0); });
    const add = (l) => l.reduce((a, v) => a + (Number(v) || 0), 0);
    for (const r of list) block(r.name, r.tt, r.ig, r.ttSum, r.igSum);
    const a = tot('tt'), b = tot('ig');
    block('チーム合計', a, b, add(a), add(b), 'team');
  });
})();
