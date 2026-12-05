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

// --- Analyst widgets (numbers come from analyze.py) ---
function points(value) {
  return (value > 0 ? "+" : "") + value.toFixed(1) + " points";
}

function drawAnalysis() {
  const a = DATA.analysis;
  const since = new Date(a.since.replace("Z", ":00Z"));
  setText("since", "Calculated from the GridPulse archive: every hour since " +
          since.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) + ".");

  // When should I charge?
  setText("best-hour", String(a.best_hour.hour).padStart(2, "0") + ":00");
  setText("best-hour-text", "On average the greenest hour (" + a.best_hour.share + " % renewable). " +
          "The least green is " + String(a.worst_hour.hour).padStart(2, "0") + ":00 (" + a.worst_hour.share + " %).");
  new Chart(document.getElementById("hour-chart"), {
    type: "bar",
    data: {
      labels: a.by_hour.map((share, h) => String(h).padStart(2, "0")),
      datasets: [{ label: "Average renewable share by hour (%)", data: a.by_hour,
                   backgroundColor: a.by_hour.map((share, h) => h === a.best_hour.hour ? GREEN : "#cfe8e4") }],
    },
    options: { plugins: { legend: { display: false } }, scales: { y: { min: 0 } } },
  });

  // Wind or sun?
  const winner = a.wind_gwh >= a.solar_gwh ? "Wind" : "Sun";
  setText("wind-sun", winner);
  setText("wind-sun-text", "Last 30 days: " + a.wind_gwh.toLocaleString("en-GB") + " GWh from wind, " +
          a.solar_gwh.toLocaleString("en-GB") + " GWh from solar.");

  // Weekend vs weekday
  if (a.weekend !== null && a.weekday !== null) {
    setText("weekend", points(a.weekend - a.weekday));
    setText("weekend-text", "Weekends: " + a.weekend + " % renewable on average, weekdays: " + a.weekday +
            " %. Fewer factories run at the weekend, so the same green power covers more of the use.");
  }

  // This week vs last week
  if (a.this_week !== null && a.last_week !== null) {
    setText("week", points(a.this_week - a.last_week));
    setText("week-text", "Last 7 days: " + a.this_week + " %. The 7 days before: " + a.last_week + " %.");
  }

  setText("over-100", a.over_100_hours + " hours");
  setText("streak", a.longest_green_streak + " hours");

  // Dunkelflaute: almost no wind and sun
  setText("dark", a.dunkelflaute.hours + " hours");
  setText("dark-text", "in the last 30 days with almost no wind and sun (under 10 % of production). " +
          (a.dunkelflaute.hours > 0 ? "In those hours coal ran at " + a.dunkelflaute.coal_gw +
           " GW and gas at " + a.dunkelflaute.gas_gw + " GW on average." : ""));

  // How good is the forecast?
  const errors = a.forecast_error;
  if (errors.length === 0) {
    setText("forecast-error", "Collecting");
    setText("forecast-error-text", "GridPulse has started saving the forecast. First results soon.");
  } else {
    const average = errors.reduce((sum, e) => sum + e.error, 0) / errors.length;
    setText("forecast-error", average.toFixed(1) + " points");
    setText("forecast-error-text", "Average miss between forecast and measured renewable share, over " +
            errors.length + " day(s). Measured since GridPulse started saving forecasts.");
  }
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
drawAnalysis();
drawHistory(7);

// New data is published every hour, so reload the page every 10 minutes.
setTimeout(() => location.reload(), 10 * 60 * 1000);
