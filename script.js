const API_KEY = '6d038943cf94c1ebe7bf1cf8ca42f88a';

// OpenWeatherMap base endpoints
const BASE_URL     = 'https://api.openweathermap.org/data/2.5';
const ICON_URL     = 'https://openweathermap.org/img/wn';

// ── DOM References ──────────────────────────────────────────
const searchForm    = document.getElementById('searchForm');
const cityInput     = document.getElementById('cityInput');
const errorMsg      = document.getElementById('errorMsg');
const spinner       = document.getElementById('spinner');
const weatherMain   = document.getElementById('weatherMain');
const welcomeState  = document.getElementById('welcomeState');
const themeToggle   = document.getElementById('themeToggle');
const toggleIcon    = themeToggle.querySelector('.toggle-icon');

// Current weather elements
const cityNameEl    = document.getElementById('cityName');
const currentDateEl = document.getElementById('currentDate');
const currentTimeEl = document.getElementById('currentTime');
const weatherIconEl = document.getElementById('weatherIcon');
const tempMainEl    = document.getElementById('tempMain');
const conditionEl   = document.getElementById('conditionText');
const feelsLikeEl   = document.getElementById('feelsLike');
const humidityEl    = document.getElementById('humidity');
const windSpeedEl   = document.getElementById('windSpeed');
const pressureEl    = document.getElementById('pressure');
const visibilityEl  = document.getElementById('visibility');
const forecastGrid  = document.getElementById('forecastGrid');

// ── State ───────────────────────────────────────────────────
let clockInterval = null; // Live clock interval reference
let currentTimezone = 0;  // Timezone offset from API (seconds)

// ── Dark / Light Mode Toggle ────────────────────────────────
function initTheme() {
  // Default dark; check localStorage for saved preference
  const saved = localStorage.getItem('skyvault-theme') || 'dark';
  applyTheme(saved);
}

function applyTheme(theme) {
  document.body.dataset.theme = theme;
  toggleIcon.textContent = theme === 'dark' ? '☀' : '☾';
  localStorage.setItem('skyvault-theme', theme);
}

themeToggle.addEventListener('click', () => {
  const next = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
});

// ── Search Form Submit ──────────────────────────────────────
searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const city = cityInput.value.trim();
  if (!city) return;
  fetchWeather(city);
});

// Also search on Enter key in input
cityInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const city = cityInput.value.trim();
    if (city) fetchWeather(city);
  }
});

// ── Main Fetch Function ─────────────────────────────────────
async function fetchWeather(city) {
  // Check if a real API key has been set
  if (API_KEY === 'YOUR_API_KEY_HERE') {
    showError('⚙ Please add your OpenWeatherMap API key in script.js (line 19).');
    return;
  }

  showLoading(true);
  hideError();

  try {
    // ── 1. Fetch current weather ──────────────────────────
    const currentRes = await fetch(
      `${BASE_URL}/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`
    );

    if (!currentRes.ok) {
      // 404 = city not found; other codes = server issues
      if (currentRes.status === 404) {
        throw new Error('City not found');
      } else {
        throw new Error(`API error: ${currentRes.status}`);
      }
    }

    const currentData = await currentRes.json();

    // ── 2. Fetch 5-day forecast ───────────────────────────
    const forecastRes = await fetch(
      `${BASE_URL}/forecast?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`
    );

    const forecastData = forecastRes.ok ? await forecastRes.json() : null;

    // ── 3. Render data ────────────────────────────────────
    renderCurrentWeather(currentData);
    if (forecastData) renderForecast(forecastData);

    showWeather(true);
  } catch (err) {
    console.error('[Skyvault] Fetch error:', err);
    if (err.message === 'City not found') {
      showError('⚠ City not found. Check the spelling and try again.');
    } else {
      showError('⚠ Something went wrong. Please try again shortly.');
    }
    showWeather(false);
  } finally {
    showLoading(false);
  }
}

// ── Render Current Weather ──────────────────────────────────
function renderCurrentWeather(data) {
  // City + country
  cityNameEl.textContent = `${data.name}, ${data.sys.country}`;

  // Timezone offset from UTC (API gives seconds)
  currentTimezone = data.timezone;

  // Date & live clock
  updateDateTime();
  if (clockInterval) clearInterval(clockInterval);
  clockInterval = setInterval(updateDateTime, 1000);

  // Weather icon (2x size from OpenWeatherMap)
  const iconCode = data.weather[0].icon;
  weatherIconEl.src = `${ICON_URL}/${iconCode}@2x.png`;
  weatherIconEl.alt = data.weather[0].description;

  // Temperature
  tempMainEl.textContent = Math.round(data.main.temp);

  // Condition
  conditionEl.textContent = data.weather[0].description;

  // Feels like
  feelsLikeEl.textContent = `Feels like ${Math.round(data.main.feels_like)}°C`;

  // Stats
  humidityEl.textContent  = `${data.main.humidity}%`;
  windSpeedEl.textContent = `${(data.wind.speed * 3.6).toFixed(1)} km/h`; // m/s → km/h
  pressureEl.textContent  = `${data.main.pressure} hPa`;
  visibilityEl.textContent = data.visibility
    ? `${(data.visibility / 1000).toFixed(1)} km`
    : 'N/A';

  // Change background based on weather condition
  applyWeatherBackground(data.weather[0].main);
}

