'use strict';

const STORAGE_KEY = 'fittrack_workouts';

// ---------- State ----------
let session = [];        // exercises added this session, not yet saved
let workouts = load();   // all saved workouts
let chart = null;

// ---------- Persistence ----------
function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(workouts));
}

// ---------- Tab navigation ----------
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'history') renderHistory();
    if (btn.dataset.tab === 'progress') renderProgress();
  });
});

// ---------- Set today's date ----------
const dateInput = document.getElementById('workout-date');
dateInput.value = new Date().toISOString().slice(0, 10);

// ---------- Log tab ----------
document.getElementById('workout-form').addEventListener('submit', e => {
  e.preventDefault();
  const entry = {
    date: dateInput.value,
    name: document.getElementById('exercise-name').value.trim(),
    sets: +document.getElementById('sets').value,
    reps: +document.getElementById('reps').value,
    weight: +document.getElementById('weight').value,
    category: document.getElementById('category').value,
    notes: document.getElementById('notes').value.trim(),
  };
  if (!entry.name) return;
  session.push(entry);
  renderSession();
  document.getElementById('exercise-name').value = '';
  document.getElementById('notes').value = '';
});

function renderSession() {
  const list = document.getElementById('session-list');
  document.getElementById('session-count').textContent = session.length;
  document.getElementById('save-workout').style.display = session.length ? 'inline-flex' : 'none';

  if (!session.length) {
    list.innerHTML = '<div class="empty-state"><div class="empty-icon">🏋️</div>Add exercises above to build your session.</div>';
    return;
  }

  list.innerHTML = session.map((ex, i) => `
    <div class="exercise-card">
      <div>
        <div class="ex-name">${esc(ex.name)}</div>
        <div class="ex-meta">${ex.sets} sets × ${ex.reps} reps${ex.weight ? ` @ ${ex.weight} kg` : ''}${ex.notes ? ` — ${esc(ex.notes)}` : ''}</div>
      </div>
      <div style="display:flex;align-items:center;gap:0.5rem">
        <span class="ex-tag">${ex.category}</span>
        <div class="ex-actions">
          <button class="btn-remove" onclick="removeFromSession(${i})">✕</button>
        </div>
      </div>
    </div>
  `).join('');
}

window.removeFromSession = function(i) {
  session.splice(i, 1);
  renderSession();
};

document.getElementById('save-workout').addEventListener('click', () => {
  if (!session.length) return;
  workouts.push(...session);
  save();
  session = [];
  renderSession();
  populateChartExercises();
});

