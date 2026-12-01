
from backend.database import get_connection

connection = get_connection()

predictions = connection.execute("""
    SELECT *
    FROM predictions
    ORDER BY id DESC
""").fetchall()

print("\nSAVED PREDICTIONS:")

for prediction in predictions:
    print(dict(prediction))

print("\nTotal predictions:", len(predictions))

alerts = connection.execute("""
    SELECT *
    FROM alerts
    ORDER BY id DESC
""").fetchall()

print("\nSAVED ALERTS:")

for alert in alerts:
    print(dict(alert))

print("\nTotal alerts:", len(alerts))

connection.close()
