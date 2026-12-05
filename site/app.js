// GridPulse page. DATA comes from data.js, which fetch.py writes every hour.
// Charts are drawn with Apache ECharts. Colours come from the CSS variables
// in style.css, so switching the theme only means: change the attribute, redraw.

const SOURCES = ["Solar", "Hydro", "Wind", "Biomass", "Gas", "Other", "Coal"];
const HISTORY = DATA.history;
const LAST = HISTORY.time.length - 1;
const LAST_24 = HISTORY.time.slice(-24).map((t, i) => LAST - 23 + i);  // indexes

let charts = [];

// --- small helpers ---
function css(name) {
  return getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim();
}

// unix seconds -> "14:00" in German time
function hour(seconds) {
  return new Date(seconds * 1000).toLocaleTimeString("en-GB", {
    timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit",
  });
}

// unix seconds -> "30 Nov" in German time
function day(seconds) {
  return new Date(seconds * 1000).toLocaleDateString("en-GB", {
    timeZone: "Europe/Berlin", day: "numeric", month: "short",
  });
}

function setText(id, text) {
  document.getElementById(id).textContent = text;
}

function average(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function points(value) {
  return (value > 0 ? "+" : "−") + Math.abs(value).toFixed(1) + " points";
}

// Settings every chart shares: fonts, tooltip and axis colours
function look() {
  return {
    textStyle: { fontFamily: "Inter, sans-serif", color: css("text") },
    tooltip: { backgroundColor: css("surface"), borderColor: css("border"), textStyle: { color: css("text") } },
  };
}
function axis() {
  return {
    axisLine: { lineStyle: { color: css("border") } },
    axisTick: { show: false },
    axisLabel: { color: css("muted"), fontFamily: "JetBrains Mono, monospace", fontSize: 11 },
    splitLine: { lineStyle: { color: css("border"), opacity: 0.6 } },
  };
}

function newChart(id, option) {
  const chart = echarts.init(document.getElementById(id));
  chart.setOption({ ...look(), ...option, tooltip: { ...look().tooltip, ...option.tooltip } });
  charts.push(chart);
  return chart;
}

// --- First screen ---

// The ring: filled to the renewable share
function ringOption(share, text) {
  return {
    series: [{
      type: "pie", radius: ["74%", "90%"], silent: true, label: { show: false },
      animationDurationUpdate: 400,
      data: [
        { value: Math.min(share, 100), itemStyle: { color: css("green") } },
        { value: Math.max(100 - share, 0), itemStyle: { color: css("track") } },
      ],
    }],
    graphic: [
      { type: "text", left: "center", top: "40%",
        style: { text: share.toFixed(1) + " %", fill: css("text"), font: "700 42px 'JetBrains Mono', monospace" } },
      { type: "text", left: "center", top: "58%",
        style: { text: text, fill: css("muted"), font: "14px Inter, sans-serif" } },
    ],
  };
}

// The mix bar: one bar split by source. i = one hour, or null = 24-hour average
function mixOption(i) {
  const values = SOURCES.map(name => i === null
    ? Math.round(average(LAST_24.map(j => HISTORY.sources[name][j])) * 10) / 10
    : HISTORY.sources[name][i]);
  const total = values.reduce((a, b) => a + b, 0);
  return {
    grid: { left: 0, right: 0, top: 0, bottom: 28 },
    legend: { bottom: 0, left: 0, icon: "rect", itemWidth: 10, itemHeight: 10, itemGap: 16, textStyle: { color: css("text") } },
    tooltip: { trigger: "item", formatter: p => p.seriesName + ": " + p.value + " GW (" + Math.round(p.value / total * 100) + " %)" },
    xAxis: { type: "value", show: false, max: total },
    yAxis: { type: "category", show: false, data: [""] },
    series: SOURCES.map((name, k) => ({
      type: "bar", name: name, stack: "mix", barWidth: "100%", data: [values[k]],
      itemStyle: { color: css(name.toLowerCase()) }, emphasis: { focus: "series" },
      label: { show: values[k] / total > 0.09, formatter: "{a}", color: "#fff", fontWeight: 600 },
    })),
  };
}

let ring, mix;

// Show one measured hour in the ring and the mix bar (null = latest / 24-hour average)
function showHour(i) {
  if (i === null) {
    ring.setOption(ringOption(DATA.now.share, "renewable at " + hour(DATA.now.time)));
    mix.setOption(mixOption(null), { replaceMerge: ["series"] });
    setText("ring-label", "Latest measurement");
    setText("mix-label", "Where the power came from, last 24 hours (average)");
  } else {
    ring.setOption(ringOption(HISTORY.share[i], "renewable at " + hour(HISTORY.time[i])));
    mix.setOption(mixOption(i), { replaceMerge: ["series"] });
    setText("ring-label", "Measured at " + hour(HISTORY.time[i]));
    setText("mix-label", "Where the power came from at " + hour(HISTORY.time[i]));
  }
}

function drawFirstScreen() {
  ring = newChart("ring", ringOption(DATA.now.share, ""));
  mix = newChart("mix", mixOption(null));
  showHour(null);

  // Line: the last 24 measured hours, then the forecast (dashed) for the rest of today.
  // One point per hour, so a gap between measured data and forecast shows as a gap.
  const lastTime = HISTORY.time[LAST];
  const forecastByTime = {};
  DATA.forecast.time.forEach((t, i) => { if (t > lastTime) forecastByTime[t] = DATA.forecast.share[i]; });
  const end = Math.max(lastTime, ...Object.keys(forecastByTime).map(Number));
  const times = [];
  for (let t = HISTORY.time[LAST - 23]; t <= end; t += 3600) times.push(t);
  const measured = times.map((t, k) => k < 24 ? HISTORY.share[LAST - 23 + k] : null);
  const forecast = times.map(t => t in forecastByTime ? forecastByTime[t] : null);

  // Shade the greenest 3 hours on the forecast line
  const g = DATA.greenest;
  // (by position, because an hour like "14:00" can be on the axis twice)
  const from = times.findIndex((t, k) => k >= 23 && t >= g.start);
  const to = times.findIndex((t, k) => k >= 23 && t >= g.start + 2 * 3600);
  const shade = g.start && from >= 0 ? [[{ xAxis: from }, { xAxis: to >= 0 ? to : times.length - 1 }]] : [];

  const dayChart = newChart("day", {
    grid: { left: 40, right: 12, top: 16, bottom: 24 },
    tooltip: { trigger: "axis", valueFormatter: v => (v === null || v === undefined) ? "no data" : v + " %" },
    xAxis: { type: "category", boundaryGap: false, data: times.map(hour), ...axis(), splitLine: { show: false } },
    yAxis: { type: "value", min: 0, max: v => Math.max(100, Math.ceil(v.max / 10) * 10), ...axis(),
             axisLabel: { ...axis().axisLabel, formatter: "{value}%" } },
    series: [
      { name: "Measured", type: "line", data: measured, smooth: 0.3, showSymbol: false,
        lineStyle: { width: 2.5, color: css("green") }, itemStyle: { color: css("green") },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1,
          [{ offset: 0, color: css("green") + "66" }, { offset: 1, color: css("green") + "00" }]) },
        markLine: { silent: true, symbol: "none", data: [{ yAxis: DATA.average_30d }],
          lineStyle: { color: css("muted"), type: "dashed" },
          label: { formatter: "30-day avg", position: "insideStartTop", color: css("muted") } } },
      { name: "Forecast", type: "line", data: forecast, smooth: 0.3, showSymbol: false,
        lineStyle: { width: 2, type: "dashed", color: css("green") }, itemStyle: { color: css("green") },
        markArea: { silent: true, itemStyle: { color: css("green") + "22" }, data: shade } },
    ],
  });

  // Hovering the line moves the ring and the mix bar to that hour
  dayChart.on("updateAxisPointer", event => {
    const index = event.axesInfo && event.axesInfo[0] ? event.axesInfo[0].value : null;
    if (index !== null && index < 24) showHour(LAST_24[index]);
  });
  dayChart.getZr().on("globalout", () => showHour(null));

  // Text cards
  if (g.start) {
    setText("green-time", hour(g.start) + "–" + hour(g.start + g.hours * 3600));
    setText("green-text", g.share + " % renewable expected (Energy-Charts forecast).");
  } else {
    setText("green-time", "Tomorrow");
    setText("green-text", "Fewer than 3 forecast hours left today.");
  }
  setText("compare", points(DATA.now.share - DATA.average_30d));
  setText("compare-text", "30-day average: " + DATA.average_30d + " % renewable.");
}

