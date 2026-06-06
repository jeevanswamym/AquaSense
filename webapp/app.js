const config = window.AQUASENSE_CONFIG || {};
const supabaseUrl = normalizeSupabaseUrl(config.SUPABASE_URL || "");
const supabaseKey = (config.SUPABASE_ANON_KEY || "").trim();
const forceDemo = new URLSearchParams(window.location.search).has("demo");
const hasSupabase = !forceDemo && Boolean(supabaseUrl && supabaseKey && window.supabase);
const client = hasSupabase ? window.supabase.createClient(supabaseUrl, supabaseKey) : null;
const GREEN_REFLECTION_OFFSET_PERCENT = 0;

let currentProfile = null;
let latestReading = null;
let readings = [];
let selectedDeviceId = localStorage.getItem("aquasense-device-id") || "AQS-ESP32-001";
let currentReportUrl = null;
let deferredInstallPrompt = null;
let liveRefreshTimer = null;
const loadingStartedAt = Date.now();
const minimumLoadingMs = 900;
const LIVE_REFRESH_MS = 5000;

const demoReadings = [
  {
    device_id: "AQS-ESP32-001",
    rgb_red: 132,
    rgb_green: 248,
    rgb_blue: 119,
    rgb_clear: 530,
    temperature_c: 27.4,
    chlorophyll_percent: 31.6,
    tds_ppm: 412,
    latitude: 10.8505,
    longitude: 76.2711,
    created_at: new Date().toISOString()
  },
  {
    device_id: "AQS-ESP32-001",
    rgb_red: 154,
    rgb_green: 220,
    rgb_blue: 126,
    rgb_clear: 500,
    temperature_c: 27.1,
    chlorophyll_percent: 18.3,
    tds_ppm: 398,
    latitude: 10.8502,
    longitude: 76.2713,
    created_at: new Date(Date.now() - 3600000).toISOString()
  }
];

const elements = {
  loadingScreen: document.querySelector("#loadingScreen"),
  authScreen: document.querySelector("#authScreen"),
  appShell: document.querySelector("#appShell"),
  loginTab: document.querySelector("#loginTab"),
  signupTab: document.querySelector("#signupTab"),
  loginForm: document.querySelector("#loginForm"),
  signupForm: document.querySelector("#signupForm"),
  authMessage: document.querySelector("#authMessage"),
  demoNote: document.querySelector("#demoNote"),
  profileUniqueId: document.querySelector("#profileUniqueId"),
  menuToggle: document.querySelector("#menuToggle"),
  sideMenu: document.querySelector("#sideMenu"),
  menuBackdrop: document.querySelector("#menuBackdrop"),
  deviceForm: document.querySelector("#deviceForm"),
  deviceIdInput: document.querySelector("#deviceIdInput"),
  connectionState: document.querySelector("#connectionState"),
  rgbValue: document.querySelector("#rgbValue"),
  redGauge: document.querySelector("#redGauge"),
  greenGauge: document.querySelector("#greenGauge"),
  blueGauge: document.querySelector("#blueGauge"),
  redGaugeValue: document.querySelector("#redGaugeValue"),
  greenGaugeValue: document.querySelector("#greenGaugeValue"),
  blueGaugeValue: document.querySelector("#blueGaugeValue"),
  redGaugeStatus: document.querySelector("#redGaugeStatus"),
  greenGaugeStatus: document.querySelector("#greenGaugeStatus"),
  blueGaugeStatus: document.querySelector("#blueGaugeStatus"),
  temperatureValue: document.querySelector("#temperatureValue"),
  chlorophyllCard: document.querySelector("#chlorophyllCard"),
  chlorophyllValue: document.querySelector("#chlorophyllValue"),
  chlorophyllStatus: document.querySelector("#chlorophyllStatus"),
  tdsCard: document.querySelector("#tdsCard"),
  tdsValue: document.querySelector("#tdsValue"),
  tdsStatus: document.querySelector("#tdsStatus"),
  historySection: document.querySelector("#historySection"),
  historyTitle: document.querySelector("#historyTitle"),
  historySummary: document.querySelector("#historySummary"),
  historyFeed: document.querySelector("#historyFeed"),
  openMapButton: document.querySelector("#openMapButton"),
  showHistoryButton: document.querySelector("#showHistoryButton"),
  downloadReportButton: document.querySelector("#downloadReportButton"),
  installAppButton: document.querySelector("#installAppButton"),
  logoutButton: document.querySelector("#logoutButton"),
  mapDialog: document.querySelector("#mapDialog"),
  closeMapButton: document.querySelector("#closeMapButton"),
  mapContent: document.querySelector("#mapContent"),
  reportDialog: document.querySelector("#reportDialog"),
  closeReportButton: document.querySelector("#closeReportButton"),
  closeReportPanelButton: document.querySelector("#closeReportPanelButton"),
  reportStartDate: document.querySelector("#reportStartDate"),
  reportEndDate: document.querySelector("#reportEndDate"),
  generatePdfButton: document.querySelector("#generatePdfButton"),
  reportMessage: document.querySelector("#reportMessage")
};

elements.demoNote.classList.toggle("hidden", hasSupabase);
elements.deviceIdInput.value = selectedDeviceId;

