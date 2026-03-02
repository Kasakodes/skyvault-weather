
/* =============================================
   SkyVault – script.js (Live Weather via OpenWeatherMap)
   ============================================= */

const API_KEY = '6d038943cf94c1ebe7bf1cf8ca42f88a';
const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const AQI_URL  = 'https://api.openweathermap.org/data/2.5/air_pollution';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const INDIAN_CITIES = ['Delhi', 'Mumbai', 'Bangalore', 'Kolkata', 'Chennai'];

/* ---------- State ---------- */
let currentUnit = 'C';
let currentData = null;

/* ---------- Temperature Helpers ---------- */
function toF(c) { return Math.round(c * 9 / 5 + 32); }
function dispTempVal(c) { return currentUnit === 'C' ? Math.round(c) : toF(c); }

/* ---------- Unit Toggle ---------- */
function setUnit(u) {
  currentUnit = u;
  document.querySelectorAll('.unit-btn').forEach(btn =>
    btn.classList.toggle('active', btn.textContent.includes(u))
  );
  if (currentData) renderMain(currentData);
}

/* ---------- OWM Icon → Emoji ---------- */
function getWeatherEmoji(iconCode) {
  const map = {
    '01d': '☀️',  '01n': '🌙',
    '02d': '⛅',  '02n': '⛅',
    '03d': '☁️',  '03n': '☁️',
    '04d': '☁️',  '04n': '☁️',
    '09d': '🌧️', '09n': '🌧️',
    '10d': '🌦️', '10n': '🌧️',
    '11d': '⛈️', '11n': '⛈️',
    '13d': '❄️',  '13n': '❄️',
    '50d': '🌫️', '50n': '🌫️',
  };
  return map[iconCode] || '🌡️';
}

/* ---------- AQI Helper ---------- */
function getAQIInfo(aqi) {
  const levels = [
    { max: 1, label: 'Good',      color: '#4caf50' },
    { max: 2, label: 'Fair',      color: '#8bc34a' },
    { max: 3, label: 'Moderate',  color: '#ffeb3b' },
    { max: 4, label: 'Poor',      color: '#ff9800' },
    { max: 5, label: 'Very Poor', color: '#f44336' },
  ];
  const found = levels.find(l => aqi <= l.max) || levels[levels.length - 1];
  return { ...found, pct: (aqi / 5) * 100 };
}

/* ---------- API Fetch Helpers ---------- */
async function fetchWeather(city) {
  const res = await fetch(`${BASE_URL}/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`);
  if (!res.ok) throw new Error(`City "${city}" not found.`);
  return res.json();
}

