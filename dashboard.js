// ============================================================
//  ADHD Productivity Hub — Dashboard (dashboard.js)
//  Renders all analytics visualisations.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  seedDemoData();
  renderDashboard();
});

// ── Entry point ───────────────────────────────────────────────
function renderDashboard() {
  renderStatCards();
  renderHeatmap();
  renderCalendar();
  renderFrictionChart();
  renderMoodChart();
  renderRecentSessions();
}

// ── Stat Cards ────────────────────────────────────────────────
function renderStatCards() {
  const stats  = getOverallStats();
  const streak = getStreak();
  const longest = getLongestStreak();

  const fmtMin = (m) => {
    if (m >= 60) return `${Math.floor(m/60)}h ${m%60}m`;
    return `${m}m`;
  };

  document.getElementById('stat-total').textContent        = stats.total;
  document.getElementById('stat-minutes').textContent      = fmtMin(stats.totalMinutes);
  document.getElementById('stat-streak').textContent       = `${streak}d`;
  document.getElementById('stat-completion').textContent   = `${stats.completionRate}%`;
  document.getElementById('stat-distractions').textContent = stats.avgDistractions;
  document.getElementById('stat-longest').textContent      = `${longest}d`;
}

// ── Power Hour Heatmap ────────────────────────────────────────
function renderHeatmap() {
  const grid = getHeatmapData();
  const container = document.getElementById('heatmap-container');

  // Find max sessions for intensity scaling
  let maxVal = 0;
  grid.forEach(row => row.forEach(cell => { if (cell.sessions > maxVal) maxVal = cell.sessions; }));

  const DAYS  = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const HOURS = Array.from({length:24}, (_,i) => {
    if (i === 0)  return '12a';
    if (i < 12)   return `${i}a`;
    if (i === 12) return '12p';
    return `${i-12}p`;
  });

  const xLabels = HOURS.map((h,i) => `<span>${i%2===0 ? h : ''}</span>`).join('');
  const yLabels = DAYS.map(d => `<span>${d}</span>`).join('');

  // Each row of the grid corresponds to one day-of-week
  // Cells are ordered: row 0 = Sun h0..h23, row 1 = Mon h0..h23, …
  const cellsHtml = grid.flatMap((dayRow, di) =>
    dayRow.map((cell, hi) => {
      const intensity = maxVal > 0 ? cell.sessions / maxVal : 0;
      const quality   = cell.sessions > 0 ? cell.completions / cell.sessions : 0;
      const color     = heatColor(intensity, quality);
      const opacity   = intensity > 0 ? 0.18 + intensity * 0.82 : 0.07;
      const tip = cell.sessions > 0
        ? `${DAYS[di]} ${HOURS[hi]} — ${cell.sessions} session${cell.sessions!==1?'s':''}, ${cell.completions} completed, ${cell.distractions} distractions`
        : `${DAYS[di]} ${HOURS[hi]} — No sessions`;
      return `<div class="heatmap-cell" style="background:${color};opacity:${opacity.toFixed(2)}" data-tooltip="${tip}"></div>`;
    })
  ).join('');

  container.innerHTML = `
    <div class="heatmap-wrapper">
      <div class="heatmap-labels-y">${yLabels}</div>
      <div class="heatmap-scroll">
        <div class="heatmap-labels-x">${xLabels}</div>
        <div class="heatmap-grid">${cellsHtml}</div>
      </div>
    </div>
    <div class="heatmap-legend">
      <span style="font-size:0.72rem;color:var(--text-m)">Legend:</span>
      <div class="legend-item"><div class="legend-swatch" style="background:#06B6D4;opacity:0.9"></div> High completion</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#7C3AED;opacity:0.9"></div> Good focus</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#F59E0B;opacity:0.9"></div> Some distraction</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#EF4444;opacity:0.9"></div> High distraction</div>
    </div>
  `;
}

function heatColor(intensity, quality) {
  if (intensity === 0) return 'rgba(255,255,255,0.05)';
  if (quality > 0.8) return '#06B6D4';
  if (quality > 0.6) return '#7C3AED';
  if (quality > 0.35) return '#F59E0B';
  return '#EF4444';
}

// ── Win Streak Calendar (GitHub-style) ───────────────────────
function renderCalendar() {
  const dayData  = getDayData(84); // 12 weeks
  const streak   = getStreak();
  const container = document.getElementById('calendar-container');

  const entries  = Object.entries(dayData).reverse(); // oldest first
  const maxCount = Math.max(...Object.values(dayData), 1);

  const cells = entries.map(([dateKey, count]) => {
    const [y,m,d] = dateKey.split('-').map(Number);
    const label = new Date(y, m, d).toLocaleDateString('en-US', {
      weekday:'short', month:'short', day:'numeric'
    });
    const intensity = count / maxCount;
    const bg    = count > 0 ? '#10B981' : 'rgba(255,255,255,0.06)';
    const op    = count > 0 ? (0.25 + intensity * 0.75).toFixed(2) : '1';
    return `<div class="cal-cell" style="background:${bg};opacity:${op}"
      data-tooltip="${label}: ${count} session${count!==1?'s':''}"></div>`;
  }).join('');

  container.innerHTML = `
    <div class="calendar-grid">${cells}</div>
    <p class="streak-caption">
      🔥 Current streak: <strong>${streak} day${streak!==1?'s':''}</strong>
      — Showing up counts, even on hard days.
    </p>
  `;
}