elements.loginTab.addEventListener("click", () => switchAuthMode("login"));
elements.signupTab.addEventListener("click", () => switchAuthMode("signup"));
elements.loginForm.addEventListener("submit", handleLogin);
elements.signupForm.addEventListener("submit", handleSignup);
elements.deviceForm.addEventListener("submit", handleDeviceStatus);
elements.menuToggle.addEventListener("click", openMenu);
elements.menuBackdrop.addEventListener("click", closeMenu);
elements.openMapButton.addEventListener("click", openMap);
elements.showHistoryButton.addEventListener("click", () => elements.historySection.scrollIntoView({ behavior: "smooth" }));
elements.downloadReportButton.addEventListener("click", openReportDialog);
elements.generatePdfButton.addEventListener("click", downloadPdfReport);
elements.installAppButton.addEventListener("click", installMobileApp);
elements.logoutButton.addEventListener("click", logout);
elements.closeMapButton.addEventListener("click", () => elements.mapDialog.close());
elements.closeReportButton.addEventListener("click", () => elements.reportDialog.close());
elements.closeReportPanelButton.addEventListener("click", () => elements.reportDialog.close());
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeMenu();
  }
});

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  elements.installAppButton.disabled = false;
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

boot();

async function boot() {
  try {
    if (!hasSupabase) {
      return;
    }

    const { data } = await client.auth.getSession();
    if (data.session) {
      const profile = await fetchProfile(data.session.user.id);
      if (profile) {
        await enterApp(profile);
      }
    }
  } finally {
    if (!currentProfile) {
      await showAuthScreen();
    }
  }
}

async function showAuthScreen() {
  await waitForMinimumLoading();
  elements.loadingScreen.classList.add("hidden");
  elements.authScreen.classList.remove("hidden");
  elements.appShell.classList.add("hidden");
}

function switchAuthMode(mode) {
  const isLogin = mode === "login";
  elements.loginTab.classList.toggle("active", isLogin);
  elements.signupTab.classList.toggle("active", !isLogin);
  elements.loginForm.classList.toggle("hidden", !isLogin);
  elements.signupForm.classList.toggle("hidden", isLogin);
  elements.authMessage.textContent = "";
}

async function handleLogin(event) {
  event.preventDefault();
  setAuthMessage("Checking account...");

  const email = document.querySelector("#loginEmail").value.trim();
  const password = document.querySelector("#loginPassword").value;
  const uniqueId = normalizeUniqueId(document.querySelector("#loginUniqueId").value);

  if (!hasSupabase) {
    await enterApp({ full_name: "Demo Student", unique_user_id: uniqueId || "JEEVAN11", email });
    return;
  }

  if (!isValidSupabaseProjectUrl(supabaseUrl)) {
    setAuthMessage("Supabase URL is wrong. Use only https://YOUR_PROJECT.supabase.co, without /rest/v1.");
    return;
  }

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    setAuthMessage(error.message);
    return;
  }

  const profile = await fetchProfile(data.user.id);
  if (!profile || profile.unique_user_id !== uniqueId) {
    await client.auth.signOut();
    setAuthMessage("Unique user ID does not match this account.");
    return;
  }

  await enterApp(profile);
}

async function handleSignup(event) {
  event.preventDefault();
  setAuthMessage("Creating account...");

  const fullName = document.querySelector("#signupName").value.trim();
  const email = document.querySelector("#signupEmail").value.trim();
  const password = document.querySelector("#signupPassword").value;
  const uniqueId = normalizeUniqueId(document.querySelector("#signupUniqueId").value);

  if (!hasSupabase) {
    await enterApp({ full_name: fullName || "Demo Student", unique_user_id: uniqueId || "JEEVAN11", email });
    return;
  }

  if (!isValidSupabaseProjectUrl(supabaseUrl)) {
    setAuthMessage("Supabase URL is wrong. Use only https://YOUR_PROJECT.supabase.co, without /rest/v1.");
    return;
  }

  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        unique_user_id: uniqueId
      }
    }
  });
  if (error) {
    setAuthMessage(error.message);
    return;
  }

  const user = data.user;
  if (!user) {
    setAuthMessage("Check your email to confirm the account, then login.");
    return;
  }

  if (!data.session) {
    setAuthMessage("Check your email to confirm the account, then login.");
    return;
  }

  const { error: profileError } = await client.from("profiles").upsert({
    id: user.id,
    email,
    full_name: fullName,
    unique_user_id: uniqueId
  }, { onConflict: "id" });

  if (profileError) {
    setAuthMessage(profileError.message);
    return;
  }

  await enterApp({ full_name: fullName, unique_user_id: uniqueId, email });
}

async function enterApp(profile) {
  currentProfile = profile;
  await waitForMinimumLoading();
  elements.loadingScreen.classList.add("hidden");
  elements.profileUniqueId.textContent = profile.unique_user_id;
  elements.authScreen.classList.add("hidden");
  elements.appShell.classList.remove("hidden");
  setAuthMessage("");
  await refreshReadings();
  await checkDeviceStatus(selectedDeviceId);
  startLiveRefresh();
}

async function fetchProfile(userId) {
  const { data, error } = await client
    .from("profiles")
    .select("id,email,full_name,unique_user_id")
    .eq("id", userId)
    .single();

  if (error) {
    setAuthMessage(error.message);
    return null;
  }

  return data;
}

