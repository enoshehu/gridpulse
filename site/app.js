// GridPulse page. DATA comes from data.js, which fetch.py writes every hour.
// Charts are drawn with Apache ECharts. Colours come from the CSS variables
// in style.css, so switching the theme only means: change the attribute, redraw.
//
// The dashboard shows "now" first. Clicking an hour in the calendar (or a link
// like #day-2026-11-18-13) shows that day and hour instead.

const SOURCES = ["Solar", "Hydro", "Wind", "Biomass", "Gas", "Other", "Coal"];
// One symbol per source, used everywhere next to its colour (see VISION.md)
const ICON = { Solar: "☀️", Hydro: "💧", Wind: "💨", Biomass: "🌾", Gas: "🔥", Other: "⚡\uFE0F", Coal: "🪨" };
const withIcon = name => ICON[name] + " " + name;
const HISTORY = DATA.history;
const LAST = HISTORY.time.length - 1;

// --- time helpers (everything in German time) ---
function berlin(seconds, options) {
  return new Date(seconds * 1000).toLocaleString("en-GB", { timeZone: "Europe/Berlin", ...options });
}
const hour = s => berlin(s, { hour: "2-digit", minute: "2-digit" });                // "14:00"
const dayName = s => berlin(s, { weekday: "short", day: "numeric", month: "short" }); // "Wed 18 Nov"
function dayKey(seconds) {                                                          // "2026-11-18"
  const parts = berlin(seconds, { year: "numeric", month: "2-digit", day: "2-digit" }).split("/");
  return parts[2] + "-" + parts[1] + "-" + parts[0];
}
const hourNumber = s => Number(hour(s).slice(0, 2));
const utcToSeconds = text => Date.parse(text.replace("Z", ":00Z")) / 1000;          // "2026-12-05T13:00Z"

// Group the history by German calendar day: { "2026-11-18": [indexes], ... }
const DAYS = {};
HISTORY.time.forEach((t, i) => (DAYS[dayKey(t)] = DAYS[dayKey(t)] || []).push(i));
const DAY_KEYS = Object.keys(DAYS);

// Link to one hour on the dashboard, e.g. "#day-2026-11-18-13"
const linkTo = i => "#day-" + dayKey(HISTORY.time[i]) + "-" + String(hourNumber(HISTORY.time[i])).padStart(2, "0");

// --- small helpers ---
function css(name) {
  return getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim();
}
function setText(id, text) {
  document.getElementById(id).textContent = text;
}
// Text with links: parts is a list of strings and [text, href] pairs
function setLinks(id, parts) {
  const element = document.getElementById(id);
  element.textContent = "";
  parts.forEach(part => {
    if (typeof part === "string") return element.append(part);
    const a = document.createElement("a");
    a.textContent = part[0];
    a.href = part[1];
    element.append(a);
  });
}
function average(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}
function points(value) {
  return (value >= 0 ? "+" : "−") + Math.abs(value).toFixed(1) + " points";
}
// The 3 hours in a row with the highest average share: [position, average]
function bestWindow(shares) {
  let best = null;
  for (let k = 0; k + 3 <= shares.length; k++) {
    const avg = average(shares.slice(k, k + 3));
    if (best === null || avg > best[1]) best = [k, avg];
  }
  return best;
}

// --- chart helpers ---
let charts = {};

function look() {
  return {
    textStyle: { fontFamily: "Inter, sans-serif", color: css("text") },
    // confine: a tooltip never leaves its chart (and so never its card or the screen)
    tooltip: { confine: true, backgroundColor: css("surface"), borderColor: css("border"), textStyle: { color: css("text") } },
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
  charts[id] = chart;
  return chart;
}
function gradient(color) {
  return new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: color + "66" }, { offset: 1, color: color + "00" }]);
}

// =====================================================================
// Tab 1: the dashboard
// =====================================================================

// What is shown: null = now (latest hour), otherwise the history index of the chosen hour
let chosen = null;
let lineIndexes = [];   // the history indexes the line shows