async function fetchWeatherByCoords(lat, lon) {
  const res = await fetch(`${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
  if (!res.ok) throw new Error('Could not fetch weather for your location.');
  return res.json();
}

async function fetchForecast(lat, lon) {
  const res = await fetch(`${BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
  if (!res.ok) throw new Error('Forecast fetch failed.');
  return res.json();
}

async function fetchAQI(lat, lon) {
  const res = await fetch(`${AQI_URL}?lat=${lat}&lon=${lon}&appid=${API_KEY}`);
  if (!res.ok) return null;
  const data = await res.json();
  return data.list?.[0]?.main?.aqi ?? null;
}

/* ---------- Build Data Object from OWM Response ---------- */
function buildDataObj(weather, forecast, aqiVal) {
  return {
    cityName:    weather.name,
    country:     weather.sys.country,
    lat:         weather.coord.lat,
    lon:         weather.coord.lon,
    temp:        weather.main.temp,
    feels:       weather.main.feels_like,
    hum:         weather.main.humidity,
    wind:        Math.round(weather.wind.speed * 3.6), // m/s → km/h
    pres:        weather.main.pressure,
    vis:         Math.round((weather.visibility || 10000) / 1000),
    high:        weather.main.temp_max,
    low:         weather.main.temp_min,
    condition:   weather.weather[0].main,
    desc:        weather.weather[0].description,
    icon:        weather.weather[0].icon,
    aqi:         aqiVal ?? 1,
    forecastRaw: forecast.list,
    tz:          weather.timezone,
  };
}

/* ---------- Load City by Name ---------- */
async function loadCity(cityName) {
  showLoading();
  try {
    const weather = await fetchWeather(cityName);
    const { lat, lon } = weather.coord;
    const [forecast, aqiVal] = await Promise.all([fetchForecast(lat, lon), fetchAQI(lat, lon)]);
    const d = buildDataObj(weather, forecast, aqiVal);
    currentData = d;
    renderMain(d);
    renderForecast(d);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`✅ Live weather loaded for ${d.cityName}`);
  } catch (err) {
    hideLoading();
    showToast(`❌ ${err.message}`);
  }
}

/* ---------- Load City by Coordinates (Geolocation) ---------- */
async function loadCityByCoords(lat, lon) {
  showLoading();
  try {
    const weather = await fetchWeatherByCoords(lat, lon);
    const [forecast, aqiVal] = await Promise.all([
      fetchForecast(weather.coord.lat, weather.coord.lon),
      fetchAQI(weather.coord.lat, weather.coord.lon),
    ]);
    const d = { ...buildDataObj(weather, forecast, aqiVal), cityName: weather.name + ' (Your Location)' };
    currentData = d;
    renderMain(d);
    renderForecast(d);
    showToast(`📍 Live weather for ${weather.name}`);
  } catch (err) {
    hideLoading();
    showToast(`❌ ${err.message}`);
  }
}

/* ---------- Show / Hide Loading ---------- */
function showLoading() {
  document.getElementById('mainWeather').innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      <div class="loading-text">Fetching live weather…</div>
    </div>`;
  document.getElementById('forecastSection').innerHTML = '';
}
function hideLoading() {
  document.getElementById('mainWeather').innerHTML = '';
}

/* ---------- Render Main Weather Card ---------- */
function renderMain(d) {
  const emoji   = getWeatherEmoji(d.icon);
  const aqiInfo = getAQIInfo(d.aqi);

  // Compute local time from UTC offset
  const utcMs     = Date.now() + new Date().getTimezoneOffset() * 60000;
  const localDate = new Date(utcMs + d.tz * 1000);
  const timeStr   = localDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  document.getElementById('mainWeather').innerHTML = `
    <div class="main-card">
      <div class="main-top">
        <div class="city-info">
          <div class="city-name">${d.cityName}</div>
          <div class="city-country">${d.country} &nbsp;·&nbsp; Local ${timeStr}</div>
          <div class="local-time">🟢 Live data · OpenWeatherMap</div>
        </div>
        <div class="temp-display">
          <div class="temp-main">${dispTempVal(d.temp)}°</div>
          <div class="temp-feels">Feels like ${dispTempVal(d.feels)}°</div>
        </div>
      </div>

      <div class="weather-desc">
        <div class="weather-icon-big">${emoji}</div>
        <div>
          <div class="weather-condition">${d.condition}</div>
          <div class="weather-sub">${capitalise(d.desc)}</div>
        </div>
      </div>

      <div class="metrics">
        <div class="metric">
          <div class="metric-label">💧 Humidity</div>
          <div class="metric-value">${d.hum}%</div>
          <div class="metric-unit">Relative</div>
        </div>
        <div class="metric">
          <div class="metric-label">💨 Wind</div>
          <div class="metric-value">${d.wind}</div>
          <div class="metric-unit">km/h</div>
        </div>
        <div class="metric">
          <div class="metric-label">🔵 Pressure</div>
          <div class="metric-value">${d.pres}</div>
          <div class="metric-unit">hPa</div>
        </div>
        <div class="metric">
          <div class="metric-label">👁️ Visibility</div>
          <div class="metric-value">${d.vis}</div>
          <div class="metric-unit">km</div>
        </div>
        <div class="metric">
          <div class="metric-label">🌡️ High / Low</div>
          <div class="metric-value">${dispTempVal(d.high)}° / ${dispTempVal(d.low)}°</div>
          <div class="metric-unit">Today</div>
        </div>
        <div class="metric">
          <div class="metric-label">🌿 AQI</div>
          <div class="metric-value">${d.aqi}</div>
          <div style="margin-top:8px;">
            <div class="aqi-bar">
              <div class="aqi-needle" style="left:${aqiInfo.pct}%"></div>
            </div>
          </div>
          <span class="aqi-badge" style="
            background:${aqiInfo.color}20;
            color:${aqiInfo.color};
            border:1px solid ${aqiInfo.color}40;
          ">${aqiInfo.label}</span>
        </div>
      </div>
    </div>
  `;
}

/* ---------- Render 5-Day Forecast ---------- */
function renderForecast(d) {
  // Group by date, pick reading closest to noon each day
  const byDay = {};
  d.forecastRaw.forEach(item => {
    const date = item.dt_txt.split(' ')[0];
    const hour = parseInt(item.dt_txt.split(' ')[1].split(':')[0]);
    if (!byDay[date] || Math.abs(hour - 12) < Math.abs(parseInt(byDay[date].dt_txt.split(' ')[1]) - 12)) {
      byDay[date] = item;
    }
  });

  const days = Object.values(byDay).slice(0, 7);
  let forecastHTML = '';

  days.forEach((item, i) => {
    const date    = new Date(item.dt * 1000);
    const dayName = i === 0 ? 'TODAY' : DAYS[date.getDay()];
    const emoji   = getWeatherEmoji(item.weather[0].icon);

    forecastHTML += `
      <div class="forecast-day ${i === 0 ? 'today' : ''}">
        <div class="day-name">${dayName}</div>
        <div class="day-icon">${emoji}</div>
        <div class="day-high">${dispTempVal(item.main.temp_max)}°</div>
        <div class="day-low">${dispTempVal(item.main.temp_min)}°</div>
        <div class="day-cond">${item.weather[0].main}</div>
      </div>`;
  });

  document.getElementById('forecastSection').innerHTML = `
    <div class="section-title">📅 5-Day Forecast</div>
    <div class="forecast-row">${forecastHTML}</div>
  `;
}

/* ---------- Render Indian Cities (Live) ---------- */
async function renderIndianCities() {
  const container = document.getElementById('indianCities');

  // Show skeleton placeholders
  container.innerHTML = INDIAN_CITIES.map(c => `
    <div class="city-card" id="card-${c}" style="cursor:default;">
      <div class="city-card-name">${c}</div>
      <div class="loading-text" style="font-size:11px;margin-top:12px;">Loading…</div>
    </div>`
  ).join('');

  // Fetch all in parallel
  await Promise.all(INDIAN_CITIES.map(async (city) => {
    try {
      const w     = await fetchWeather(city);
      const emoji = getWeatherEmoji(w.weather[0].icon);
      const card  = document.getElementById(`card-${city}`);
      if (!card) return;
      card.onclick = () => loadCity(city);
      card.style.cursor = 'pointer';
      card.innerHTML = `
        <div class="city-card-top">
          <div class="city-card-name">${w.name}</div>
          <div class="city-card-icon">${emoji}</div>
        </div>
        <div class="city-card-temp">${dispTempVal(w.main.temp)}°</div>
        <div class="city-card-cond">${w.weather[0].main}</div>
        <div class="city-card-hum">💧 ${w.main.humidity}% &nbsp; 💨 ${Math.round(w.wind.speed * 3.6)} km/h</div>
      `;
    } catch {
      const card = document.getElementById(`card-${city}`);
      if (card) card.innerHTML = `
        <div class="city-card-name">${city}</div>
        <div style="color:var(--text-dim);font-size:11px;margin-top:8px;">Unavailable</div>`;
    }
  }));
}

/* ---------- Search ---------- */
function searchCity() {
  const val = document.getElementById('searchInput').value.trim();
  if (!val) return;
  loadCity(val);
  document.getElementById('searchInput').value = '';
}

/* ---------- Geolocation ---------- */
function getLocation() {
  if (!navigator.geolocation) {
    showToast('Geolocation is not supported by your browser.');
    return;
  }
  showToast('📍 Detecting your location…');
  navigator.geolocation.getCurrentPosition(
    pos => loadCityByCoords(pos.coords.latitude, pos.coords.longitude),
    ()  => showToast('❌ Location access denied. Please allow location access.')
  );
}

/* ---------- Utility ---------- */
function capitalise(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3500);
}

/* ---------- Starfield ---------- */
(function generateStars() {
  const container = document.getElementById('stars');
  for (let i = 0; i < 120; i++) {
    const star = document.createElement('div');
    star.className = 'star';
    const size = Math.random() < 0.2 ? 3 : 2;
    star.style.cssText = `
      left:    ${Math.random() * 100}%;
      top:     ${Math.random() * 60}%;
      --d:     ${2 + Math.random() * 4}s;
      --delay: ${Math.random() * 4}s;
      --op:    ${0.2 + Math.random() * 0.7};
      width:   ${size}px;
      height:  ${size}px;
    `;
    container.appendChild(star);
  }
})();

/* ---------- Init ---------- */
loadCity('Delhi');
renderIndianCities();
