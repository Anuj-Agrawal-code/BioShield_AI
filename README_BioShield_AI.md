# BioShield AI

**Predictive cold-chain monitoring for biologic medicine shipments in Eastern India.**

BioShield AI is a prototype that combines shipment and sensor-history monitoring with machine-learning temperature forecasts and a shipment-level excursion-risk score. It is designed around two medicine storage profiles:

- **Refrigerated:** 2°C to 8°C (target 5°C)
- **Frozen:** -20°C to -15°C (target -17.5°C)

The project includes a browser-based dashboard, a FastAPI backend, an SQLite database, synthetic shipment/sensor data for demonstrations, and a machine-learning model package.

> **Prototype notice:** BioShield AI is a research/demo prototype. Its training and demonstration data are synthetic, and its risk threshold is provisional. It has not been clinically validated or approved for decisions about medicine quality. Always follow the manufacturer's storage instructions and applicable pharmaceutical quality procedures.

## The problem

Temperature-sensitive biologic medicines can be damaged when their required storage range is not maintained during transport. A temperature excursion may not be noticed until a shipment is inspected, making continuous monitoring and earlier warning valuable.

BioShield AI explores how sensor readings and shipment context can be used to estimate near-term temperatures and identify shipments that may experience an excursion before arrival.

## What the current prototype does

| Component | Current behavior |
|---|---|
| Shipment monitoring | Lists shipments, their medicine type, route, current temperature and transit status |
| Sensor history | Displays recorded temperature, ambient temperature, humidity, cooling status, door status and excursion information |
| Temperature forecasting | Produces separate 20-, 30- and 60-minute temperature forecasts |
| Shipment-risk prediction | Returns a probability that a temperature excursion will occur later in the journey, before arrival |
| Alerts | Exposes saved alerts; a prediction can create an alert when its risk flag reaches the configured threshold |
| Medicine verification | Looks up a batch and returns the backend's verification result |
| Demo data | Seeds a local SQLite database with simulated shipments and sensor readings |
| Simulation tools | Optional extension routes support creating demo shipments and generating simulated readings/events |

The frontend also contains Command Center, Shipment Management, AI Intelligence, Temperature Monitoring, Odisha Route Tracking, Alerts & Notifications, Medicine Verification, Simulation Lab, Analytics & Reports, and Settings views. Some views depend on optional extension endpoints, as explained below.

## Machine-learning approach

The current model package contains **four fitted pipelines**:

1. **20-minute temperature forecaster — Random Forest regression**
2. **30-minute temperature forecaster — Random Forest regression**
3. **60-minute temperature forecaster — Random Forest regression**
4. **Shipment-risk classifier — Gradient Boosting classification**

### Temperature forecasting

The three Random Forest regressors estimate the shipment temperature at the corresponding future horizon. They use engineered sensor and shipment features, including medicine type and safe limits, current and historical temperatures, temperature trends, rolling statistics, ambient conditions, cooling/door state, insulation information, elapsed journey time and remaining planned time.

Each forecast is a **single predicted point** at its horizon. The dashboard does not claim to predict every intermediate minute.

### Shipment-risk classification

The Gradient Boosting classifier estimates the probability of a future excursion before arrival. Its features include current temperature, medicine limits and type, ambient temperature, humidity, cooling and door state, insulation coefficient, recent temperature slopes and rolling statistics, excursion history, degree-minutes and remaining planned journey time.

The classifier uses a provisional operating threshold of **0.70 (70%)**. The notebook evaluates candidate thresholds on validation data using maximum F1, with precision and recall as tie-breakers. The current 0.70 threshold is retained as provisional; it is not a clinically validated safety boundary.

### Training and evaluation

The model notebook builds synthetic shipment journeys and uses shipment-level train/validation/test splits so readings from the same shipment are not randomly scattered across those splits. Forecast regressors are evaluated with MAE, RMSE and R². The risk classifier is evaluated with accuracy, precision, recall, F1, ROC-AUC, PR-AUC and a confusion matrix.

Do not quote a model score unless you have rerun the notebook and verified the corresponding output for the exact model package being used.

## Demo data and limitations

The model-training notebook uses a reproducible synthetic simulator (random seed 42) with **500 generated shipments**, five-minute sensor intervals, journey durations up to 12 hours, ambient temperatures from 25°C to 45°C, and simulated cooling failures and door-opening events.

The backend also provides a demo seeding command:

```bash
python -m backend.seed_demo
```

This populates the local database with simulated shipments and readings for the dashboard. These are **not live shipments or real IoT measurements**.

Current prototype limitations:

- Real ESP32/DS18B20 sensor ingestion is not established by the current demo setup.
- Live GPS tracking and real road-route navigation are not established; route information may be simulated or unavailable when coordinates are missing.
- The demo data and model training data are synthetic, so performance on real transport conditions is not established.
- The 70% risk threshold is provisional and must not be interpreted as a validated clinical or regulatory threshold.
- Optional extension features (for example, alert acknowledgement, prediction history, shipment creation and simulation controls) require the extension routes to be available.
- A dashboard status of “Connected (core only)” means the core API is reachable; it does not mean optional extension routes are enabled.

## System architecture

```text
Synthetic demo data / available sensor readings
                    |
                    v
          FastAPI backend (core API)
                    |
                    v
              SQLite database
                    |
          +---------+----------+
          |                    |
          v                    v
   Sensor history        ML model package
                               |
                    +----------+-----------+
                    |                      |
                    v                      v
             Temperature forecasts   Shipment-risk score
              (20 / 30 / 60 min)      (Gradient Boosting)
                    |                      |
                    +----------+-----------+
                               |
                               v
                    Browser dashboard
```

