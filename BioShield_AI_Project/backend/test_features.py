from backend.database import get_connection
from backend.feature_engineering import prepare_model_features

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

forecast_input, risk_input = prepare_model_features(sensor_history)

print("\nFORECAST INPUT:")
print(forecast_input)

print("\nRISK INPUT:")
print(risk_input)

print("\nForecast feature count:", len(forecast_input.columns))
print("Risk feature count:", len(risk_input.columns))