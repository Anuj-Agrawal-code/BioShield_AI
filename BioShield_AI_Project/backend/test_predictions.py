from backend.database import get_connection
from backend.prediction_service import predict_shipment

connection = get_connection()

rows = connection.execute("""
    SELECT
        s.drug_type,
        s.min_temp,
        s.max_temp,
        s.planned_duration_min,
        s.insulation_coefficient,
        t.elapsed_min,
        t.temperature AS current_temp,
        t.ambient_temp,
        t.humidity,
        t.cooling_status,
        t.door_open,
        t.excursion_minutes_so_far,
        t.cumulative_degree_minutes
    FROM temperature_readings t
    JOIN shipments s ON s.id = t.shipment_id
    WHERE t.shipment_id = 2
    ORDER BY t.elapsed_min
""").fetchall()

sensor_history = [dict(row) for row in rows]

connection.close()

result = predict_shipment(sensor_history)

print("\nBIOSHIELD AI PREDICTION")
print("------------------------")

print("\nTemperature Forecasts:")
for horizon, temperature in result["temperature_forecasts"].items():
    print(f"{horizon}: {temperature} °C")

print("\nRisk Probability:", result["risk_probability"])
print("Risk Threshold:", result["risk_threshold"])
print("Risk Flag:", result["risk_flag"])
print("Threshold Status:", result["threshold_status"])