function ringOption(share, text) {
  return {
    series: [{
      type: "pie", radius: ["74%", "90%"], silent: true, label: { show: false }, animationDurationUpdate: 400,
      data: [
        { value: Math.min(share, 100), itemStyle: { color: css("green") } },
        { value: Math.max(100 - share, 0), itemStyle: { color: css("track") } },
      ],
    }],
    graphic: [
      { type: "text", left: "center", top: "40%",
        style: { text: share.toFixed(1) + " %", fill: css("text"), font: "700 42px 'JetBrains Mono', monospace" } },
      { type: "text", left: "center", top: "58%", style: { text: text, fill: css("muted"), font: "14px Inter, sans-serif" } },
    ],
  };
}

// The donut: where the power came from. indexes = one hour, or a whole day (averaged)
function mixOption(indexes) {
  const values = SOURCES.map(name => Math.round(average(indexes.map(i => HISTORY.sources[name][i])) * 10) / 10);
  const total = values.reduce((a, b) => a + b, 0);
  const green = values.slice(0, 4).reduce((a, b) => a + b, 0);  // Solar, Hydro, Wind, Biomass
  const percent = name => Math.round(values[SOURCES.indexOf(name)] / total * 100);
  // Big symbol inside slices of 6 % or more; smaller slices get theirs outside, on a short line
  const label = name => percent(name) >= 6
    ? { show: true, position: "inside", formatter: ICON[name], fontSize: 24 }
    : { show: true, position: "outside", formatter: ICON[name], fontSize: 16 };
  return {
    tooltip: { trigger: "item", formatter: p => withIcon(p.name) + " · " + p.percent.toFixed(0) + " %<br>" + p.value + " GW" },
    // the legend doubles as the table: every source with its symbol and share of production
    legend: { bottom: 0, left: "center", icon: "rect", itemWidth: 10, itemHeight: 10, itemGap: 12,
              textStyle: { color: css("text"), fontFamily: "JetBrains Mono, monospace", fontSize: 12 },
              formatter: name => withIcon(name) + " " + percent(name) + "%" },
    series: [{
      type: "pie", radius: ["42%", "66%"], center: ["50%", "40%"], animationDurationUpdate: 400,
      itemStyle: { borderColor: css("surface"), borderWidth: 2 },
      avoidLabelOverlap: true,
      labelLine: { length: 8, length2: 6, lineStyle: { color: css("muted") } },
      emphasis: { scaleSize: 8, label: { fontSize: 30 } },
      data: SOURCES.map((name, k) => ({ name: name, value: values[k], label: label(name),
                                         itemStyle: { color: css(name.toLowerCase()) } })),
    }],
    graphic: [{ type: "text", left: "center", top: "35%",
      style: { text: total.toFixed(1) + " GW\n" + Math.round(green / total * 100) + " % green", align: "center",
               fill: css("text"), font: "600 14px 'JetBrains Mono', monospace", lineHeight: 20 } }],
  };
}

// Ring + donut for one hour (while the cursor is on the line)
function showHour(i) {
  charts.ring.setOption(ringOption(HISTORY.share[i], "renewable at " + hour(HISTORY.time[i])));
  setText("ring-label", "Renewable share, " + dayName(HISTORY.time[i]) + ", " + hour(HISTORY.time[i]));
  charts.mix.setOption(mixOption([i]));
  setText("mix-label", "Where the power came from at " + hour(HISTORY.time[i]));
}

// Ring + donut back to the chosen hour and day (when the cursor leaves the line)
function showChosen() {
  const i = chosen === null ? LAST : chosen;
  // the page background gets greener with this hour's renewable share
  document.documentElement.style.setProperty("--g", Math.min(Math.max(HISTORY.share[i], 0), 100) / 100);
  charts.ring.setOption(ringOption(HISTORY.share[i], "renewable at " + hour(HISTORY.time[i])));
  setText("ring-label", chosen === null ? "Latest measurement"
                                        : "Renewable share, " + dayName(HISTORY.time[i]) + ", " + hour(HISTORY.time[i]));
  charts.mix.setOption(mixOption(lineIndexes));
  setText("mix-label", chosen === null ? "Where the power came from, last 24 hours"
                                       : "Where the power came from on " + dayName(HISTORY.time[i]) + " (day average)");
}