// ── Update Date & Time (live, city-local time) ──────────────
function updateDateTime() {
  // Use the city's UTC offset to display local time
  const nowUTC   = new Date();
  const localMs  = nowUTC.getTime() + nowUTC.getTimezoneOffset() * 60000 + currentTimezone * 1000;
  const localDate = new Date(localMs);

  // Date string: "Sunday, 22 Feb 2026"
  const dateStr = localDate.toLocaleDateString('en-US', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // Time string: "14:35:08"
  const timeStr = localDate.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  currentDateEl.textContent = dateStr;
  currentTimeEl.textContent = timeStr;
}

// ── Render 5-Day Forecast ───────────────────────────────────
function renderForecast(data) {
  // OpenWeatherMap /forecast returns 3-hour slots for 5 days.
  // We pick one entry per calendar day (noon-ish, or first available).
  const dailyMap = {};

  data.list.forEach((item) => {
    const date = item.dt_txt.split(' ')[0]; // "2026-02-22"
    if (!dailyMap[date]) {
      dailyMap[date] = item; // Take the first entry for that day
    } else if (item.dt_txt.includes('12:00:00')) {
      dailyMap[date] = item; // Prefer noon slot
    }
  });

  // Get array of dates, skip today (index 0) to show coming 5 days
  const days = Object.keys(dailyMap).slice(0, 6); // Up to 6 keys
  // If first entry is today, slice from 1; otherwise from 0
  const todayStr = new Date().toISOString().split('T')[0];
  const startIdx = days[0] === todayStr ? 1 : 0;
  const forecastDays = days.slice(startIdx, startIdx + 5);

  forecastGrid.innerHTML = ''; // Clear old cards

  forecastDays.forEach((dateStr) => {
    const item    = dailyMap[dateStr];
    const date    = new Date(dateStr + 'T12:00:00');
    const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
    const iconCode = item.weather[0].icon;
    const high   = Math.round(item.main.temp_max);
    const low    = Math.round(item.main.temp_min);
    const desc   = item.weather[0].description;

    const card = document.createElement('div');
    card.className = 'forecast-card';
    card.innerHTML = `
      <span class="forecast-day">${dayName}</span>
      <img src="${ICON_URL}/${iconCode}@2x.png" alt="${desc}" class="forecast-icon" />
      <span class="forecast-high">${high}°</span>
      <span class="forecast-low">${low}°</span>
      <span class="forecast-desc">${desc}</span>
    `;
    forecastGrid.appendChild(card);
  });
}

// ── Weather-Themed Background ───────────────────────────────
// Maps OpenWeatherMap main condition to a CSS class on <body>
const weatherBgMap = {
  Clear:        'weather-clear',
  Clouds:       'weather-clouds',
  Rain:         'weather-rain',
  Drizzle:      'weather-rain',
  Thunderstorm: 'weather-thunderstorm',
  Snow:         'weather-snow',
  Mist:         'weather-mist',
  Smoke:        'weather-mist',
  Haze:         'weather-mist',
  Dust:         'weather-mist',
  Fog:          'weather-mist',
  Sand:         'weather-mist',
  Ash:          'weather-mist',
  Squall:       'weather-rain',
  Tornado:      'weather-thunderstorm',
};

function applyWeatherBackground(mainCondition) {
  // Remove all existing weather-* classes from body
  document.body.classList.forEach((cls) => {
    if (cls.startsWith('weather-')) document.body.classList.remove(cls);
  });

  const bgClass = weatherBgMap[mainCondition] || 'weather-clear';
  document.body.classList.add(bgClass);
}

// ── UI State Helpers ────────────────────────────────────────
function showLoading(show) {
  spinner.classList.toggle('hidden', !show);
  if (show) {
    weatherMain.classList.add('hidden');
    welcomeState.classList.add('hidden');
  }
}

function showWeather(show) {
  weatherMain.classList.toggle('hidden', !show);
  welcomeState.classList.toggle('hidden', show);
}

function showError(msg) {
  errorMsg.textContent = msg;
  errorMsg.classList.remove('hidden');
}

function hideError() {
  errorMsg.classList.add('hidden');
}

// ── Init ────────────────────────────────────────────────────
initTheme();
