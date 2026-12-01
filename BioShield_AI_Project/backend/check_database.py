
from backend.database import get_connection

connection = get_connection()

print("SHIPMENTS:")
for row in connection.execute("SELECT * FROM shipments"):
    print(dict(row))

print("\nREADINGS:")
for row in connection.execute("SELECT * FROM temperature_readings"):
    print(dict(row))

print("\nSHIPMENTS COLUMNS:")
for row in connection.execute("PRAGMA table_info(shipments)"):
    print(row["name"])

connection.close()
