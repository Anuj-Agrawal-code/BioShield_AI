import pandas as pd


# Exact feature order used during model training
FORECAST_FEATURES = [
    "drug_type",
    "min_temp",
    "max_temp",
    "current_temp",
    "ambient_temp",
    "humidity",
    "temp_5min_ago",
    "temp_10min_ago",
    "temp_15min_ago",
    "temp_30min_ago",
    "temp_slope_5min",
    "temp_slope_15min",
    "temp_slope_30min",
    "temp_acceleration",
    "rolling_mean_15min",
    "rolling_max_15min",
    "rolling_min_15min",
    "rolling_std_15min",
    "temperature_position",
    "ambient_internal_diff",
    "deviation_from_target",
    "cooling_status",
    "door_open_recent_15min",
    "insulation_coefficient",
    "excursion_minutes_so_far",
    "cumulative_degree_minutes",
    "elapsed_min",
    "planned_remaining_min",
]

RISK_FEATURES = [
    "drug_type",
    "current_temp",
    "min_temp",
    "max_temp",
    "ambient_temp",
    "humidity",
    "cooling_status",
    "door_open",
    "insulation_coefficient",
    "temp_slope_5min",
    "temp_slope_15min",
    "temp_slope_30min",
    "temp_acceleration",
    "rolling_mean_15min",
    "rolling_max_15min",
    "rolling_min_15min",
    "excursion_minutes_so_far",
    "cumulative_degree_minutes",
    "planned_remaining_min",
    "door_open_recent_15min",
    "temperature_position",
    "ambient_internal_diff",
]


def prepare_model_features(sensor_history):
    """
    Convert one shipment's sensor history into model inputs.

    sensor_history: list of sensor-reading dictionaries,
                    ordered or unordered by elapsed_min.

    Returns:
        forecast_input: DataFrame with 28 features
        risk_input: DataFrame with 22 features
    """

    df = pd.DataFrame(sensor_history)

    if df.empty:
        raise ValueError("Sensor history is empty.")

    df = df.sort_values("elapsed_min").reset_index(drop=True)

    # Require at least 30 minutes of sensor history
    if len(df) < 7:
        raise ValueError("At least 7 readings are required.")

    if df["elapsed_min"].iloc[-1] - df["elapsed_min"].iloc[0] < 30:
        raise ValueError("At least 30 minutes of history is required.")

    # Ensure readings are exactly 5 minutes apart
    intervals = df["elapsed_min"].diff().dropna()

    if not (intervals == 5).all():
        raise ValueError("Sensor readings must be 5 minutes apart.")

    # Historical temperature readings
    for minutes in [5, 10, 15, 30]:
        periods = minutes // 5

        df[f"temp_{minutes}min_ago"] = (
            df["current_temp"].shift(periods)
        )

    # Temperature slopes
    df["temp_change_5min"] = (
        df["current_temp"] - df["temp_5min_ago"]
    )

    df["temp_slope_5min"] = (
        df["temp_change_5min"] / 5
    )

    df["temp_slope_15min"] = (
        df["current_temp"] - df["temp_15min_ago"]
    ) / 15

    df["temp_slope_30min"] = (
        df["current_temp"] - df["temp_30min_ago"]
    ) / 30

    # Temperature acceleration
    df["previous_temp_slope"] = (
        df["temp_slope_5min"].shift(1)
    )

    df["temp_acceleration"] = (
        df["temp_slope_5min"] -
        df["previous_temp_slope"]
    ) / 5

    # Rolling temperature statistics
    df["rolling_mean_15min"] = (
        df["current_temp"].rolling(
            window=4, min_periods=1
        ).mean()
    )

    df["rolling_max_15min"] = (
        df["current_temp"].rolling(
            window=4, min_periods=1
        ).max()
    )

    df["rolling_min_15min"] = (
        df["current_temp"].rolling(
            window=4, min_periods=1
        ).min()
    )

    df["rolling_std_15min"] = (
        df["current_temp"].rolling(
            window=4, min_periods=2
        ).std()
    )

    # Temperature position within medicine limits
    df["temperature_position"] = (
        (df["current_temp"] - df["min_temp"]) /
        (df["max_temp"] - df["min_temp"])
    )

    # Difference between ambient and internal temperature
    df["ambient_internal_diff"] = (
        df["ambient_temp"] - df["current_temp"]
    )

    # Recent door-opening activity
    df["door_open_recent_15min"] = (
        df["door_open"].rolling(
            window=4, min_periods=1
        ).max()
    )

    # Target temperature and deviation
    df["target_temp"] = (
        df["min_temp"] + df["max_temp"]
    ) / 2

    df["deviation_from_target"] = (
        df["current_temp"] - df["target_temp"]
    )

    # Remaining planned journey duration
    df["planned_remaining_min"] = (
        df["planned_duration_min"] -
        df["elapsed_min"]
    ).clip(lower=0)

    # Select the latest reading
    latest = df.iloc[[-1]].copy()

    forecast_input = latest[FORECAST_FEATURES]
    risk_input = latest[RISK_FEATURES]

    # Forecast models do not have an imputer.
    if forecast_input.isnull().any().any():
        raise ValueError(
            "Forecast features contain missing values."
        )

    return forecast_input, risk_input