async function refreshReadings() {
  if (!currentProfile) {
    return;
  }

  if (!hasSupabase) {
    readings = demoReadings;
  } else {
    const { data, error } = await client
      .from("sensor_readings")
      .select("*")
      .eq("user_unique_id", currentProfile.unique_user_id)
      .eq("device_id", selectedDeviceId)
      .order("created_at", { ascending: false })
      .limit(24);

    if (error) {
      elements.historySummary.textContent = error.message;
      return;
    }
    readings = data || [];
  }

  latestReading = readings[0] || null;
  renderLatest();
  renderHistory();
}

async function handleDeviceStatus(event) {
  event.preventDefault();
  selectedDeviceId = elements.deviceIdInput.value.trim() || selectedDeviceId;
  localStorage.setItem("aquasense-device-id", selectedDeviceId);
  await checkDeviceStatus(selectedDeviceId);
  await refreshReadings();
}

async function checkDeviceStatus(deviceId) {
  if (!deviceId) {
    renderConnection(false, "Waiting for device ID");
    return;
  }

  if (!hasSupabase) {
    renderConnection(true, `Demo connected: ${deviceId}`);
    return;
  }

  try {
    const endpoint = `${config.DEVICE_STATUS_ENDPOINT || "/.netlify/functions/device-status"}?device_id=${encodeURIComponent(deviceId)}`;
    const response = await fetch(endpoint);
    const status = await response.json();
    if (!response.ok) {
      throw new Error(status.error || "Unable to check device");
    }

    renderConnection(
      status.connected,
      status.connected
        ? `Connected. Last seen ${formatRelative(status.last_seen_at)}`
        : `Offline. Last seen ${status.last_seen_at ? formatRelative(status.last_seen_at) : "never"}`
    );
  } catch (error) {
    renderConnection(false, error.message);
  }
}

function startLiveRefresh() {
  stopLiveRefresh();
  liveRefreshTimer = window.setInterval(async () => {
    if (!currentProfile) {
      return;
    }

    await refreshReadings();
    await checkDeviceStatus(selectedDeviceId);
  }, LIVE_REFRESH_MS);
}

function stopLiveRefresh() {
  if (liveRefreshTimer) {
    window.clearInterval(liveRefreshTimer);
    liveRefreshTimer = null;
  }
}

function renderConnection(connected, text) {
  elements.connectionState.innerHTML = `
    <span class="dot ${connected ? "online" : "offline"}"></span>
    <span>${escapeHtml(text)}</span>
  `;
}

function renderLatest() {
  if (!latestReading) {
    elements.rgbValue.textContent = "--";
    setGauge(elements.redGauge, elements.redGaugeValue, elements.redGaugeStatus, 0, "--");
    setGauge(elements.greenGauge, elements.greenGaugeValue, elements.greenGaugeStatus, 0, "--");
    setGauge(elements.blueGauge, elements.blueGaugeValue, elements.blueGaugeStatus, 0, "--");
    elements.temperatureValue.textContent = "-- °C";
    elements.chlorophyllValue.textContent = "--%";
    elements.chlorophyllStatus.textContent = "Waiting for reading";
    elements.chlorophyllStatus.className = "farmer-status";
    setProgressCard(elements.chlorophyllCard, 0, "warning");
    elements.tdsValue.textContent = "-- ppm";
    elements.tdsStatus.textContent = "Waiting for reading";
    elements.tdsStatus.className = "farmer-status";
    setProgressCard(elements.tdsCard, 0, "warning");
    elements.historyTitle.textContent = "No readings yet";
    elements.historySummary.textContent = "Connect the ESP32 and wait for data.";
    return;
  }

  const red = Number(latestReading.rgb_red);
  const green = Number(latestReading.rgb_green);
  const blue = Number(latestReading.rgb_blue);
  const clear = Number(latestReading.rgb_clear) || Math.max(red, green, blue, 1);
  const redPercent = reflectionPercent(red, clear);
  const greenPercent = reflectionPercent(green, clear, GREEN_REFLECTION_OFFSET_PERCENT);
  const bluePercent = reflectionPercent(blue, clear);
  const averageReflection = Math.round((redPercent + greenPercent + bluePercent) / 3);
  const chlorophyllStatus = getRangeStatus(Number(latestReading.chlorophyll_percent), 10, 40, "%", "Good for fish farming", "Too low", "Too high");
  const tdsStatus = getRangeStatus(Number(latestReading.tds_ppm), 200, 500, " ppm", "Good for freshwater fish", "Too low", "Too high");

  elements.rgbValue.textContent = `${Math.min(100, averageReflection)}%`;
  setGauge(elements.redGauge, elements.redGaugeValue, elements.redGaugeStatus, redPercent, `${Math.round(redPercent)}%`);
  setGauge(elements.greenGauge, elements.greenGaugeValue, elements.greenGaugeStatus, greenPercent, `${Math.round(greenPercent)}%`);
  setGauge(elements.blueGauge, elements.blueGaugeValue, elements.blueGaugeStatus, bluePercent, `${Math.round(bluePercent)}%`);
  elements.temperatureValue.textContent = `${number(latestReading.temperature_c)} °C`;
  elements.chlorophyllValue.textContent = `${number(latestReading.chlorophyll_percent)}%`;
  setFarmerStatus(elements.chlorophyllStatus, chlorophyllStatus);
  setProgressCard(elements.chlorophyllCard, Number(latestReading.chlorophyll_percent), chlorophyllStatus.type);
  elements.tdsValue.textContent = `${number(latestReading.tds_ppm)} ppm`;
  setFarmerStatus(elements.tdsStatus, tdsStatus);
  setProgressCard(elements.tdsCard, Number(latestReading.tds_ppm) / 700 * 100, tdsStatus.type);
  elements.historyTitle.textContent = `${readings.length} collected sample${readings.length === 1 ? "" : "s"}`;
  elements.historySummary.textContent = `Newest: ${formatDateTime(latestReading.created_at)}`;
}