// --- What the data says (numbers come from analyze.py) ---
function drawAnalysis() {
  const a = DATA.analysis;
  const since = new Date(a.since.replace("Z", ":00Z"));
  setText("since", "Calculated with SQL from the GridPulse archive: every hour since " +
          since.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) + ".");

  // The green clock: 24 bars around a dial, the best hour lit
  const best = a.best_hour.hour;
  newChart("clock", {
    polar: { radius: ["34%", "80%"] },
    angleAxis: { type: "category", startAngle: 90, data: a.by_hour.map((s, h) => String(h).padStart(2, "0")),
                 ...axis(), axisLabel: { ...axis().axisLabel, interval: 2 } },
    radiusAxis: { ...axis(), axisLabel: { show: false }, axisLine: { show: false } },
    tooltip: { formatter: p => p.name + ":00 · " + p.value + " % renewable on average" },
    series: [{ type: "bar", coordinateSystem: "polar",
      data: a.by_hour.map((s, h) => ({ value: s, itemStyle: { color: h === best ? css("green") : css("green") + "55" } })),
      emphasis: { itemStyle: { color: css("green") } } }],
    graphic: [{ type: "text", left: "center", top: "middle",
      style: { text: String(best).padStart(2, "0") + ":00\ngreenest", fill: css("text"), align: "center",
               font: "700 18px 'JetBrains Mono', monospace" } }],
  });

  // Heat map: one cell per hour, one row per day
  const days = [...new Set(HISTORY.time.map(day))];
  const cells = HISTORY.time.map((t, i) => [Number(hour(t).slice(0, 2)), days.indexOf(day(t)), HISTORY.share[i]]);
  newChart("heat", {
    grid: { left: 52, right: 12, top: 8, bottom: 80 },
    tooltip: { formatter: p => days[p.value[1]] + ", " + String(p.value[0]).padStart(2, "0") + ":00 · " + p.value[2] + " %" },
    xAxis: { type: "category", data: [...Array(24).keys()].map(h => String(h).padStart(2, "0")), ...axis(),
             splitLine: { show: false }, axisLabel: { ...axis().axisLabel, interval: 2 } },
    yAxis: { type: "category", data: days, inverse: true, ...axis(), splitLine: { show: false },
             axisLabel: { ...axis().axisLabel, interval: 4 } },
    visualMap: { min: 0, max: 100, calculable: true, orient: "horizontal", left: "center", bottom: 0,
                 textStyle: { color: css("muted") }, inRange: { color: [css("track"), css("green")] },
                 formatter: v => Math.round(v) + "%" },
    series: [{ type: "heatmap", data: cells, itemStyle: { borderColor: css("surface"), borderWidth: 1 },
               emphasis: { itemStyle: { borderColor: css("text"), borderWidth: 1.5 } } }],
  });

  // Number tiles
  setText("wind-sun", a.wind_gwh >= a.solar_gwh ? "Wind" : "Sun");
  setText("wind-sun-text", "Last 30 days: " + a.wind_gwh.toLocaleString("en-GB") + " GWh from wind, " +
          a.solar_gwh.toLocaleString("en-GB") + " GWh from solar.");

  if (a.weekend !== null && a.weekday !== null) {
    setText("weekend", points(a.weekend - a.weekday));
    setText("weekend-text", "Weekends " + a.weekend + " %, weekdays " + a.weekday + " %. " +
            (a.weekend >= a.weekday
              ? "Fewer factories run, so the same green power covers more of the use."
              : "Right now the weather matters more than the day of the week."));
  }
  if (a.this_week !== null && a.last_week !== null) {
    setText("week", points(a.this_week - a.last_week));
    setText("week-text", "Last 7 days: " + a.this_week + " %. The 7 days before: " + a.last_week + " %.");
  }

  setText("over-100", a.over_100_hours + " hours");
  setText("over-100-text", a.over_100_hours > 0
    ? "in the last 30 days with more green power than Germany used. The rest was exported."
    : "No hour in the last 30 days had more green power than Germany used.");
  setText("streak", a.longest_green_streak + " hours");

  setText("dark", a.dunkelflaute.hours + " hours");
  setText("dark-text", "with almost no wind and sun (under 10 % of production), last 30 days." +
          (a.dunkelflaute.hours > 0 ? " Coal ran at " + a.dunkelflaute.coal_gw + " GW and gas at " +
           a.dunkelflaute.gas_gw + " GW on average." : ""));

  const errors = a.forecast_error;
  if (errors.length === 0) {
    setText("forecast-error", "Collecting");
    setText("forecast-error-text", "GridPulse has started saving the forecast. First results soon.");
  } else {
    setText("forecast-error", average(errors.map(e => e.error)).toFixed(1) + " points");
    setText("forecast-error-text", "Average miss between forecast and measured share, over " +
            errors.length + " day(s).");
  }
}

