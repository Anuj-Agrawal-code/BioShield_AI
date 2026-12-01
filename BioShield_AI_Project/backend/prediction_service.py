
from backend.model_service import model_service
from backend.feature_engineering import prepare_model_features


def predict_shipment(sensor_history):
    """
    Generate temperature forecasts and shipment-risk probability
    from one shipment's sensor history.
    """

    # Step 1: Prepare model inputs
    forecast_input, risk_input = prepare_model_features(
        sensor_history
    )

    # Step 2: Generate temperature forecasts
    temperature_forecasts = {}

    for horizon in [20, 30, 60]:

        model = model_service.get_forecaster(horizon)

        predicted_temperature = model.predict(
            forecast_input
        )[0]

        temperature_forecasts[f"{horizon}_min"] = round(
            float(predicted_temperature), 3
        )

    # Step 3: Calculate shipment-risk probability
    risk_model = model_service.get_risk_classifier()

    risk_probability = risk_model.predict_proba(
        risk_input
    )[0][1]

    threshold = model_service.get_risk_threshold()

    # Step 4: Apply the configured threshold
    risk_flag = bool(risk_probability >= threshold)

    # Step 5: Return results
    return {
        "temperature_forecasts": temperature_forecasts,
        "risk_probability": round(
            float(risk_probability), 4
        ),
        "risk_threshold": float(threshold),
        "risk_flag": risk_flag,
        "threshold_status": model_service.model_package[
            "risk_classifier"
        ]["threshold_status"],
    }
