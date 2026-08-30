/* ============================================================
   script.js — APVTS 3-Page SPA
   Pages: Dashboard | Alerts | Device Data
   Data: mockData.json (mirrors DB schema)
   ============================================================ */

// ── Mock API ──────────────────────────────────────────────────
// Simulates: GET /api/devices, GET /api/device_data, GET /api/alerts
async function fetchAll() {
  const res = await fetch('mockData.json');
  if (!res.ok) throw new Error('Failed to load mock data');
  return res.json();
}

// ── Status Config ─────────────────────────────────────────────
const STATUS_CONFIG = {
  normal:          { color: '#22c55e', label: 'Normal',         alertIcon: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z' },
  bad_road:        { color: '#f59e0b', label: 'Bad Road',       alertIcon: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z' },
  sudden_braking:  { color: '#f97316', label: 'Sudden Braking', alertIcon: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z' },
  accident:        { color: '#ef4444', label: 'Accident',       alertIcon: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z' },
};

// ── App State ─────────────────────────────────────────────────
let db          = {};          // full mockData
let mapDashboard = null;
let mapDevice    = null;
let dashMarkers  = {};         // device_id → AdvancedMarkerElement (dashboard map)
let deviceMarker = null;       // single marker on device detail map
let currentPage  = 'dashboard';

// ── Boot ──────────────────────────────────────────────────────
window.initMaps = async function () {
  const { Map } = await google.maps.importLibrary('maps');
  await google.maps.importLibrary('marker');

  // Dashboard map
  mapDashboard = new Map(document.getElementById('map-dashboard'), {
    center: { lat: 10.7769, lng: 106.7009 },
    zoom: 13,
    mapId: 'APVTS_DASH',
    disableDefaultUI: true,
    zoomControl: true,
    zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_CENTER },
    styles: darkStyles(),
  });

  // Device detail map (initialised hidden — will be re-centred on open)
  mapDevice = new Map(document.getElementById('map-device'), {
    center: { lat: 10.7769, lng: 106.7009 },
    zoom: 15,
    mapId: 'APVTS_DEV',
    disableDefaultUI: true,
    zoomControl: true,
    zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_CENTER },
    styles: darkStyles(),
  });

  db = await fetchAll();
  buildDashboard();
  buildAlerts();
  updateSidebarBadge();
};

// ═══════════════════════════════════════════════════════════
// DASHBOARD
// ═══════════════════════════════════════════════════════════
function buildDashboard() {
  const devices    = db.devices;
  const deviceData = db.device_data;

  // Update sidebar footer count
  document.getElementById('device-count-nav').textContent = `${devices.length} devices`;

  const listEl = document.getElementById('device-list');
  listEl.innerHTML = '';

  devices.forEach(device => {
    // Join latest device_data for this device
    const data = deviceData.find(d => d.device_id === device.device_id);
    const cfg  = data ? (STATUS_CONFIG[data.status_device] || STATUS_CONFIG.normal) : STATUS_CONFIG.normal;

    // List row
    const row = document.createElement('div');
    row.className = 'device-row';
    row.dataset.id = device.device_id;
    row.innerHTML = `
      <span class="device-row-indicator" style="background:${cfg.color}"></span>
      <div class="device-row-info">
        <div class="device-row-name">${device.name}</div>
        <div class="device-row-meta">
          <span class="device-row-id">ID-${device.device_id}</span>
          <span class="device-on-off ${device.status}">${device.status.toUpperCase()}</span>
        </div>
      </div>
    `;
    row.addEventListener('click', () => openDevicePage(device.device_id));
    listEl.appendChild(row);

    // Map marker (only if we have GPS data)
    if (data) {
      placeDashMarker(device, data, cfg);
    }
  });
}

function placeDashMarker(device, data, cfg) {
  const pin = document.createElement('div');
  pin.className = 'custom-marker';
  pin.innerHTML = `
    <div class="marker-pin" style="background:${cfg.color}">
      <svg viewBox="0 0 24 24"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13 8 13.67 8 14.5 7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg>
    </div>
    <span class="marker-label">ID-${device.device_id}</span>
  `;

  const marker = new google.maps.marker.AdvancedMarkerElement({
    map: mapDashboard,
    position: { lat: data.gps_lat, lng: data.gps_lon },
    content: pin,
    title: device.name,
  });

  marker.addListener('click', () => openDevicePage(device.device_id));
  dashMarkers[device.device_id] = marker;
}

// ═══════════════════════════════════════════════════════════
// ALERTS PAGE
// ═══════════════════════════════════════════════════════════
function buildAlerts() {
  const alerts  = db.alerts;
  const devices = db.devices;
  const listEl  = document.getElementById('alerts-list');
  listEl.innerHTML = '';

  // Sort: unread first, then by timestamp desc
  const sorted = [...alerts].sort((a, b) => {
    if (a.status === 'unread' && b.status !== 'unread') return -1;
    if (b.status === 'unread' && a.status !== 'unread') return  1;
    return new Date(b.timestamp) - new Date(a.timestamp);
  });

  sorted.forEach(alert => {
    const device = devices.find(d => d.device_id === alert.device_id);
    const cfg    = STATUS_CONFIG[alert.alert_type] || STATUS_CONFIG.normal;

    const card = document.createElement('div');
    card.className = `alert-card ${alert.status}`;
    card.dataset.alertId = alert.alert_id;
    card.innerHTML = `
      <div class="alert-type-icon" style="background:${cfg.color}22; outline:1px solid ${cfg.color}44;">
        <svg viewBox="0 0 24 24" style="fill:${cfg.color}"><path d="${cfg.alertIcon}"/></svg>
      </div>
      <div class="alert-body">
        <div class="alert-top">
          <span class="alert-type-badge status-badge status-${alert.alert_type}">
            <span class="badge-dot"></span>${cfg.label}
          </span>
          ${alert.status === 'unread' ? '<span class="alert-unread-dot"></span>' : ''}
        </div>
        <div class="alert-message">${alert.message}</div>
        <div class="alert-meta">
          <span>Device: ${device ? device.name : 'ID-' + alert.device_id}</span>
          <span>${formatTime(alert.timestamp)}</span>
        </div>
      </div>
    `;

    // Click alert → go to that device's detail
    card.addEventListener('click', () => {
      markAlertRead(alert.alert_id, card);
      openDevicePage(alert.device_id);
    });

    listEl.appendChild(card);
  });
}

function markAlertRead(alertId, cardEl) {
  const alert = db.alerts.find(a => a.alert_id === alertId);
  if (alert && alert.status === 'unread') {
    alert.status = 'read';
    cardEl.classList.remove('unread');
    cardEl.querySelector('.alert-unread-dot')?.remove();
    updateSidebarBadge();
  }
}

document.getElementById('mark-all-read').addEventListener('click', () => {
  db.alerts.forEach(a => a.status = 'read');
  buildAlerts();
  updateSidebarBadge();
});

function updateSidebarBadge() {
  const unread = db.alerts.filter(a => a.status === 'unread').length;
  const badge  = document.getElementById('alert-badge');
  badge.textContent = unread;
  badge.classList.toggle('visible', unread > 0);
}

// ═══════════════════════════════════════════════════════════
// DEVICE DATA PAGE
// ═══════════════════════════════════════════════════════════
function openDevicePage(deviceId) {
  const device = db.devices.find(d => d.device_id === deviceId);
  const data   = db.device_data.find(d => d.device_id === deviceId);
  if (!device || !data) return;

  const cfg = STATUS_CONFIG[data.status_device] || STATUS_CONFIG.normal;

  // Image + name
  document.getElementById('detail-img').src           = data.image_url;
  document.getElementById('detail-img').alt           = device.name;
  document.getElementById('detail-device-name').textContent = device.name;
  document.getElementById('detail-device-id').textContent   = `ID-${device.device_id}`;

  // Status ring
  document.getElementById('detail-status-ring').style.borderColor = cfg.color;

  // Status badge
  const badge = document.getElementById('detail-status-badge');
  badge.className = `status-badge status-${data.status_device}`;
  badge.innerHTML = `<span class="badge-dot"></span>${cfg.label}`;

  // Meta
  document.getElementById('detail-time-status').textContent  = formatTime(device.last_seen);
  document.getElementById('detail-on-off').textContent       = device.status.toUpperCase();
  document.getElementById('detail-on-off').style.color       = device.status === 'on' ? 'var(--normal)' : 'var(--muted)';

  // device_data fields
  document.getElementById('detail-status-device').textContent = cfg.label;
  document.getElementById('detail-timestamp').textContent     = formatTime(data.timestamp);
  document.getElementById('detail-lat').textContent           = data.gps_lat.toFixed(6) + '°';
  document.getElementById('detail-lon').textContent           = data.gps_lon.toFixed(6) + '°';

  // Device map — recentre + place marker
  const pos = { lat: data.gps_lat, lng: data.gps_lon };
  mapDevice.setCenter(pos);
  mapDevice.setZoom(15);

  // Remove old marker
  if (deviceMarker) deviceMarker.map = null;

  const pin = document.createElement('div');
  pin.className = 'custom-marker';
  pin.innerHTML = `
    <div class="marker-pin" style="background:${cfg.color}">
      <svg viewBox="0 0 24 24"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13 8 13.67 8 14.5 7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg>
    </div>
    <span class="marker-label">${device.name}</span>
  `;

  deviceMarker = new google.maps.marker.AdvancedMarkerElement({
    map: mapDevice,
    position: pos,
    content: pin,
    title: device.name,
  });

  // Trigger Maps resize (needed when page was hidden)
  setTimeout(() => {
    google.maps.event.trigger(mapDevice, 'resize');
    mapDevice.setCenter(pos);
  }, 50);

  navigateTo('device');
}

// Back button
document.getElementById('btn-back').addEventListener('click', () => navigateTo('dashboard'));

// ═══════════════════════════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════════════════════════
function navigateTo(page) {
  currentPage = page;

  // Pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(`page-${page}`)?.classList.add('active');

  // Nav links (no nav link for 'device' page — keeps dashboard highlighted)
  document.querySelectorAll('.nav-link').forEach(l => {
    l.classList.toggle('active', l.dataset.page === page);
  });

  // Trigger dashboard map resize when returning to it
  if (page === 'dashboard') {
    setTimeout(() => google.maps.event.trigger(mapDashboard, 'resize'), 50);
  }
}

// Nav link clicks
document.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', e => {
    e.preventDefault();
    navigateTo(link.dataset.page);
  });
});

