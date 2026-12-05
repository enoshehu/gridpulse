// GridPulse page. DATA comes from data.js, which fetch.py writes.

const COLORS = {
  Wind: "#4ea8de", Solar: "#f4c430", Biomass: "#6a994e", Hydro: "#1d4e89",
  Coal: "#5c4033", Gas: "#999999", Other: "#cccccc",
};

// unix seconds -> "Mon 30.11. 14:00" in German time
function label(seconds) {
  return new Date(seconds * 1000).toLocaleString("en-GB", {
    timeZone: "Europe/Berlin", weekday: "short", day: "2-digit",
    month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

function hour(seconds) {
  return new Date(seconds * 1000).toLocaleTimeString("en-GB", {
    timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit",
  });
}

// --- Cards ---
const diff = DATA.now.share - DATA.average_30d;
document.getElementById("now-share").textContent = DATA.now.share + " %";
document.getElementById("now-text").textContent =
  (diff >= 0 ? "Greener" : "Less green") + " than the 30-day average (" +
  DATA.average_30d + " %). Measured at " + hour(DATA.now.time) + ".";
document.getElementById("now-card").classList.add(diff >= 0 ? "green" : "grey");

if (DATA.greenest.start) {
  const end = DATA.greenest.start + DATA.greenest.hours * 3600;
  document.getElementById("green-time").textContent =
    hour(DATA.greenest.start) + " to " + hour(end);
  document.getElementById("green-text").textContent =
    "Expected average: " + DATA.greenest.share + " % renewable.";
} else {
  document.getElementById("green-time").textContent = "No forecast";
  document.getElementById("green-text").textContent = "Fewer than 3 forecast hours left today.";
}

document.getElementById("updated").textContent = new Date(DATA.updated).toLocaleString("en-GB");

// --- Forecast chart ---
new Chart(document.getElementById("forecast-chart"), {
  type: "line",
  data: {
    labels: DATA.forecast.time.map(hour),
    datasets: [{ label: "Forecast renewable share (%)", data: DATA.forecast.share,
                 borderColor: "#2a9d8f", backgroundColor: "#2a9d8f33", fill: true }],
  },
  options: { scales: { y: { min: 0, suggestedMax: 100 } } },
});

// --- History charts (redrawn when a button is clicked) ---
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
      datasets: [{ label: "Renewable share (%)", data: DATA.history.share.slice(-count),
                   borderColor: "#2a9d8f", pointRadius: 0 }],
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

drawHistory(7);
