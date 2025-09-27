// === Firebase Config ===
const firebaseConfig = {
  apiKey: "AIzaSyD5NVG6e-9t6AUDVzfsLqmumlMHZxztn2s",
  authDomain: "dht22-83877.firebaseapp.com",
  databaseURL: "https://dht22-83877-default-rtdb.firebaseio.com/",
  projectId: "dht22-83877",
};

// Inisialisasi Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// Plugin text tengah gauge
const gaugeCenterText = {
  id: 'gaugeCenterText',
  afterDraw(chart, args, opts) {
    const {ctx, chartArea: {width, height}} = chart;
    ctx.save();
    ctx.font = 'bold 22px Arial';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.text, width / 2, height / 1.7);
    ctx.restore();
  }
};

// Buat Gauge
function makeGauge(ctx, label, max, color, textInit) {
  return new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: [label, 'sisa'],
      datasets: [{
        data: [0, max],
        borderWidth: 0,
        cutout: '75%',
        backgroundColor: [color, '#e9edf0']
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {display: false},
        tooltip: {enabled: false},
        gaugeCenterText: {text: textInit}
      }
    },
    plugins: [gaugeCenterText]
  });
}

// Update Gauge
function updateGauge(g, value, max, suffix='') {
  g.data.datasets[0].data[0] = value;
  g.data.datasets[0].data[1] = Math.max(0, max - value);
  g.options.plugins.gaugeCenterText.text = value + suffix;
  g.update();
}

// Inisialisasi Gauge
const gaugeTempCtx = document.getElementById('gaugeTemp').getContext('2d');
const gaugeHumCtx = document.getElementById('gaugeHum').getContext('2d');
const gaugeTemp = makeGauge(gaugeTempCtx, 'Suhu', 60, '#ff6b6b', '0°C');
const gaugeHum = makeGauge(gaugeHumCtx, 'Kelembapan', 100, '#4ecdc4', '0%');

// Chart realtime
let timestamps = [];
let tempData = [];
let humData = [];

const lineChart = new Chart(document.getElementById('lineChart').getContext('2d'), {
  type: 'line',
  data: {
    labels: timestamps,
    datasets: [
      {label: 'Suhu', data: tempData, borderColor: '#ff6b6b', fill: false},
      {label: 'Kelembapan', data: humData, borderColor: '#4ecdc4', fill: false}
    ]
  },
  options: {
    responsive: true,
    scales: {
      x: {display: true},
      y: {display: true}
    }
  }
});

// Chart rata-rata harian
let days = [];
let dailyTemp = [];
let dailyHum = [];

const monthlyChart = new Chart(document.getElementById('monthlyChart').getContext('2d'), {
  type: 'bar',
  data: {
    labels: days,
    datasets: [
      {label: 'Suhu Rata²', data: dailyTemp, backgroundColor: '#ff6b6b'},
      {label: 'Kelembapan Rata²', data: dailyHum, backgroundColor: '#4ecdc4'}
    ]
  },
  options: {
    responsive: true,
    scales: {
      x: {stacked: false},
      y: {beginAtZero: true}
    }
  }
});

// Fungsi format waktu
function fmtTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString();
}

// Load realtime dari logs
async function loadRealtimeFromLogs() {
  const today = new Date().toISOString().slice(0,10);
  const snap = await db.ref(`/logs/${today}`).once('value');
  const logs = snap.val() || {};
  timestamps.length = 0;
  tempData.length = 0;
  humData.length = 0;
  for (const k of Object.keys(logs).sort()) {
    const s = logs[k];
    timestamps.push(fmtTime(s.ts));
    tempData.push(s.suhu);
    humData.push(s.kelembapan);
  }
  lineChart.update();
}

// Load bulanan
async function loadMonthly() {
  const snap = await db.ref('/daily').once('value');
  const logs = snap.val() || {};
  days.length = 0;
  dailyTemp.length = 0;
  dailyHum.length = 0;
  for (const d of Object.keys(logs).sort()) {
    days.push(d);
    dailyTemp.push(logs[d].avgSuhu);
    dailyHum.push(logs[d].avgKelembapan);
  }
  monthlyChart.update();
}

// Ambil data realtime dari Firebase
async function fetchAndUpdate() {
  const snap = await db.ref('/DHT').once('value');
  const data = snap.val();
  if (!data) return;

  const suhu = data.SUHU || 0;
  const kelembapan = data.KELEMBAPAN || 0;
  const statusMQ = data.STATUSMQ || '-';
  const statusFlame = data.STATUSFLAME || '-';

  // update gauge
  updateGauge(gaugeTemp, suhu, 60, '°C');
  updateGauge(gaugeHum, kelembapan, 100, '%');

  // update status kebakaran
  document.getElementById('statusMQ').innerText = statusMQ;
  document.getElementById('statusFlame').innerText = statusFlame;

  // update chart realtime
  const now = new Date();
  if (timestamps.length >= 25) {
    timestamps.shift();
    tempData.shift();
    humData.shift();
  }
  timestamps.push(now.toLocaleTimeString());
  tempData.push(suhu);
  humData.push(kelembapan);
  lineChart.update();

  // Simpan log per 30 detik
  const today = new Date().toISOString().slice(0,10);
  const key = Date.now();
  await db.ref(`/logs/${today}/${key}`).set({ts: key, suhu, kelembapan});
}

// Login anonymous + mulai
firebase.auth().signInAnonymously()
  .then(async () => {
    document.getElementById('connStatus').innerText = "Terhubung (anon)";
    document.getElementById('connStatus').classList.add('ok');
    await loadRealtimeFromLogs();
    await fetchAndUpdate();
    await loadMonthly();
    setInterval(async () => {
      await fetchAndUpdate();
      await loadMonthly();
    }, 30000);
  })
  .catch(err => {
    document.getElementById('connStatus').innerText = "Gagal Koneksi: " + err.message;
  });
