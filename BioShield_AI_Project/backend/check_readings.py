from backend.database import get_connection

connection = get_connection()

readings = connection.execute("""
    SELECT elapsed_min, temperature, ambient_temp, humidity
    FROM temperature_readings
    WHERE shipment_id = 2
    ORDER BY elapsed_min
""").fetchall()

for reading in readings:
    print(dict(reading))

print("\nTotal readings:", len(readings))

connection.close()