// ---------- History tab ----------
function renderHistory() {
  const list = document.getElementById('history-list');
  const search = document.getElementById('search-exercise').value.toLowerCase();
  const category = document.getElementById('filter-category').value;

  let filtered = workouts.filter(w =>
    (!search || w.name.toLowerCase().includes(search)) &&
    (!category || w.category === category)
  );

  if (!filtered.length) {
    list.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div>No workouts found. Log your first one!</div>';
    return;
  }

  // Group by date
  const byDate = {};
  filtered.forEach(w => {
    if (!byDate[w.date]) byDate[w.date] = [];
    byDate[w.date].push(w);
  });

  const sortedDates = Object.keys(byDate).sort((a, b) => b.localeCompare(a));

  list.innerHTML = sortedDates.map(date => `
    <div class="workout-group">
      <div class="workout-group-header" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? '' : 'none'">
        <span>${formatDate(date)}</span>
        <span class="ex-tag">${byDate[date].length} exercise${byDate[date].length !== 1 ? 's' : ''}</span>
      </div>
      <div class="workout-group-body">
        ${byDate[date].map(ex => `
          <div class="exercise-card">
            <div>
              <div class="ex-name">${esc(ex.name)}</div>
              <div class="ex-meta">${ex.sets} sets × ${ex.reps} reps${ex.weight ? ` @ ${ex.weight} kg` : ''}${ex.notes ? ` — ${esc(ex.notes)}` : ''}</div>
            </div>
            <span class="ex-tag">${ex.category}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

document.getElementById('search-exercise').addEventListener('input', renderHistory);
document.getElementById('filter-category').addEventListener('change', renderHistory);

document.getElementById('clear-all').addEventListener('click', () => {
  if (!workouts.length) return;
  if (confirm('Delete all workout data? This cannot be undone.')) {
    workouts = [];
    save();
    renderHistory();
    populateChartExercises();
  }
});

// ---------- Progress tab ----------
function populateChartExercises() {
  const sel = document.getElementById('chart-exercise');
  const names = [...new Set(workouts.map(w => w.name))].sort();
  sel.innerHTML = names.length
    ? names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')
    : '<option value="">No data yet</option>';
}

function renderProgress() {
  populateChartExercises();
  drawChart();
  renderStats();
}

function drawChart() {
  const exercise = document.getElementById('chart-exercise').value;
  const metric = document.getElementById('chart-metric').value;

  const entries = workouts
    .filter(w => w.name === exercise)
    .sort((a, b) => a.date.localeCompare(b.date));

  // Aggregate by date
  const byDate = {};
  entries.forEach(w => {
    if (!byDate[w.date]) byDate[w.date] = [];
    byDate[w.date].push(w);
  });

  const labels = Object.keys(byDate).sort();
  const data = labels.map(date => {
    const exes = byDate[date];
    if (metric === 'volume') return exes.reduce((s, e) => s + e.sets * e.reps * e.weight, 0);
    if (metric === 'weight') return Math.max(...exes.map(e => e.weight));
    if (metric === 'reps')   return exes.reduce((s, e) => s + e.sets * e.reps, 0);
    return 0;
  });

  const ctx = document.getElementById('progress-chart').getContext('2d');
  if (chart) chart.destroy();

  if (!labels.length) {
    chart = null;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    return;
  }

  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels.map(formatDate),
      datasets: [{
        label: metricLabel(metric),
        data,
        borderColor: '#6c63ff',
        backgroundColor: 'rgba(108, 99, 255, 0.12)',
        borderWidth: 2.5,
        pointRadius: 5,
        pointHoverRadius: 7,
        fill: true,
        tension: 0.3,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#e8e8f0', font: { size: 13 } } },
        tooltip: { backgroundColor: '#23232f', titleColor: '#e8e8f0', bodyColor: '#8888aa' },
      },
      scales: {
        x: { ticks: { color: '#8888aa' }, grid: { color: '#2e2e3e' } },
        y: { ticks: { color: '#8888aa' }, grid: { color: '#2e2e3e' }, beginAtZero: true },
      }
    }
  });
}

function renderStats() {
  const grid = document.getElementById('stats-grid');
  if (!workouts.length) {
    grid.innerHTML = '<div class="empty-state"><div class="empty-icon">📊</div>Log some workouts to see stats.</div>';
    return;
  }

  const totalSessions = [...new Set(workouts.map(w => w.date))].length;
  const totalVolume = workouts.reduce((s, w) => s + w.sets * w.reps * w.weight, 0);
  const totalExercises = workouts.length;
  const uniqueExercises = [...new Set(workouts.map(w => w.name))].length;

  grid.innerHTML = [
    { label: 'Total Sessions', value: totalSessions, unit: '' },
    { label: 'Total Exercises Logged', value: totalExercises, unit: '' },
    { label: 'Unique Exercises', value: uniqueExercises, unit: '' },
    { label: 'Total Volume', value: Math.round(totalVolume).toLocaleString(), unit: 'kg' },
  ].map(s => `
    <div class="stat-card">
      <div class="stat-label">${s.label}</div>
      <div class="stat-value">${s.value}<span class="stat-unit">${s.unit}</span></div>
    </div>
  `).join('');
}

document.getElementById('chart-exercise').addEventListener('change', drawChart);
document.getElementById('chart-metric').addEventListener('change', drawChart);

// ---------- Helpers ----------
function esc(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return new Date(+y, +m - 1, +d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function metricLabel(m) {
  return { volume: 'Volume (kg)', weight: 'Max Weight (kg)', reps: 'Total Reps' }[m];
}

// ---------- Init ----------
renderSession();
populateChartExercises();
