// GridPulse page. DATA comes from data.js, which fetch.py writes every hour.

const GREEN = "#2a9d8f";
const COLORS = {
  Wind: "#4ea8de", Solar: "#f4c430", Biomass: "#6a994e", Hydro: "#1d4e89",
  Coal: "#5c4033", Gas: "#999999", Other: "#cccccc",
};

// unix seconds -> "Mon 30/11, 14:00" in German time
function label(seconds) {
  return new Date(seconds * 1000).toLocaleString("en-GB", {
    timeZone: "Europe/Berlin", weekday: "short", day: "2-digit",
    month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

// unix seconds -> "14:00" in German time
function hour(seconds) {
  return new Date(seconds * 1000).toLocaleTimeString("en-GB", {
    timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit",
  });
}

function setText(id, text) {
  document.getElementById(id).textContent = text;
}

// A dashed line at 100 %: above it, Germany makes more green power than it uses
function line100(count) {
  return { label: "100 % of use", data: Array(count).fill(100), borderColor: "#bbb",
           borderDash: [6, 6], borderWidth: 1, pointRadius: 0, fill: false };
}

// --- Main view: latest value + last 24 hours ---
function drawHero() {
  const diff = DATA.now.share - DATA.average_30d;
  setText("now-share", DATA.now.share + " %");
  setText("now-time", hour(DATA.now.time));
  setText("now-compare", (diff >= 0 ? "Greener" : "Less green") + " than the 30-day average of " +
          DATA.average_30d + " %.");

  const times = DATA.history.time.slice(-24);
  new Chart(document.getElementById("day-chart"), {
    type: "line",
    data: {
      labels: times.map(hour),
      datasets: [
        { label: "Renewable share (%)", data: DATA.history.share.slice(-24), borderColor: GREEN,
          backgroundColor: GREEN + "33", fill: true, tension: 0.3, pointRadius: 0 },
        line100(times.length),
      ],
    },
    options: { animation: { duration: 1500 }, scales: { y: { min: 0, suggestedMax: 100 } } },
  });
}

// --- Widget: greenest 3 hours left today ---
function drawGreenest() {
  if (DATA.greenest.start) {
    const end = DATA.greenest.start + DATA.greenest.hours * 3600;
    setText("green-time", hour(DATA.greenest.start) + " to " + hour(end));
    setText("green-text", "Expected average: " + DATA.greenest.share + " % renewable (Energy-Charts forecast).");
  } else {
    setText("green-time", "No forecast");
    setText("green-text", "Fewer than 3 forecast hours left today.");
  }

  new Chart(document.getElementById("forecast-chart"), {
    type: "line",
    data: {
      labels: DATA.forecast.time.map(hour),
      datasets: [{ label: "Forecast renewable share (%)", data: DATA.forecast.share,
                   borderColor: GREEN, borderDash: [4, 4], tension: 0.3, pointRadius: 0 }],
    },
    options: { scales: { y: { min: 0, suggestedMax: 100 } } },
  });
}

// --- Widget: energy mix of the last 24 hours ---
function drawMix() {
  const names = Object.keys(DATA.history.sources);
  // average GW per source over the last 24 hours
  const averages = names.map(name => {
    const values = DATA.history.sources[name].slice(-24);
    return Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10;
  });

  new Chart(document.getElementById("mix-chart"), {
    type: "doughnut",
    data: {
      labels: names.map((name, i) => name + " " + averages[i] + " GW"),
      datasets: [{ data: averages, backgroundColor: names.map(name => COLORS[name]) }],
    },
    options: { aspectRatio: 1.6, animation: { animateRotate: true, duration: 1500 } },
  });
}

// --- The past: 7 or 30 days (redrawn when a button is clicked) ---
let shareChart, sourcesChart;

function drawHistory(days) {
  const count = days * 24;
  const times = DATA.history.time.slice(-count).map(label);

  if (shareChart) shareChart.destroy();
  if (sourcesChart) sourcesChart.destroy();

  shareChart = new Chart(document.getElementById("share-chart"), {
    type: "line",
    data: {
      labels: times,
      datasets: [
        { label: "Renewable share (%)", data: DATA.history.share.slice(-count),
          borderColor: GREEN, pointRadius: 0 },
        line100(times.length),
      ],
    },
    options: { scales: { y: { min: 0, suggestedMax: 100 } } },
  });

  sourcesChart = new Chart(document.getElementById("sources-chart"), {
    type: "line",
    data: {
      labels: times,
      datasets: Object.keys(DATA.history.sources).map(name => ({
        label: name, data: DATA.history.sources[name].slice(-count),
        backgroundColor: COLORS[name], borderColor: COLORS[name],
        fill: true, pointRadius: 0,
      })),
    },
    options: { scales: { y: { stacked: true, title: { display: true, text: "GW" } } } },
  });
}

document.querySelectorAll("button[data-days]").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll("button[data-days]").forEach(b => b.classList.remove("active"));
    button.classList.add("active");
    drawHistory(Number(button.dataset.days));
  });
});

// --- Start ---
setText("updated", new Date(DATA.updated).toLocaleString("en-GB", { timeZone: "Europe/Berlin" }));
drawHero();
drawGreenest();
drawMix();
drawHistory(7);

// New data is published every hour, so reload the page every 10 minutes.
setTimeout(() => location.reload(), 10 * 60 * 1000);