// ── Friction Analysis Chart ────────────────────────────────────
function renderFrictionChart() {
  const data = getFrictionData();
  const container = document.getElementById('friction-container');

  if (!data.length) {
    container.innerHTML = '<p class="empty-state">Complete a few sessions to unlock friction analysis.</p>';
    return;
  }

  const labels      = data.map(d => d.name);
  const delays      = data.map(d => +(d.avgDelay / 60).toFixed(1));
  const distractions = data.map(d => d.avgDistractions);

  const ctx = document.getElementById('frictionChart').getContext('2d');
  new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Avg. Start Delay (min)',
          data: delays,
          backgroundColor: 'rgba(124,58,237,0.65)',
          borderColor: '#A78BFA',
          borderWidth: 1.5,
          borderRadius: 5,
          yAxisID: 'yDelay',
        },
        {
          label: 'Avg. Distractions',
          data: distractions,
          backgroundColor: 'rgba(245,158,11,0.65)',
          borderColor: '#FCD34D',
          borderWidth: 1.5,
          borderRadius: 5,
          yAxisID: 'yDist',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { color: '#94A3B8', font: { family: 'Inter', size: 12 }, boxWidth: 12, padding: 16 },
        },
        tooltip: {
          backgroundColor: '#171727',
          borderColor: '#272740',
          borderWidth: 1,
          titleColor: '#F1F5F9',
          bodyColor: '#94A3B8',
          padding: 12,
          callbacks: {
            label: ctx => ctx.datasetIndex === 0
              ? ` ${ctx.parsed.y} min to start`
              : ` ${ctx.parsed.y} avg distractions`,
          },
        },
      },
      scales: {
        x: {
          ticks: { color: '#94A3B8', font: { family: 'Inter' } },
          grid:  { color: 'rgba(255,255,255,0.04)' },
        },
        yDelay: {
          position: 'left',
          ticks:    { color: '#A78BFA', font: { family: 'Inter' } },
          grid:     { color: 'rgba(255,255,255,0.04)' },
          title:    { display: true, text: 'Minutes to start', color: '#64748B', font: { size: 11 } },
        },
        yDist: {
          position: 'right',
          ticks:    { color: '#FCD34D', font: { family: 'Inter' } },
          grid:     { drawOnChartArea: false },
          title:    { display: true, text: 'Distractions', color: '#64748B', font: { size: 11 } },
        },
      },
    },
  });
}

// ── Mood Distribution Doughnut ────────────────────────────────
function renderMoodChart() {
  const sessions = getSessions().filter(s => s.mood);
  const container = document.getElementById('mood-container');

  if (sessions.length < 3) {
    container.innerHTML = '<p class="empty-state">Log a few more sessions to see mood patterns.</p>';
    return;
  }

  const counts = { '😩':0, '😕':0, '😐':0, '😊':0, '🔥':0 };
  sessions.forEach(s => { if (counts[s.mood] !== undefined) counts[s.mood]++; });

  const labels = Object.keys(counts);
  const values = Object.values(counts);

  const ctx = document.getElementById('moodChart').getContext('2d');
  new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: ['#EF4444','#F59E0B','#94A3B8','#10B981','#7C3AED'],
        borderColor: '#0F0F1A',
        borderWidth: 3,
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'right',
          labels: { color: '#94A3B8', font: { family: 'Inter', size: 13 }, padding: 14, boxWidth: 14 },
        },
        tooltip: {
          backgroundColor: '#171727',
          borderColor: '#272740',
          borderWidth: 1,
          titleColor: '#F1F5F9',
          bodyColor: '#94A3B8',
          callbacks: {
            label: ctx => ` ${ctx.parsed} session${ctx.parsed!==1?'s':''}`,
          },
        },
      },
    },
  });
}

// ── Recent Sessions List ──────────────────────────────────────
function renderRecentSessions() {
  const sessions  = getRecentSessions(10);
  const container = document.getElementById('recent-sessions');

  if (!sessions.length) {
    container.innerHTML = '<p class="empty-state">No sessions logged yet — go run your first one!</p>';
    return;
  }

  container.innerHTML = `<div class="sessions-list">${
    sessions.map(s => {
      const d    = new Date(s.startTime);
      const mins = Math.round(s.actualDuration / 60);
      const time = d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });
      const date = d.toLocaleDateString('en-US', { month:'short', day:'numeric' });
      return `
        <div class="session-row">
          <div class="session-status ${s.completed ? 'complete' : 'partial'}"
               title="${s.completed ? 'Completed' : 'Ended early'}"></div>
          <div class="session-info">
            <div class="session-task">${escHtml(s.task || 'Unnamed session')}</div>
            <div class="session-meta">
              ${s.subject ? `<span class="badge badge-primary">${escHtml(s.subject)}</span>` : ''}
              <span>${date} at ${time}</span>
            </div>
          </div>
          <div class="session-stats">
            <span class="session-time">${mins}m</span>
            <span class="session-mood">${s.mood || '—'}</span>
            ${s.distractionCount > 0
              ? `<span class="session-distractions" title="${s.distractionCount} distractions">💭×${s.distractionCount}</span>`
              : ''}
          </div>
        </div>`;
    }).join('')
  }</div>`;
}

// ── Reset data handler ────────────────────────────────────────
function handleReset() {
  if (confirm('Delete ALL session data? This cannot be undone.')) {
    deleteAllSessions();
    location.reload();
  }
}

// ── Helpers ───────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}
