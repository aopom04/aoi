(function () {
  // 今月の目標（goal の1行目から）
  const G = () => { const s = dash.data('goal'); return s.status === 'ok' && s.data[0] ? s.data[0] : null; };
  const num = (name, k) => dash.draw(name, (el) => {
    const s = dash.data('goal'); if (s.status !== 'loading') el.classList.remove('dash-skeleton');
    const r = G(); el.textContent = r ? Number(r[k]).toLocaleString('ja-JP') : '—';
  });
  num('gCon', 'contract'); num('gNeed', 'need'); num('gRemain', 'remain'); num('gSales', 'sales'); num('gPct', 'pct');
  num('gDm', 'dm'); num('gNeedDm', 'needDm'); num('gDmRemain', 'dmRemain'); num('gDmPct', 'dmPct'); num('gDmPer', 'dmPerCon');
  num('gRemainSales', 'remainSales');
  dash.draw('gBase', (el) => { const r = G(); el.textContent = r && r.baseLabel ? r.baseLabel : '—'; });
  dash.draw('gFrom', (el) => { const r = G(); el.textContent = r ? r.salesFrom : '—'; });

  // 月別の集客売上
  const GOAL = 2000;
  const ml = (m) => Number(String(m).slice(5, 7)) + '月';
  dash.draw('salesChart', (el) => {
    const s = dash.data('salesM');
    if (s.status !== 'loading') el.classList.remove('dash-skeleton');
    el.replaceChildren();
    if (s.status === 'error') { el.textContent = '売上の数字を読み込めませんでした'; return; }
    if (s.status !== 'ok' || !s.data.length) return;
    const data = s.data;
    const W = el.clientWidth || 600, H = 260, m = {t: 26, r: 12, b: 26, l: 44};
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '月ごとの集客売上（万円）の棒グラフ。点線は目標の2000万円');
    const x = d3.scaleBand().domain(data.map((d) => d.month)).range([m.l, W - m.r]).padding(0.28);
    const y = d3.scaleLinear().domain([0, Math.max(GOAL, d3.max(data, (d) => d.sales)) * 1.08]).range([H - m.b, m.t]);
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat((v) => v.toLocaleString('ja-JP')))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'));
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickFormat(ml).tickSize(0))
      .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)'));
    const bw = Math.min(24, x.bandwidth());
    const col = (x0, yTop, w, yBase) => { const r = Math.min(4, w / 2, Math.max(0, yBase - yTop)); return `M${x0},${yBase}V${yTop + r}Q${x0},${yTop} ${x0 + r},${yTop}H${x0 + w - r}Q${x0 + w},${yTop} ${x0 + w},${yTop + r}V${yBase}Z`; };
    const tip = document.createElement('div'); tip.className = 'ap2-tip'; el.append(tip);
    svg.append('g').selectAll('path').data(data).join('path')
      .attr('d', (d) => col(x(d.month) + (x.bandwidth() - bw) / 2, y(d.sales), bw, y(0)))
      .style('fill', '#2F6DB3').style('opacity', (d) => d.status === '確定' ? 1 : 0.45);
    svg.append('g').selectAll('rect').data(data).join('rect')
      .attr('x', (d) => x(d.month)).attr('width', x.bandwidth()).attr('y', m.t).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, d) => {
        tip.textContent = ml(d.month) + '（' + d.status + '）　売上 ' + d.sales.toLocaleString('ja-JP') + '万円・契約 ' + d.contract + '件・DM ' + d.dm + '件';
        tip.style.display = 'block';
        const [px, py] = d3.pointer(ev, el);
        tip.style.left = Math.max(0, Math.min(px + 10, W - tip.offsetWidth)) + 'px'; tip.style.top = Math.max(0, py - 32) + 'px';
      })
      .on('pointerleave', () => { tip.style.display = 'none'; });
    svg.append('g').selectAll('text').data(data).join('text').attr('class', 'ap2-bv')
      .attr('x', (d) => x(d.month) + x.bandwidth() / 2).attr('y', (d) => y(d.sales) - 6).attr('text-anchor', 'middle')
      .text((d) => d.sales.toLocaleString('ja-JP') + (d.status === '確定' ? '' : '（途中）'));
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(GOAL)).attr('y2', y(GOAL)).style('stroke', '#B8433D').attr('stroke-dasharray', '5 4').attr('stroke-width', 1.5);
    svg.append('text').attr('class', 'ap2-goalLab').attr('x', W - m.r).attr('y', y(GOAL) - 6).attr('text-anchor', 'end').text('目標 2,000万円');
  });
  dash.draw('salesTbl', (tb) => {
    const s = dash.data('salesM'); tb.replaceChildren();
    if (s.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 10; td.textContent = '売上の数字を読み込めませんでした'; return; }
    if (s.status !== 'ok') return;
    for (const r of s.data.slice().reverse()) {
      const tr = tb.insertRow(); tr.dataset.key = r.month;
      const cells = [ml(r.month), r.status, r.sales.toLocaleString('ja-JP'), r.goalPct == null ? '—' : r.goalPct + '%', r.dm, r.bridge, r.apo, r.clo, r.contract, r.unit];
      for (const c of cells) { const td = tr.insertCell(); td.textContent = String(c); }
    }
  });
  dash.draw('gBar', (el) => {
    const r = G(); el.replaceChildren();
    const k = el.dataset.k || 'pct';
    const fill = document.createElement('div'); fill.className = 'ap2-gfill' + (k === 'dmPct' ? ' dm' : '');
    fill.style.width = r && r[k] != null ? Math.min(100, r[k]) + '%' : '0%';
    el.append(fill);
  });

  // タブ
  const tabs = () => [...document.querySelectorAll('.ap2-tab')];
  const panels = () => [...document.querySelectorAll('[data-panel]')];
  const open = (id, link) => {
    const ids = panels().map((p) => p.dataset.panel);
    if (!ids.includes(id)) id = ids[0];
    if (!id) return;
    panels().forEach((p) => { p.hidden = p.dataset.panel !== id; });
    tabs().forEach((t) => { const on = t.dataset.tab === id; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.classList.toggle('on', on); t.tabIndex = on ? 0 : -1; });
    if (link) dash.setLink(id);
  };
  tabs().forEach((t) => {
    t.addEventListener('click', () => open(t.dataset.tab, true));
    t.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      const list = tabs(); const i = list.indexOf(t);
      const n = list[(i + (ev.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length];
      if (n) { open(n.dataset.tab, true); n.focus(); }
    });
  });
  open((location.hash || '').slice(1), false);

  // 印刷では全部のタブを出す
  let before = null;
  window.addEventListener('beforeprint', () => {
    if (before === null) before = (tabs().find((t) => t.classList.contains('on')) || {dataset: {}}).dataset.tab || '';
    panels().forEach((p) => { p.hidden = false; });
  });
  window.addEventListener('afterprint', () => { if (before !== null) { open(before, false); before = null; } });
})();