// ═══════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════
function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    + ' · ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ── Google Maps Dark Style ────────────────────────────────────
function darkStyles() {
  return [
    { elementType: 'geometry',               stylers: [{ color: '#0f1117' }] },
    { elementType: 'labels.text.fill',       stylers: [{ color: '#6b7280' }] },
    { elementType: 'labels.text.stroke',     stylers: [{ color: '#0a0c10' }] },
    { featureType: 'road',     elementType: 'geometry',       stylers: [{ color: '#1e2330' }] },
    { featureType: 'road',     elementType: 'geometry.stroke',stylers: [{ color: '#131720' }] },
    { featureType: 'road.highway', elementType: 'geometry',   stylers: [{ color: '#2a3045' }] },
    { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#4b5563' }] },
    { featureType: 'water',    elementType: 'geometry',       stylers: [{ color: '#07090f' }] },
    { featureType: 'water',    elementType: 'labels.text.fill', stylers: [{ color: '#374151' }] },
    { featureType: 'poi',      elementType: 'geometry',       stylers: [{ color: '#0d1018' }] },
    { featureType: 'poi.park', elementType: 'geometry',       stylers: [{ color: '#0d1a11' }] },
    { featureType: 'transit',  elementType: 'geometry',       stylers: [{ color: '#131820' }] },
    { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#1f2533' }] },
    { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#3b82f6' }] },
  ];
}