## Technology stack

- **Frontend:** HTML, CSS and JavaScript (ES modules)
- **Backend:** Python, FastAPI and Uvicorn
- **Database:** SQLite
- **Machine learning:** pandas, NumPy, scikit-learn and joblib
- **Models:** Random Forest regression and Gradient Boosting classification
- **Charts:** Lightweight SVG chart utilities implemented in the frontend

The earlier project concept mentioned external weather services, messaging integrations and physical sensors. Treat those as future integration ideas unless they are separately configured and implemented in your checkout; they are not required for the core demo described here.

## Getting started

### Prerequisites

- Python 3
- A modern browser
- Visual Studio Code (recommended)
- The BioShield AI project files

### 1. Clone the repository

Replace the placeholder with your GitHub repository URL after creating it:

```bash
git clone https://github.com/<your-username>/<your-repository>.git
cd <your-repository>
```

### 2. Create and activate a virtual environment

**Windows PowerShell:**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install backend dependencies

If the repository contains a `requirements.txt` file:

```bash
pip install -r requirements.txt
```

If it does not, install the dependencies required by the backend and model package. At minimum, the documented model notebook uses:

```bash
pip install fastapi uvicorn pandas numpy scikit-learn joblib
```

Install any additional packages imported by your backend files if required.

### 4. Seed the demo database

From the project root:

```bash
python -m backend.seed_demo
```

Run this when you need to create or reset the local demo dataset. Check the seeder's behavior before rerunning it if you want to preserve existing local data.

### 5. Start the backend

From the project root:

```bash
uvicorn backend.app_v2:app --reload
```

The API should be available at:

```text
http://127.0.0.1:8000
```

FastAPI's interactive API documentation is available at:

```text
http://127.0.0.1:8000/docs
```

### 6. Start the frontend

Open the frontend folder in VS Code and use the **Live Server** extension to serve `index.html`.

The frontend's default API base URL is:

```text
http://127.0.0.1:8000
```

You can also change the API base URL in the application's Settings page. Keep the backend running while using the dashboard. If the browser reports a connection or CORS error, confirm the backend is running and that its CORS configuration allows the Live Server origin.

## Core API

The frontend's core integration uses these endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Backend health/status |
| `GET` | `/api/shipments` | Retrieve shipments |
| `GET` | `/api/shipments/{id}/history` | Retrieve sensor readings for a shipment |
| `GET` | `/api/alerts` | Retrieve saved alerts |
| `GET` | `/api/verify/{code}` | Verify a batch code |
| `POST` | `/api/predict` | Run a prediction for a shipment |

The prediction request is made with a JSON body containing the shipment identifier:

```json
{
  "shipment_id": 4
}
```

The prediction response includes the shipment identifier, temperature forecasts, risk probability, configured risk threshold, risk flag, threshold status, prediction identifier and whether an alert was created. Refer to the running `/docs` page for the exact response schema in your current backend version.

## Optional extension API

The frontend also contains calls for optional extension functionality. These are separate from the core API and are enabled only when the backend exposes the extension routes.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/ext/capabilities` | Discover available extension capabilities |
| `GET` | `/api/ext/predictions` | Retrieve prediction history |
| `GET` | `/api/ext/verifications` | Retrieve verification history |
| `GET` | `/api/ext/events/{id}` | Retrieve shipment simulation events |
| `GET` | `/api/ext/model-info` | Retrieve model/package information |
| `POST` | `/api/ext/alerts/{id}/acknowledge` | Acknowledge an alert |
| `POST` | `/api/ext/shipments` | Create a demo shipment |
| `POST` | `/api/ext/simulate/{id}/event` | Add a simulation event |
| `POST` | `/api/ext/simulate/{id}/step` | Generate a simulation step |

If the app shows **Connected (core only)**, use the core features first. Extension-dependent controls may remain unavailable until those routes are enabled.

## Suggested repository layout

The frontend is organized as a static application with its JavaScript modules and page components. The exact layout in your checkout may include additional files; a high-level view is:

```text
.
├── index.html
├── css/
│   └── styles.css
├── js/
│   ├── app.js
│   ├── api.js
│   ├── store.js
│   ├── ui.js
│   ├── charts.js
│   └── pages/
├── backend/
│   ├── app_v2.py
│   └── seed_demo.py
├── artifacts/
│   └── BioShield_model_package.pkl
├── ml/
│   └── bioshield_ai_model.ipynb
└── README.md
```

Keep generated databases, local environment files, secrets, and temporary files out of version control. Add appropriate entries to `.gitignore` before your first push.

## Roadmap

Potential next steps (not claims about currently implemented functionality):

- Connect real temperature and humidity sensors with authenticated ingestion.
- Integrate reliable GPS/location updates and road-route data.
- Enable and test the optional extension endpoints as a separate integration phase.
- Validate the simulator and model with domain experts and representative real-world datasets.
- Reassess the risk threshold using a documented validation protocol before any operational use.
- Add deployment configuration, monitoring, access control and audit logging.

## Contributing

Issues and pull requests are welcome. When changing the model or simulator, document the dataset version, feature changes, evaluation split, metrics and threshold-selection procedure so results can be reproduced and compared.

## Disclaimer

BioShield AI is an educational and prototype project. It does not establish that a medicine is safe, effective or suitable for use, and it must not replace validated temperature monitoring, qualified-person review, manufacturer guidance or applicable regulatory procedures.