function drawDay() {
  const now = chosen === null;
  let times, measured, forecast = [], shade = [];

  if (now) {
    // the last 24 measured hours, then the forecast for the rest of today (a gap stays a gap)
    lineIndexes = HISTORY.time.slice(-24).map((t, k) => LAST - 23 + k);
    const lastTime = HISTORY.time[LAST];
    const byTime = {};
    DATA.forecast.time.forEach((t, k) => { if (t > lastTime) byTime[t] = DATA.forecast.share[k]; });
    const end = Math.max(lastTime, ...Object.keys(byTime).map(Number));
    times = [];
    for (let t = HISTORY.time[LAST - 23]; t <= end; t += 3600) times.push(t);
    measured = times.map((t, k) => k < 24 ? HISTORY.share[lineIndexes[k]] : null);
    forecast = times.map(t => t in byTime ? byTime[t] : null);
    const g = DATA.greenest;
    const from = times.findIndex((t, k) => k >= 24 && t >= g.start);
    const to = times.findIndex((t, k) => k >= 24 && t >= g.start + 2 * 3600);
    if (g.start && from >= 0) shade = [[{ xAxis: from }, { xAxis: to >= 0 ? to : times.length - 1 }]];
    setText("day-label", "Last 24 hours, then the forecast for the rest of today. Hover to look back.");
  } else {
    // the whole chosen day
    lineIndexes = DAYS[dayKey(HISTORY.time[chosen])];
    times = lineIndexes.map(i => HISTORY.time[i]);
    measured = lineIndexes.map(i => HISTORY.share[i]);
    const best = bestWindow(measured);
    if (best) shade = [[{ xAxis: best[0] }, { xAxis: best[0] + 2 }]];
    setText("day-label", dayName(times[0]) + ", hour by hour. Hover to look at each hour.");
  }

  const position = now ? -1 : lineIndexes.indexOf(chosen);
  charts.day.setOption({
    grid: { left: 44, right: 12, top: 16, bottom: 24 },
    tooltip: { trigger: "axis", valueFormatter: v => (v === null || v === undefined) ? "no data" : v + " %" },
    xAxis: { type: "category", boundaryGap: false, data: times.map(hour), ...axis(), splitLine: { show: false } },
    yAxis: { type: "value", min: 0, max: v => Math.max(100, Math.ceil(v.max / 10) * 10), ...axis(),
             axisLabel: { ...axis().axisLabel, formatter: "{value}%" } },
    series: [
      { name: "Measured", type: "line", data: measured, smooth: 0.3, showSymbol: false,
        lineStyle: { width: 2.5, color: css("green") }, itemStyle: { color: css("green") }, areaStyle: { color: gradient(css("green")) },
        markLine: { silent: true, symbol: "none", data: [{ yAxis: DATA.average_30d }], lineStyle: { color: css("muted"), type: "dashed" },
                    label: { formatter: "30-day avg", position: "insideStartTop", color: css("muted") } },
        markArea: { silent: true, itemStyle: { color: css("green") + "22" }, data: now ? [] : shade },
        markPoint: { symbol: "circle", symbolSize: 12, label: { show: false },
                     itemStyle: { color: css("green"), borderColor: css("text"), borderWidth: 2 },
                     data: position < 0 ? [] : [{ coord: [position, measured[position]] }] } },
      { name: "Forecast", type: "line", data: forecast, smooth: 0.3, showSymbol: false,
        lineStyle: { width: 2, type: "dashed", color: css("green") }, itemStyle: { color: css("green") },
        markArea: { silent: true, itemStyle: { color: css("green") + "22" }, data: now ? shade : [] } },
    ],
  }, { replaceMerge: ["series", "xAxis"] });

  // The two cards change meaning: "now" looks ahead, a past day is summed up
  if (now) {
    const g = DATA.greenest;
    setText("green-label", "Greenest 3 hours left today");
    if (g.start) {
      setText("green-time", hour(g.start) + "–" + hour(g.start + g.hours * 3600));
      setLinks("green-text", [g.share + " % renewable expected. ", ["See the forecast", "#forecast"]]);
    } else {
      setText("green-time", "Tomorrow");
      setText("green-text", "Fewer than 3 forecast hours left today.");
    }
    setText("compare-label", "Compared with the 30-day average");
    setText("compare", points(DATA.now.share - DATA.average_30d));
    setText("compare-text", "30-day average: " + DATA.average_30d + " % renewable.");
  } else {
    const best = bestWindow(measured);
    setText("green-label", "Greenest 3 hours that day");
    if (best) {
      setText("green-time", hour(times[best[0]]) + "–" + hour(times[best[0]] + 3 * 3600));
      setText("green-text", best[1].toFixed(1) + " % renewable on average (measured).");
    }
    const low = Math.min(...measured), high = Math.max(...measured);
    setText("compare-label", "That day in numbers");
    setText("compare", average(measured).toFixed(1) + " %");
    setText("compare-text", "Day average. Lowest " + low + " % at " + hour(times[measured.indexOf(low)]) +
            ", highest " + high + " % at " + hour(times[measured.indexOf(high)]) + ".");
  }

  setText("showing", now ? "now: the latest measured hour" : dayName(HISTORY.time[chosen]) + ", " + hour(HISTORY.time[chosen]));
  document.getElementById("back-to-now").hidden = now;
  showChosen();
  drawCalendar();
}

