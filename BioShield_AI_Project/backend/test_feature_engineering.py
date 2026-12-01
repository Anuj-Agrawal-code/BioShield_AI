from feature_engineering import prepare_model_features

# Seven readings: one every five minutes, from 0 to 30 minutes
sample_history = []

for i in range(7):
    elapsed = i * 5
    temperature = 5.0 + (i * 0.1)

    sample_history.append({
        "elapsed_min": elapsed,
        "current_temp": temperature,
        "min_temp": 2.0,
        "max_temp": 8.0,
        "drug_type": "Refrigerated",
        "ambient_temp": 32.0,
        "humidity": 65.0,
        "cooling_status": 1,
        "door_open": 0,
        "insulation_coefficient": 0.002,
        "excursion_minutes_so_far": 0,
        "cumulative_degree_minutes": 0.0,
        "planned_duration_min": 180,
    })

forecast_input, risk_input = prepare_model_features(
    sample_history
)

print("FEATURE ENGINEERING SUCCESSFUL")
print("Forecast input shape:", forecast_input.shape)
print("Risk input shape:", risk_input.shape)

print("\nLatest forecast features:")
print(forecast_input.to_string(index=False))

print("\nLatest risk features:")
print(risk_input.to_string(index=False))
