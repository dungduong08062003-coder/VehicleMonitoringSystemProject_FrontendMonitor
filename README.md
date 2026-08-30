# APVTS — Advanced Vehicle Tracking System

A 3-page frontend SPA (Single Page Application) built with plain HTML, CSS, and JavaScript.  
No frameworks. No build step. Just open in a browser with a local server.

---

## File Structure

```
APVTS_Project/
├── index.html      # App shell — sidebar nav + 3 page sections
├── style.css       # Dark theme, sidebar, dashboard, alerts, device detail
├── script.js       # All app logic: routing, data fetching, maps, rendering
├── mockData.json   # Mock API — mirrors the real DB schema (see below)
└── README.md       # This file
```

---

## Pages

### 1. Dashboard (`#page-dashboard`)
- **Device List** — renders each row from `devices` joined with latest `device_data`
  - Shows: `name`, `device_id`, `status` (on/off)
  - Colored indicator dot from `device_data.status_device`
- **Google Map** — places one marker per device using `device_data.gps_lat / gps_lon`
- Clicking a device row **or** map marker → navigates to Device Data page

### 2. Alerts (`#page-alerts`)
- Renders all rows from `alerts` table, sorted unread-first
- Each card shows: `alert_type` badge, `message`, linked device name, `timestamp`
- Unread alerts highlighted with a blue left border and dot
- Clicking an alert card → marks it read + opens that device's detail page
- "Mark all read" button clears all unread state

### 3. Device Data (`#page-device`)
- Populated on demand when a device is selected
- **Image card** — `device_data.image_url`, `devices.name`, `device_data.status_device`
- **Status log** — `device_data.status_device`, `timestamp`, `gps_lat`, `gps_lon`
- **Google Map** — single marker at that device's current GPS position
- Back button returns to Dashboard

---

## Data Structure (`mockData.json`)

The JSON mirrors the Supabase database schema with 5 top-level keys:

### `devices`
```json
{ "device_id": 1, "name": "Truck Alpha", "status": "on", "last_seen": "2025-05-07T08:14:00Z" }
```
| Field       | Type      | Description                        |
|-------------|-----------|------------------------------------|
| `device_id` | int       | Primary key                        |
| `name`      | string    | Human-readable device name         |
| `status`    | string    | `"on"` or `"off"`                  |
| `last_seen` | timestamp | Last communication timestamp       |

### `device_data`
```json
{ "device_data_id": 101, "device_id": 1, "timestamp": "...", "gps_lat": 10.77, "gps_lon": 106.70, "status_device": "normal", "image_url": "https://..." }
```
| Field           | Type      | Description                                                      |
|-----------------|-----------|------------------------------------------------------------------|
| `device_data_id`| int       | Primary key                                                      |
| `device_id`     | int       | Foreign key → `devices`                                         |
| `timestamp`     | timestamp | When this reading was recorded                                   |
| `gps_lat`       | float     | GPS latitude                                                     |
| `gps_lon`       | float     | GPS longitude                                                    |
| `status_device` | string    | `normal` / `bad_road` / `sudden_braking` / `accident`           |
| `image_url`     | string    | Driver/device image URL                                          |

### `alerts`
```json
{ "alert_id": 1, "device_id": 4, "timestamp": "...", "alert_type": "accident", "message": "...", "user_id": 1, "status": "unread" }
```
| Field        | Type      | Description                                                 |
|--------------|-----------|-------------------------------------------------------------|
| `alert_id`   | int       | Primary key                                                 |
| `device_id`  | int       | Foreign key → `devices`                                    |
| `timestamp`  | timestamp | When the alert was generated                                |
| `alert_type` | string    | `normal` / `bad_road` / `sudden_braking` / `accident`      |
| `message`    | string    | Human-readable alert description                            |
| `user_id`    | int       | Foreign key → `users` (who receives the alert)             |
| `status`     | string    | `"unread"` or `"read"`                                      |

### `users`
```json
{ "user_id": 1, "name": "Admin User", "email": "admin@apvts.io", "role": "admin", "created_at": "..." }
```

### `numberphone`
```json
{ "phone_id": 1, "user_id": 1, "phone_number": "+84 901 234 567", "relation": "owner", "created_at": "..." }
```

---

## How to Run

**You must use a local server** — `fetch('mockData.json')` is blocked by browsers over `file://`.

```bash
# Python 3
python -m http.server 8080

# Node.js
npx serve .

# VS Code: Right-click index.html → "Open with Live Server"
```

Then open: **http://localhost:8080**

---

## Google Maps API Key

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Enable **Maps JavaScript API**
3. Create an API key under Credentials
4. In `index.html`, replace `YOUR_API_KEY`:
   ```html
   <script src="https://maps.googleapis.com/maps/api/js?key=YOUR_API_KEY&callback=initMaps&...">
   ```

---

## How the Frontend Communicates with the Mock API

```
Browser loads index.html
  └── script.js runs → window.initMaps() called by Google Maps

initMaps()
  ├── fetchAll()  →  GET mockData.json  (simulates GET /api/data)
  │     returns: { devices, device_data, alerts, users, numberphone }
  │
  ├── buildDashboard()
  │     JOIN: devices + device_data (by device_id)
  │     → renders device list rows
  │     → places map markers using gps_lat / gps_lon
  │
  ├── buildAlerts()
  │     JOIN: alerts + devices (by device_id)
  │     → renders alert cards sorted by status/timestamp
  │
  └── updateSidebarBadge()
        COUNT: alerts WHERE status = 'unread'

User clicks device / marker
  └── openDevicePage(device_id)
        JOIN: devices + device_data (by device_id)
        → populates Device Data page
        → recentres device map, places single marker
```

In production, replace `fetchAll()` with real API calls:
```js
const devices    = await fetch('/api/devices').then(r => r.json());
const deviceData = await fetch('/api/device_data').then(r => r.json());
const alerts     = await fetch('/api/alerts').then(r => r.json());
```