// The calendar: one row per day, one cell per hour. Click a cell to show that hour.
let calendarZoom = null;
function drawCalendar() {
  const rows = DAY_KEYS.map(key => dayName(HISTORY.time[DAYS[key][0]]));
  const chosenDay = chosen === null ? null : dayKey(HISTORY.time[chosen]);
  const cells = HISTORY.time.map((t, i) => ({
    value: [hourNumber(t), DAY_KEYS.indexOf(dayKey(t)), HISTORY.share[i], i],
    itemStyle: dayKey(t) === chosenDay ? { borderColor: css("text"), borderWidth: i === chosen ? 3 : 1 } : undefined,
  }));
  if (calendarZoom === null) calendarZoom = [100 - 30 / DAY_KEYS.length * 100, 100];  // last 30 days first
  charts.calendar.setOption({
    grid: { left: 92, right: 36, top: 6, bottom: 78 },
    tooltip: { formatter: p => rows[p.value[1]] + ", " + String(p.value[0]).padStart(2, "0") + ":00 · " + p.value[2] + " % renewable" },
    xAxis: { type: "category", data: [...Array(24).keys()].map(h => String(h).padStart(2, "0")), ...axis(),
             splitLine: { show: false }, axisLabel: { ...axis().axisLabel, interval: 2 } },
    yAxis: { type: "category", data: rows, inverse: true, ...axis(), splitLine: { show: false } },
    dataZoom: [{ type: "inside", yAxisIndex: 0, start: calendarZoom[0], end: calendarZoom[1], zoomOnMouseWheel: false, moveOnMouseWheel: true },
               { type: "slider", yAxisIndex: 0, start: calendarZoom[0], end: calendarZoom[1], width: 14, right: 6, top: 6, bottom: 78,
                 borderColor: css("border"), fillerColor: css("green") + "33", showDetail: false, brushSelect: false }],
    visualMap: { min: 0, max: 100, dimension: 2, calculable: true, orient: "horizontal", left: "center", bottom: 4,
                 itemHeight: 160, itemWidth: 12,
                 textStyle: { color: css("muted") }, inRange: { color: [css("track"), css("green")] }, formatter: v => Math.round(v) + "%" },
    series: [{ type: "heatmap", data: cells, itemStyle: { borderColor: css("surface"), borderWidth: 1 },
               emphasis: { itemStyle: { borderColor: css("text"), borderWidth: 2 } } }],
  }, { replaceMerge: ["series"] });
}

function drawDashboard() {
  newChart("ring", ringOption(DATA.now.share, ""));
  newChart("mix", mixOption([LAST]));
  newChart("day", {});
  newChart("calendar", {});

  charts.day.on("updateAxisPointer", event => {
    const position = event.axesInfo && event.axesInfo[0] ? event.axesInfo[0].value : null;
    if (position !== null && position < lineIndexes.length) showHour(lineIndexes[position]);
  });
  charts.day.getZr().on("globalout", showChosen);
  charts.calendar.on("click", p => { location.hash = linkTo(p.value[3]); });
  charts.calendar.on("datazoom", () => {
    const zoom = charts.calendar.getOption().dataZoom[0];
    calendarZoom = [zoom.start, zoom.end];
  });
  drawDay();
}