function renderHistory() {
  if (!readings.length) {
    elements.historyFeed.innerHTML = "";
    return;
  }

  elements.historyFeed.innerHTML = readings.map((reading) => `
    <article class="history-card">
      <div class="history-visual">${number(reading.chlorophyll_percent)}%</div>
      <div class="history-body">
        <strong>${escapeHtml(qualityLabel(reading.chlorophyll_percent))} chlorophyll sample</strong>
        <p>${formatDateTime(reading.created_at)}</p>
        <p>Device ${escapeHtml(reading.device_id)}</p>
        <p>RGB ${reading.rgb_red}/${reading.rgb_green}/${reading.rgb_blue}</p>
        <p>${number(reading.temperature_c)} °C · ${number(reading.tds_ppm)} ppm</p>
      </div>
    </article>
  `).join("");
}

function openMap() {
  if (!latestReading || latestReading.latitude === null || latestReading.longitude === null) {
    elements.mapContent.innerHTML = `<div class="map-empty">No GPS location is available yet. Place the NEO-8M near a window or outdoors and wait for a satellite fix.</div>`;
    elements.mapDialog.showModal();
    return;
  }

  const lat = Number(latestReading.latitude);
  const lng = Number(latestReading.longitude);
  const bbox = `${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}`;
  elements.mapContent.innerHTML = `
    <iframe
      title="AquaSense GPS map"
      src="https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}">
    </iframe>
  `;
  elements.mapDialog.showModal();
}

function openReportDialog() {
  closeMenu();
  setDefaultReportDates();
  elements.reportMessage.textContent = "";
  elements.reportDialog.showModal();
}

