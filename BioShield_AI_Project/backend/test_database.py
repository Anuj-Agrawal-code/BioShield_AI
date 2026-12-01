
from backend.database import get_connection

connection = get_connection()

# Insert one test shipment
connection.execute("""
    INSERT OR IGNORE INTO shipments (
        batch_id,
        product,
        drug_type,
        min_temp,
        max_temp,
        origin,
        destination,
        planned_duration_min,
        insulation_coefficient,
        current_temperature,
        status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
""", (
    "BS-TEST-001",
    "Test Biologic",
    "Refrigerated",
    2.0,
    8.0,
    "Cuttack",
    "Bhubaneswar",
    180,
    0.002,
    5.2,
    "In Transit"
))

connection.commit()

# Retrieve the inserted shipment
shipment = connection.execute(
    "SELECT * FROM shipments WHERE batch_id = ?",
    ("BS-TEST-001",)
).fetchone()

print("SHIPMENT:")
print(dict(shipment))

# Insert a sensor reading
connection.execute("""
    INSERT OR IGNORE INTO temperature_readings (
        shipment_id,
        elapsed_min,
        temperature,
        ambient_temp,
        humidity,
        cooling_status,
        door_open
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
""", (
    shipment["id"],
    0,
    5.2,
    32.0,
    65.0,
    1,
    0
))

connection.commit()

# Retrieve the sensor reading
reading = connection.execute(
    "SELECT * FROM temperature_readings WHERE shipment_id = ?",
    (shipment["id"],)
).fetchone()

print("\nSENSOR READING:")
print(dict(reading))

connection.close()

print("\nDatabase test completed successfully!")