// =====================================================================
// Tab 2: what the data says (numbers come from analyze.py)
// =====================================================================
function drawFindings() {
  const a = DATA.analysis;
  setText("since", "Calculated with SQL from the GridPulse archive: every hour since " +
          berlin(utcToSeconds(a.since), { day: "numeric", month: "long", year: "numeric" }) +
          ". Every number and link here changes with the data, every hour.");

  // Links to hours and days on the dashboard
  const hourLink = text => {
    const i = HISTORY.time.indexOf(utcToSeconds(text));
    return [dayName(utcToSeconds(text)) + ", " + hour(utcToSeconds(text)), i >= 0 ? linkTo(i) : "#now"];
  };
  const dayLink = day => [dayName(utcToSeconds(day + "T11:00Z")), DAYS[day] ? "#day-" + day + "-12" : "#now"];

  setText("record", a.record.share + " %");
  setLinks("record-text", ["The greenest single hour in the archive: ", hourLink(a.record.time), "."]);

  if (a.greenest_day && a.greyest_day) {
    setText("days", a.greenest_day.share + " / " + a.greyest_day.share + " %");
    setLinks("days-text", ["Greenest day on average: ", dayLink(a.greenest_day.day),
                           ". Greyest: ", dayLink(a.greyest_day.day), "."]);
  }

  setText("over-100", a.over_100_hours + " hours");
  setText("over-100-text", a.over_100_hours > 0
    ? "in the last 30 days with more green power than Germany used. The rest was exported."
    : "No hour in the last 30 days had more green power than Germany used.");

  setText("streak", a.longest_green_streak + " hours");
  if (a.streak_start) {
    setLinks("streak-text", ["in a row above 50 % renewable, last 30 days. It started ", hourLink(a.streak_start), "."]);
  } else {
    setText("streak-text", "No hour above 50 % renewable in the last 30 days.");
  }

  setText("dark", a.dunkelflaute.hours + " hours");
  if (a.dunkelflaute.hours > 0 && a.darkest_day) {
    setLinks("dark-text", ["with almost no wind and sun (under 10 % of production), last 30 days. " + ICON.Coal + " Coal ran at " +
      a.dunkelflaute.coal_gw + " GW and " + ICON.Gas + " gas at " + a.dunkelflaute.gas_gw + " GW on average. Worst day: ", dayLink(a.darkest_day), "."]);
  } else {
    setText("dark-text", "with almost no wind and sun (under 10 % of production), last 30 days.");
  }

  setText("wind-sun", a.wind_gwh >= a.solar_gwh ? ICON.Wind + " Wind" : ICON.Solar + " Sun");
  setText("wind-sun-text", "Last 30 days: " + ICON.Wind + " " + a.wind_gwh.toLocaleString("en-GB") + " GWh from wind, " +
          ICON.Solar + " " + a.solar_gwh.toLocaleString("en-GB") + " GWh from solar.");

  if (a.weekend !== null && a.weekday !== null) {
    setText("weekend", points(a.weekend - a.weekday));
    setText("weekend-text", "Weekends " + a.weekend + " %, weekdays " + a.weekday + " %. " +
            (a.weekend >= a.weekday ? "Fewer factories run, so the same green power covers more of the use."
                                    : "Right now the weather matters more than the day of the week."));
  }
  if (a.this_week !== null && a.last_week !== null) {
    setText("week", points(a.this_week - a.last_week));
    setText("week-emoji", a.this_week >= a.last_week ? "📈" : "📉");
    setText("week-text", "Last 7 days: " + a.this_week + " %. The 7 days before: " + a.last_week + " %.");
  }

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

  // Daily averages: one bar per day, click a bar to open that day
  const dailyAverage = DAY_KEYS.map(key => Math.round(average(DAYS[key].map(i => HISTORY.share[i])) * 10) / 10);
  newChart("daily", {
    grid: { left: 44, right: 12, top: 16, bottom: 28 },
    tooltip: { trigger: "axis", valueFormatter: v => v + " %" },
    xAxis: { type: "category", data: DAY_KEYS.map(key => dayName(HISTORY.time[DAYS[key][0]])), ...axis(), splitLine: { show: false } },
    yAxis: { type: "value", min: 0, ...axis(), axisLabel: { ...axis().axisLabel, formatter: "{value}%" } },
    series: [{ name: "Day average", type: "bar", barCategoryGap: "15%", cursor: "pointer",
      data: dailyAverage.map(v => ({ value: v, itemStyle: { color: v >= 100 ? css("green") : css("green") + "88" } })),
      markLine: { silent: true, symbol: "none", data: [{ yAxis: 100 }], lineStyle: { color: css("muted"), type: "dashed" },
                  label: { formatter: "100 %", position: "insideEndTop", color: css("muted") } } }],
  });
  charts.daily.on("click", p => { location.hash = "#day-" + DAY_KEYS[p.dataIndex] + "-12"; });

  // Production by source, 90 days, with zoom. Click anywhere to open that hour.
  newChart("sources", {
    grid: { left: 56, right: 12, top: 40, bottom: 70 },
    legend: { top: 0, left: 0, icon: "rect", itemWidth: 10, itemHeight: 10, textStyle: { color: css("text") }, formatter: withIcon },
    tooltip: { trigger: "axis", order: "seriesDesc",
               formatter: list => list[0].axisValue + list.map(p => "<br>" + p.marker + withIcon(p.seriesName) + "  <b>" + p.value + " GW</b>").join("") },
    xAxis: { type: "category", boundaryGap: false, data: HISTORY.time.map(t => dayName(t) + ", " + hour(t)), ...axis(),
             splitLine: { show: false }, axisLabel: { ...axis().axisLabel, hideOverlap: true, formatter: v => v.split(",")[0] } },
    yAxis: { type: "value", ...axis(), axisLabel: { ...axis().axisLabel, formatter: "{value} GW" } },
    dataZoom: [
      { type: "inside", start: 67, end: 100 },
      { type: "slider", start: 67, end: 100, height: 24, bottom: 12, borderColor: css("border"),
        textStyle: { color: css("muted") }, fillerColor: css("green") + "33", handleStyle: { color: css("green") } },
    ],
    series: SOURCES.map(name => ({
      type: "line", name: name, stack: "sources", data: HISTORY.sources[name], showSymbol: false,
      lineStyle: { width: 0 }, areaStyle: { color: css(name.toLowerCase()), opacity: 0.9 },
      itemStyle: { color: css(name.toLowerCase()) }, emphasis: { focus: "series" }, sampling: "lttb",
    })),
  });
  charts.sources.getZr().on("click", event => {
    if (event.offsetY > charts.sources.getHeight() - 70) return;  // clicks on the zoom slider
    const point = charts.sources.convertFromPixel({ seriesIndex: 0 }, [event.offsetX, event.offsetY]);
    if (point && point[0] >= 0 && point[0] <= LAST) location.hash = linkTo(Math.round(point[0]));
  });
}

