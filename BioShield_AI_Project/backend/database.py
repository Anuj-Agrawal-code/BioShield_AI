import sqlite3
from pathlib import Path


# ==========================================
# DATABASE CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

DATABASE_PATH = DATA_DIR / "bioshield.db"


def get_connection():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


# ==========================================
# DATABASE INITIALIZATION
# ==========================================

def initialize_database():

    connection = get_connection()

    # 1. SHIPMENTS TABLE
    connection.execute("""
        CREATE TABLE IF NOT EXISTS shipments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_id TEXT UNIQUE NOT NULL,
            product TEXT NOT NULL,
            drug_type TEXT NOT NULL
                CHECK(drug_type IN ('Refrigerated', 'Frozen')),

            min_temp REAL NOT NULL,
            max_temp REAL NOT NULL,

            origin TEXT,
            destination TEXT,

            origin_lat REAL,
            origin_lon REAL,
            destination_lat REAL,
            destination_lon REAL,

            current_lat REAL,
            current_lon REAL,

            planned_duration_min INTEGER,
            delay_minutes INTEGER DEFAULT 0,
            insulation_coefficient REAL,

            current_temperature REAL,
            status TEXT DEFAULT 'In Transit',

            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # 2. TEMPERATURE READINGS TABLE
    connection.execute("""
        CREATE TABLE IF NOT EXISTS temperature_readings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shipment_id INTEGER NOT NULL,

            elapsed_min INTEGER NOT NULL,
            temperature REAL NOT NULL,
            ambient_temp REAL,
            humidity REAL,

            cooling_status INTEGER,
            door_open INTEGER DEFAULT 0,

            excursion_occurred INTEGER DEFAULT 0,
            excursion_minutes_so_far REAL DEFAULT 0,
            cumulative_degree_minutes REAL DEFAULT 0,

            recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (shipment_id)
                REFERENCES shipments(id),

            UNIQUE(shipment_id, elapsed_min)
        )
    """)

    # 3. PREDICTIONS TABLE
    connection.execute("""
        CREATE TABLE IF NOT EXISTS predictions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shipment_id INTEGER NOT NULL,

            temperature_20min REAL,
            temperature_30min REAL,
            temperature_60min REAL,

            risk_probability REAL,
            risk_threshold REAL,
            risk_flag INTEGER,

            threshold_status TEXT,
            model_package_version TEXT,

            predicted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (shipment_id)
                REFERENCES shipments(id)
        )
    """)

    # 4. ALERTS TABLE
    connection.execute("""
        CREATE TABLE IF NOT EXISTS alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shipment_id INTEGER NOT NULL,
            prediction_id INTEGER,

            alert_type TEXT NOT NULL,
            severity TEXT,
            message TEXT,
            recommended_action TEXT,

            acknowledged INTEGER DEFAULT 0,

            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (shipment_id)
                REFERENCES shipments(id),

            FOREIGN KEY (prediction_id)
                REFERENCES predictions(id)
        )
    """)

    # 5. VERIFICATION LOGS TABLE
    connection.execute("""
        CREATE TABLE IF NOT EXISTS verification_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shipment_id INTEGER NOT NULL,

            batch_code TEXT NOT NULL,
            verification_status TEXT,

            highest_temperature REAL,
            lowest_temperature REAL,
            total_excursion_minutes REAL,

            verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (shipment_id)
                REFERENCES shipments(id)
        )
    """)

    # 6. SIMULATION EVENTS TABLE
    connection.execute("""
        CREATE TABLE IF NOT EXISTS simulation_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shipment_id INTEGER NOT NULL,

            event_type TEXT NOT NULL,
            event_value TEXT,
            description TEXT,

            occurred_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (shipment_id)
                REFERENCES shipments(id)
        )
    """)

    connection.commit()
    connection.close()

    print("BioShield AI database initialized successfully!")
    print("Database location:", DATABASE_PATH)


if __name__ == "__main__":
    initialize_database()