function downloadPdfReport() {
  const selectedReadings = filterReadingsByDate();
  const fileName = `AquaSense-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  const pdfBlob = createPdfReport(selectedReadings);
  const url = URL.createObjectURL(pdfBlob);
  currentReportUrl = url;
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  elements.reportMessage.textContent = `PDF report created with ${selectedReadings.length} reading${selectedReadings.length === 1 ? "" : "s"}.`;
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

async function installMobileApp() {
  closeMenu();
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    return;
  }
  alert("To install AquaSense on mobile, open this site in Chrome or Edge and choose Add to Home screen from the browser menu.");
}

async function logout() {
  stopLiveRefresh();
  if (hasSupabase) {
    await client.auth.signOut();
  }
  currentProfile = null;
  latestReading = null;
  readings = [];
  elements.loadingScreen.classList.add("hidden");
  elements.appShell.classList.add("hidden");
  elements.authScreen.classList.remove("hidden");
}

function waitForMinimumLoading() {
  const elapsed = Date.now() - loadingStartedAt;
  const remaining = Math.max(0, minimumLoadingMs - elapsed);
  return new Promise((resolve) => setTimeout(resolve, remaining));
}

function showView(viewId) {
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === viewId));
  document.querySelectorAll(".menu-item[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewId);
  });
  closeMenu();
}

function openMenu() {
  elements.sideMenu.classList.add("open");
  elements.menuBackdrop.classList.add("open");
}

function closeMenu() {
  elements.sideMenu.classList.remove("open");
  elements.menuBackdrop.classList.remove("open");
}

function setGauge(gauge, label, statusLabel, percent, value) {
  const clamped = Math.min(100, Math.max(0, Number(percent) || 0));
  const status = getRangeStatus(clamped, 15, 65, "%", "Normal for pond water", "Low reflection", "High reflection");
  gauge.style.setProperty("--gauge-value", `${clamped}%`);
  gauge.classList.toggle("is-ok", status.type === "ok");
  gauge.classList.toggle("is-warning", status.type !== "ok");
  label.textContent = value === "--" ? "--" : value;
  statusLabel.textContent = value === "--" ? "Waiting" : status.message;
  statusLabel.className = status.type === "ok" ? "status-ok" : "status-warning";
}

function setProgressCard(card, percent, type) {
  const clamped = Math.min(100, Math.max(0, Number(percent) || 0));
  card.style.setProperty("--reading-value", `${clamped}%`);
  card.classList.toggle("is-ok", type === "ok");
  card.classList.toggle("is-warning", type !== "ok");
}

function setAuthMessage(message) {
  elements.authMessage.textContent = message;
}

function normalizeUniqueId(value) {
  return value.trim().toUpperCase().replace(/\s+/g, "-");
}

function qualityLabel(value) {
  const percent = Number(value);
  if (percent < 20) {
    return "Low";
  }
  if (percent < 55) {
    return "Moderate";
  }
  return "High";
}

function getRangeStatus(value, min, max, unit, okMessage, lowMessage, highMessage) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return { type: "warning", message: "Waiting for reading" };
  }
  if (numeric < min) {
    return { type: "warning", message: `${lowMessage}. Normal ${min}-${max}${unit}` };
  }
  if (numeric > max) {
    return { type: "warning", message: `${highMessage}. Normal ${min}-${max}${unit}` };
  }
  return { type: "ok", message: okMessage };
}

function setFarmerStatus(element, status) {
  element.textContent = status.message;
  element.className = `farmer-status ${status.type === "ok" ? "is-ok" : "is-warning"}`;
}

function number(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric.toFixed(1).replace(/\.0$/, "") : "--";
}

function setDefaultReportDates() {
  if (!readings.length) {
    const today = toDateInputValue(new Date());
    elements.reportStartDate.value = today;
    elements.reportEndDate.value = today;
    return;
  }

  const dates = readings.map((reading) => new Date(reading.created_at).getTime());
  elements.reportStartDate.value = toDateInputValue(new Date(Math.min(...dates)));
  elements.reportEndDate.value = toDateInputValue(new Date(Math.max(...dates)));
}

function filterReadingsByDate() {
  const startValue = elements.reportStartDate.value;
  const endValue = elements.reportEndDate.value;
  const start = startValue ? new Date(`${startValue}T00:00:00`).getTime() : -Infinity;
  const end = endValue ? new Date(`${endValue}T23:59:59`).getTime() : Infinity;

  return readings.filter((reading) => {
    const time = new Date(reading.created_at).getTime();
    return time >= start && time <= end;
  });
}

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createPdfReport(reportReadings) {
  const reportDate = new Date();
  const doc = createPdfCanvas();
  const rangeText = `${elements.reportStartDate.value || "All"} to ${elements.reportEndDate.value || "All"}`;

  drawReportHeader(doc, reportDate, rangeText, reportReadings);

  if (!reportReadings.length) {
    drawEmptyReport(doc);
    drawReportFooter(doc);
    return doc.toBlob();
  }

  drawAnalysisTable(doc, reportReadings[0]);
  drawAlgaeControlNotes(doc);
  drawCollectedSummary(doc, reportReadings);
  drawReportFooter(doc);
  return doc.toBlob();
}

function reflectionPercent(value, clear, offsetPercent = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  const clearValue = Number(clear) || numeric || 1;
  return Math.round(Math.min(100, Math.max(0, numeric / clearValue * 100 + offsetPercent)));
}

function drawReportHeader(doc, reportDate, rangeText, reportReadings = []) {
  const headerBlue = [0.02, 0.32, 0.48];
  const reportCode = buildReportCode(reportDate);
  const machineCode = buildQrReportText(reportCode, reportDate, rangeText, reportReadings);
  doc.fillRect(0, 0, 612, 842, [1, 1, 1]);
  doc.fillRect(0, 724, 612, 118, headerBlue);
  doc.text(418, 824, `Regd. No.: ${reportCode}`, 8, "bold", [1, 1, 1]);
  drawPdfLogo(doc, 28, 762);
  doc.text(82, 792, "AquaSense", 24, "bold", [1, 1, 1]);
  doc.text(82, 768, "Water Quality Report", 18, "bold", [1, 1, 1]);
  doc.text(384, 790, "+91 9280002512", 10, "regular", [0.9, 0.98, 1]);
  doc.text(384, 768, "Jeevanswamym@gmail.com", 10, "regular", [0.9, 0.98, 1]);

  doc.fillRect(0, 622, 612, 102, [0.99, 0.995, 1]);
  doc.fillRect(300, 632, 1, 82, [0.55, 0.6, 0.64]);
  doc.fillRect(496, 632, 1, 82, [0.55, 0.6, 0.64]);

  doc.text(20, 704, `Farmer: ${currentProfile?.full_name || "AquaSense user"}`, 10, "bold", [0.04, 0.08, 0.12]);
  doc.text(20, 688, `Unique ID: ${currentProfile?.unique_user_id || "-"}`, 9, "regular", [0.04, 0.08, 0.12]);
  doc.text(20, 672, `Device ID: ${selectedDeviceId || "AQS-ESP32-001"}`, 9, "regular", [0.04, 0.08, 0.12]);
  doc.text(20, 656, `Date range: ${rangeText}`, 9, "regular", [0.04, 0.08, 0.12]);
  doc.text(20, 640, `Report ID: ${reportCode}`, 9, "regular", [0.04, 0.08, 0.12]);

  drawBarcode(doc, 318, 690, reportCode);
  doc.text(318, 668, `Collected on : ${reportDate.toLocaleDateString()} ${reportDate.toLocaleTimeString()}`, 8, "regular", [0.04, 0.08, 0.12]);
  doc.text(318, 653, `Reported on  : ${reportDate.toLocaleDateString()} ${reportDate.toLocaleTimeString()}`, 8, "regular", [0.04, 0.08, 0.12]);
  doc.text(318, 638, "Barcode generated from report ID", 7, "regular", [0.35, 0.39, 0.43]);

  drawQrBlock(doc, 504, 630, 84, machineCode);
  doc.text(515, 626, "Scan full report details", 7, "regular", [0.04, 0.08, 0.12]);

  doc.fillRect(16, 618, 580, 1, [0.25, 0.3, 0.34]);
  drawCenteredText(doc, 598, "WATER QUALITY ANALYSIS", 13, "bold", [0.04, 0.08, 0.12]);
  drawCenteredText(doc, 581, "AQUASENSE SENSOR REPORT", 10, "bold", [0.04, 0.08, 0.12]);
  doc.y = 558;
}

function drawPdfLogo(doc, x, y) {
  doc.fillRect(x, y, 42, 42, [1, 1, 1]);
  doc.strokeRect(x, y, 42, 42, [0.7, 0.93, 0.95]);
  doc.text(x + 9, y + 15, "AS", 16, "bold", [0.02, 0.32, 0.48]);
  doc.fillRect(x + 5, y + 5, 32, 4, [0.12, 0.82, 0.78]);
  doc.fillRect(x + 5, y + 33, 32, 4, [0.12, 0.46, 0.84]);
}

function drawBarcode(doc, x, y, value) {
  const code39 = {
    "0": "nnnwwnwnw", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn",
    "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw",
    "8": "wnnwnnwnn", "9": "nnwwnnwnn", "A": "wnnnnwnnw", "B": "nnwnnwnnw",
    "C": "wnwnnwnnn", "D": "nnnnwwnnw", "E": "wnnnwwnnn", "F": "nnwnwwnnn",
    "G": "nnnnnwwnw", "H": "wnnnnwwnn", "I": "nnwnnwwnn", "J": "nnnnwwwnn",
    "K": "wnnnnnnww", "L": "nnwnnnnww", "M": "wnwnnnnwn", "N": "nnnnwnnww",
    "O": "wnnnwnnwn", "P": "nnwnwnnwn", "Q": "nnnnnnwww", "R": "wnnnnnwwn",
    "S": "nnwnnnwwn", "T": "nnnnwnwwn", "U": "wwnnnnnnw", "V": "nwwnnnnnw",
    "W": "wwwnnnnnn", "X": "nwnnwnnnw", "Y": "wwnnwnnnn", "Z": "nwwnwnnnn",
    "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "*": "nwnnwnwnn"
  };
  const encoded = `*${String(value).toUpperCase().replace(/[^0-9A-Z .-]/g, "")}*`;
  const narrow = 0.3;
  const wide = narrow * 3;
  let cursor = x;
  for (const char of encoded) {
    const pattern = code39[char] || code39["-"];
    for (let index = 0; index < pattern.length; index++) {
      const width = pattern[index] === "w" ? wide : narrow;
      if (index % 2 === 0) {
        doc.fillRect(cursor, y, width, 24, [0.02, 0.02, 0.02]);
      }
      cursor += width;
    }
    cursor += narrow;
  }
  doc.text(x + 4, y - 10, value, 6, "regular", [0.04, 0.08, 0.12]);
}

function drawQrBlock(doc, x, y, size, value) {
  doc.fillRect(x, y, size, size, [1, 1, 1]);
  doc.strokeRect(x, y, size, size, [0.2, 0.24, 0.28]);

  if (typeof qrcode === "function") {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const moduleCount = qr.getModuleCount();
    const quietZone = 3;
    const moduleSize = size / (moduleCount + quietZone * 2);
    for (let row = 0; row < moduleCount; row++) {
      for (let col = 0; col < moduleCount; col++) {
        if (qr.isDark(row, col)) {
          doc.fillRect(
            x + (col + quietZone) * moduleSize,
            y + size - (row + quietZone + 1) * moduleSize,
            moduleSize,
            moduleSize,
            [0.02, 0.02, 0.02]
          );
        }
      }
    }
    return;
  }

  drawFallbackQrPattern(doc, x, y, size, value);
}

function drawFallbackQrPattern(doc, x, y, size, value) {
  const module = size / 21;
  let seed = hashString(value);
  for (let row = 0; row < 21; row++) {
    for (let col = 0; col < 21; col++) {
      seed = nextSeed(seed);
      if ((seed & 3) !== 0) {
        doc.fillRect(x + col * module, y + row * module, module * 0.82, module * 0.82, [0.02, 0.02, 0.02]);
      }
    }
  }
}

function drawAnalysisTable(doc, reading) {
  const startY = doc.y;
  drawTableHeader(doc, doc.y);
  const rows = buildReportRows(reading);
  rows.forEach((row) => drawTableRow(doc, row));
  const bottomY = doc.y;
  doc.strokeRect(16, bottomY, 580, startY - bottomY, [0.25, 0.3, 0.34]);
  [232, 346, 438].forEach((x) => doc.fillRect(x, bottomY, 1, startY - bottomY, [0.65, 0.69, 0.72]));
  doc.y -= 18;
}

function drawTableHeader(doc, y) {
  doc.fillRect(16, y - 24, 580, 24, [0.9, 0.94, 0.96]);
  doc.strokeRect(16, y - 24, 580, 24, [0.25, 0.3, 0.34]);
  doc.text(24, y - 16, "TEST", 10, "bold", [0.04, 0.08, 0.12]);
  doc.text(252, y - 16, "VALUE", 10, "bold", [0.04, 0.08, 0.12]);
  doc.text(366, y - 16, "UNIT", 10, "bold", [0.04, 0.08, 0.12]);
  doc.text(454, y - 16, "REFERENCE", 10, "bold", [0.04, 0.08, 0.12]);
  doc.y = y - 24;
}

function drawTableRow(doc, row) {
  const y = doc.y;
  doc.strokeRect(16, y - 26, 580, 26, [0.65, 0.69, 0.72]);
  doc.text(24, y - 17, row.test, 10, row.bold ? "bold" : "regular", [0.04, 0.08, 0.12]);
  if (row.flag) {
    doc.text(236, y - 17, row.flag, 10, "bold", row.flag === "N" ? [0.08, 0.48, 0.22] : [0.75, 0.16, 0.12]);
  }
  doc.text(252, y - 17, row.value, 10, row.bold ? "bold" : "regular", [0.04, 0.08, 0.12]);
  doc.text(366, y - 17, row.unit, 10, "regular", [0.04, 0.08, 0.12]);
  doc.text(454, y - 17, row.reference, 10, "regular", [0.04, 0.08, 0.12]);
  doc.y -= 26;
}

function buildReportRows(reading) {
  const redPercent = reflectionPercent(reading.rgb_red, reading.rgb_clear);
  const greenPercent = reflectionPercent(reading.rgb_green, reading.rgb_clear, GREEN_REFLECTION_OFFSET_PERCENT);
  const bluePercent = reflectionPercent(reading.rgb_blue, reading.rgb_clear);
  return [
    reportRow("RGB RED REFLECTION", redPercent, "%", "15 - 65", 15, 65),
    reportRow("RGB GREEN REFLECTION", greenPercent, "%", "15 - 65", 15, 65),
    reportRow("RGB BLUE REFLECTION", bluePercent, "%", "15 - 65", 15, 65),
    reportRow("TEMPERATURE", Number(reading.temperature_c), "C", "24 - 32", 24, 32),
    reportRow("CHLOROPHYLL", Number(reading.chlorophyll_percent), "%", "10 - 40", 10, 40, true),
    reportRow("TDS VALUE", Number(reading.tds_ppm), "ppm", "200 - 500", 200, 500, true)
  ];
}

function reportRow(test, value, unit, reference, min, max, bold = false) {
  const numeric = Number(value);
  let flag = "";
  if (Number.isFinite(numeric)) {
    flag = numeric < min ? "L" : numeric > max ? "H" : "N";
  }
  return { test, value: number(value), unit, reference, flag, bold };
}

function drawAlgaeControlNotes(doc) {
  const top = doc.y;
  const lineColor = [0.75, 0.8, 0.83];
  doc.fillRect(16, top - 122, 580, 122, [0.95, 0.97, 0.98]);
  doc.strokeRect(16, top - 122, 580, 122, lineColor);
  doc.text(26, top - 18, "Notes:", 10, "bold", [0.04, 0.08, 0.12]);
  const notes = [
    "Cut nutrients: Control feed, runoff, and waste to starve algae of nitrogen and phosphorus.",
    "Aerate & mix: Use aerators or paddlewheels to circulate water and disrupt stagnant layers algae love.",
    "Block sunlight: Apply pond dyes or floating covers to stop the photosynthesis needed for growth.",
    "Use bio-controls: Stock filter-feeding fish like tilapia or silver carp to naturally eat the algae.",
    "Apply targeted treatments: Use algicides or ultrasound as a last resort, keeping fish safety in mind."
  ];
  notes.forEach((note, index) => {
    const y = top - 38 - index * 17;
    doc.text(28, y, `${index + 1}.`, 8, "bold", [0.04, 0.08, 0.12]);
    doc.text(44, y, note, 7.5, "regular", [0.04, 0.08, 0.12]);
  });
  doc.y = top - 142;
}

function drawCollectedSummary(doc, reportReadings) {
  const top = doc.y;
  doc.text(26, top, "Collected Data Summary", 10, "bold", [0.04, 0.08, 0.12]);
  doc.text(26, top - 16, `Total readings in selected range: ${reportReadings.length}`, 8, "regular", [0.04, 0.08, 0.12]);
  reportReadings.slice(0, 3).forEach((reading, index) => {
    const y = top - 36 - index * 16;
    doc.text(26, y, `${index + 1}. ${formatDateTime(reading.created_at)} | Chl ${number(reading.chlorophyll_percent)}% | TDS ${number(reading.tds_ppm)} ppm`, 8, "regular", [0.04, 0.08, 0.12]);
  });
}

function drawEmptyReport(doc) {
  doc.fillRect(16, 530, 580, 54, [1, 0.96, 0.9]);
  doc.strokeRect(16, 530, 580, 54, [0.82, 0.52, 0.2]);
  doc.text(28, 562, "No readings available in the selected date range.", 12, "bold", [0.75, 0.16, 0.12]);
  doc.text(28, 544, "Connect the ESP32 and wait for sensor data, then download the report again.", 9, "regular", [0.04, 0.08, 0.12]);
}

function drawReportFooter(doc) {
  doc.text(38, 126, currentProfile?.unique_user_id || "Client ID", 8, "bold", [0.04, 0.08, 0.12]);
  doc.text(38, 110, "AquaSense operator", 7, "regular", [0.04, 0.08, 0.12]);
  doc.text(482, 126, "AquaSense", 8, "bold", [0.04, 0.08, 0.12]);
  doc.text(482, 110, "Farmer adviser", 7, "regular", [0.04, 0.08, 0.12]);
  doc.text(284, 104, "Page 1 of 1", 8, "regular", [0.04, 0.08, 0.12]);
  doc.fillRect(0, 88, 612, 4, [0.02, 0.32, 0.48]);
  drawCenteredText(doc, 56, "Generated by AquaSense water quality monitoring system.", 8, "regular", [0.35, 0.39, 0.43]);
  doc.fillRect(0, 0, 612, 14, [0.02, 0.32, 0.48]);
}

function buildReportCode(reportDate) {
  const stamp = [
    reportDate.getFullYear(),
    String(reportDate.getMonth() + 1).padStart(2, "0"),
    String(reportDate.getDate()).padStart(2, "0"),
    String(reportDate.getHours()).padStart(2, "0"),
    String(reportDate.getMinutes()).padStart(2, "0"),
    String(reportDate.getSeconds()).padStart(2, "0")
  ].join("");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `AQS-${currentProfile?.unique_user_id || "USER"}-${stamp}-${suffix}`;
}

function buildQrReportText(reportCode, reportDate, rangeText, reportReadings) {
  const latest = reportReadings[0] || {};
  const red = reflectionPercent(latest.rgb_red, latest.rgb_clear);
  const green = reflectionPercent(latest.rgb_green, latest.rgb_clear, GREEN_REFLECTION_OFFSET_PERCENT);
  const blue = reflectionPercent(latest.rgb_blue, latest.rgb_clear);
  return [
    "AquaSense Water Quality Report",
    `Reg No: ${reportCode}`,
    `Farmer: ${currentProfile?.full_name || "AquaSense user"}`,
    `Client ID: ${currentProfile?.unique_user_id || "-"}`,
    `Device: ${selectedDeviceId || "AQS-ESP32-001"}`,
    `Date range: ${rangeText}`,
    `Report time: ${reportDate.toLocaleString()}`,
    `Readings: ${reportReadings.length}`,
    `RGB reflection: R ${red}% / G ${green}% / B ${blue}%`,
    `Temperature: ${number(latest.temperature_c)} C`,
    `Chlorophyll: ${number(latest.chlorophyll_percent)}%`,
    `TDS: ${number(latest.tds_ppm)} ppm`,
    "Phone: +91 9280002512",
    "Email: Jeevanswamym@gmail.com"
  ].join("\n");
}

function drawCenteredText(doc, y, value, size, weight, color) {
  const approximateWidth = value.length * size * 0.54;
  doc.text((612 - approximateWidth) / 2, y, value, size, weight, color);
}

function hashString(value) {
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function nextSeed(seed) {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

function createPdfCanvas() {
  const pages = [[]];
  let current = pages[0];
  const doc = {
    y: 724,
    add(command) {
      current.push(command);
    },
    addPage() {
      current = [];
      pages.push(current);
      this.y = 724;
    },
    fillRect(x, y, width, height, color) {
      this.add(`q ${rgb(color)} rg ${x} ${y} ${width} ${height} re f Q`);
    },
    strokeRect(x, y, width, height, color) {
      this.add(`q ${rgb(color)} RG 1 w ${x} ${y} ${width} ${height} re S Q`);
    },
    text(x, y, value, size = 10, weight = "regular", color = [0.07, 0.13, 0.11]) {
      const font = weight === "bold" ? "F2" : "F1";
      this.add(`BT /${font} ${size} Tf ${rgb(color)} rg ${x} ${y} Td (${escapePdfText(value)}) Tj ET`);
    },
    statusText(x, y, value, type) {
      const color = type === "ok" ? [0.26, 0.44, 0.06] : [0.78, 0.29, 0.09];
      this.text(x, y, value, 10, "bold", color);
    },
    card(x, y, width, height, label, value, status, type) {
      const color = type === "ok" ? [0.9, 0.97, 0.88] : [1, 0.94, 0.87];
      const accent = type === "ok" ? [0.36, 0.68, 0.15] : [0.82, 0.41, 0.16];
      this.fillRect(x, y - height, width, height, color);
      this.strokeRect(x, y - height, width, height, [0.82, 0.89, 0.86]);
      this.fillRect(x, y - height, 8, height, accent);
      this.text(x + 22, y - 24, label, 10, "bold", [0.38, 0.44, 0.41]);
      this.text(x + 22, y - 48, value, 20, "bold", [0.07, 0.13, 0.11]);
      this.text(x + 128, y - 48, status, 9, "bold", accent);
    },
    toBlob() {
      return buildPdfFromPages(pages);
    }
  };
  return doc;
}

function buildPdfFromPages(pageStreams) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"
  ];
  const kids = [];

  pageStreams.forEach((commands) => {
    const stream = commands.join("\n");
    const pageId = objects.length + 1;
    const contentId = objects.length + 2;
    kids.push(`${pageId} 0 R`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });

  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}

function rgb(color) {
  return color.map((value) => Number(value).toFixed(3)).join(" ");
}

function escapePdfText(value) {
  return String(value).replace(/[^\x20-\x7E]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function formatDateTime(value) {
  return new Date(value).toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatRelative(value) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) {
    return `${seconds}s ago`;
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  return `${Math.round(minutes / 60)}h ago`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeSupabaseUrl(value) {
  return String(value)
    .trim()
    .replace(/\/rest\/v1\/?$/i, "")
    .replace(/\/+$/, "");
}

function isValidSupabaseProjectUrl(value) {
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(value);
}