// --- The past 30 days: production by source, with a zoom slider ---
function drawSources() {
  newChart("sources", {
    grid: { left: 56, right: 12, top: 40, bottom: 70 },
    legend: { top: 0, left: 0, icon: "rect", itemWidth: 10, itemHeight: 10, textStyle: { color: css("text") } },
    tooltip: { trigger: "axis", order: "seriesDesc", valueFormatter: v => v + " GW" },
    xAxis: { type: "category", boundaryGap: false, data: HISTORY.time.map(t => day(t) + " " + hour(t)), ...axis(),
             splitLine: { show: false }, axisLabel: { ...axis().axisLabel, hideOverlap: true, formatter: v => v.split(" ").slice(0, 2).join(" ") } },
    yAxis: { type: "value", ...axis(), axisLabel: { ...axis().axisLabel, formatter: "{value} GW" } },
    dataZoom: [
      { type: "inside", start: 75, end: 100 },
      { type: "slider", start: 75, end: 100, height: 24, bottom: 12, borderColor: css("border"),
        textStyle: { color: css("muted") }, fillerColor: css("green") + "33", handleStyle: { color: css("green") } },
    ],
    series: SOURCES.map(name => ({
      type: "line", name: name, stack: "sources", data: HISTORY.sources[name], showSymbol: false,
      lineStyle: { width: 0 }, areaStyle: { color: css(name.toLowerCase()), opacity: 0.9 },
      itemStyle: { color: css(name.toLowerCase()) }, emphasis: { focus: "series" }, sampling: "lttb",
    })),
  });
}

// --- Theme: Fintech (dark) or Swiss (light), remembered in the browser ---
function drawAll() {
  charts.forEach(chart => chart.dispose());
  charts = [];
  drawFirstScreen();
  drawAnalysis();
  drawSources();
}

function setTheme(name) {
  document.documentElement.dataset.theme = name;
  setText("theme-button", name === "fintech" ? "Swiss" : "Fintech");
  try { localStorage.setItem("gridpulse-theme", name); } catch (e) {}
  drawAll();
}

document.getElementById("theme-button").addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "fintech" ? "swiss" : "fintech");
});
window.addEventListener("resize", () => charts.forEach(chart => chart.resize()));

// --- Start ---
let savedTheme = "fintech";
try { savedTheme = localStorage.getItem("gridpulse-theme") || "fintech"; } catch (e) {}
setText("updated", new Date(DATA.updated).toLocaleString("en-GB", { timeZone: "Europe/Berlin" }));
setTheme(savedTheme);

// New data is published every hour, so reload the page every 10 minutes.
setTimeout(() => location.reload(), 10 * 60 * 1000);