// =====================================================================
// Tab 3: forecast
// =====================================================================
function drawForecast() {
  const g = DATA.greenest;
  const inWindow = t => g.start && t >= g.start && t < g.start + g.hours * 3600;
  newChart("forecast-chart", {
    grid: { left: 44, right: 12, top: 24, bottom: 28 },
    tooltip: { trigger: "axis", valueFormatter: v => v + " % expected" },
    xAxis: { type: "category", data: DATA.forecast.time.map(hour), ...axis(), splitLine: { show: false } },
    yAxis: { type: "value", min: 0, max: v => Math.max(100, Math.ceil(v.max / 10) * 10), ...axis(),
             axisLabel: { ...axis().axisLabel, formatter: "{value}%" } },
    series: [{ name: "Forecast", type: "bar", barCategoryGap: "20%",
      data: DATA.forecast.time.map((t, k) => ({ value: DATA.forecast.share[k],
        itemStyle: { color: inWindow(t) ? css("green") : css("green") + "55" } })),
      label: { show: true, position: "top", color: css("muted"), fontFamily: "JetBrains Mono, monospace", fontSize: 11, formatter: "{c}%" },
      markLine: { silent: true, symbol: "none", data: [{ yAxis: DATA.average_30d }], lineStyle: { color: css("muted"), type: "dashed" },
                  label: { formatter: "30-day avg", position: "insideStartTop", color: css("muted") } } }],
  });

  const errors = DATA.analysis.forecast_error;
  if (errors.length === 0) {
    setText("forecast-error", "Collecting");
    setText("forecast-error-text", "GridPulse has started saving the forecast. First results soon.");
  } else {
    setText("forecast-error", average(errors.map(e => e.error)).toFixed(1) + " points");
    setText("forecast-error-text", "Average miss between forecast and measured share, over " + errors.length +
            (errors.length === 1 ? " day" : " days") + ". Saved since 5 December 2026, so this grows every day.");
  }
  newChart("accuracy", {
    grid: { left: 44, right: 12, top: 16, bottom: 28 },
    tooltip: { trigger: "axis", valueFormatter: v => v + " points" },
    xAxis: { type: "category", data: errors.map(e => dayName(utcToSeconds(e.day + "T11:00Z"))), ...axis(), splitLine: { show: false } },
    yAxis: { type: "value", min: 0, ...axis() },
    series: [{ name: "Average miss", type: "bar", barMaxWidth: 28, data: errors.map(e => e.error), itemStyle: { color: css("green") } }],
  });
}

