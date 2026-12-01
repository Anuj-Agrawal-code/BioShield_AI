
from backend.prediction_service import predict_shipment

# Simulated shipment sensor history
sample_history = []

for i in range(7):
    elapsed = i * 5

    sample_history.append({
        "elapsed_min": elapsed,
        "current_temp": 5.0 + (i * 0.1),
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


# Generate predictions
result = predict_shipment(sample_history)

print("\n========== BIOSHIELD AI RESULTS ==========")

print("\nTemperature Forecasts:")

for horizon, temperature in result[
    "temperature_forecasts"
].items():
    print(f"{horizon}: {temperature} °C")

print("\nShipment Risk:")
print(
    f"Risk Probability: "
    f"{result['risk_probability'] * 100:.2f}%"
)

print(
    f"Risk Threshold: "
    f"{result['risk_threshold'] * 100:.0f}%"
)

print("Risk Flag:", result["risk_flag"])

print("Threshold Status:", result["threshold_status"])

print("\n==========================================")