// =====================================================================
// Tabs, links and theme
// =====================================================================
function route() {
  const hash = location.hash.slice(1) || "now";
  const match = hash.match(/^day-(\d{4}-\d{2}-\d{2})-(\d{2})$/);
  const tab = match ? "now" : (["findings", "forecast"].includes(hash) ? hash : "now");

  document.querySelectorAll(".tab").forEach(section => (section.hidden = section.id !== "tab-" + tab));
  document.querySelectorAll("[data-tab]").forEach(link => link.classList.toggle("active", link.dataset.tab === tab));

  if (tab === "now") {
    let target = null;
    if (match && DAYS[match[1]]) {
      const indexes = DAYS[match[1]];
      target = indexes.find(i => hourNumber(HISTORY.time[i]) === Number(match[2]));
      if (target === undefined) target = indexes[indexes.length - 1];
    }
    if (target !== chosen) {
      chosen = target;
      drawDay();
    }
    if (match) window.scrollTo({ top: 0, behavior: "smooth" });
  }
  // charts in a tab that was hidden only get their real size now
  requestAnimationFrame(() => Object.values(charts).forEach(chart => chart.resize()));
}

function drawAll() {
  Object.values(charts).forEach(chart => chart.dispose());
  charts = {};
  drawDashboard();
  drawFindings();
  drawForecast();
}

function setTheme(name) {
  document.documentElement.dataset.theme = name;
  setText("theme-button", name === "fintech" ? "Swiss" : "Fintech");
  try { localStorage.setItem("gridpulse-theme", name); } catch (e) {}
  chosen = null;
  drawAll();
  route();
}

document.getElementById("theme-button").addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "fintech" ? "swiss" : "fintech");
});
window.addEventListener("hashchange", route);
// Each chart redraws when its own box changes size, so it always fits inside its card
const resizer = new ResizeObserver(entries => entries.forEach(e => {
  const chart = echarts.getInstanceByDom(e.target);
  if (chart) chart.resize();
}));
document.querySelectorAll(".chart").forEach(element => resizer.observe(element));

// Stat tiles lean a little towards the cursor (CSS only applies it with a mouse and without reduced motion)
document.querySelectorAll(".tilt").forEach(card => {
  card.addEventListener("pointermove", event => {
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5, y = (event.clientY - box.top) / box.height - 0.5;
    card.style.setProperty("--ry", (x * 8).toFixed(2) + "deg");
    card.style.setProperty("--rx", (-y * 8).toFixed(2) + "deg");
  });
  card.addEventListener("pointerleave", () => { card.style.removeProperty("--rx"); card.style.removeProperty("--ry"); });
});

// --- Start ---
let savedTheme = "fintech";
try { savedTheme = localStorage.getItem("gridpulse-theme") || "fintech"; } catch (e) {}
setText("updated", new Date(DATA.updated).toLocaleString("en-GB", { timeZone: "Europe/Berlin" }));
setTheme(savedTheme);

// New data is published every hour, so reload the page every 10 minutes (the chosen tab and day stay).
setTimeout(() => location.reload(), 10 * 60 * 1000);
