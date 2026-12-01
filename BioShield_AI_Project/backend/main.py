from fastapi import HTTPException
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.model_service import model_service
from backend.prediction_service import predict_shipment
from backend.database import get_connection



app = FastAPI(
    title="BioShield AI API",
    description="Cold-chain shipment monitoring and prediction API",
    version="1.0.0"
)


# Allow frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "message": "Welcome to BioShield AI API",
        "status": "running"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "model_package": model_service.model_package["package_version"]
    }


@app.get("/api/shipments")
def get_shipments():

    connection = get_connection()

    shipments = connection.execute("""
        SELECT *
        FROM shipments
        ORDER BY id DESC
    """).fetchall()

    connection.close()

    return {
        "total": len(shipments),
        "shipments": [dict(row) for row in shipments]
    }



@app.get("/api/shipments/{shipment_id}/history")
def get_shipment_history(shipment_id: int):

    connection = get_connection()

    # Check whether shipment exists
    shipment = connection.execute(
        "SELECT id, batch_id FROM shipments WHERE id = ?",
        (shipment_id,)
    ).fetchone()

    if shipment is None:
        connection.close()
        return {
            "error": "Shipment not found"
        }

    # Retrieve its sensor readings
    readings = connection.execute("""
        SELECT *
        FROM temperature_readings
        WHERE shipment_id = ?
        ORDER BY elapsed_min ASC
    """, (shipment_id,)).fetchall()

    connection.close()

    return {
        "shipment_id": shipment_id,
        "batch_id": shipment["batch_id"],
        "total_readings": len(readings),
        "readings": [dict(row) for row in readings]
    }


@app.get("/api/alerts")
def get_alerts():

    connection = get_connection()

    alerts = connection.execute("""
        SELECT
            alerts.*,
            shipments.batch_id,
            shipments.product
        FROM alerts
        JOIN shipments
            ON alerts.shipment_id = shipments.id
        ORDER BY alerts.created_at DESC
    """).fetchall()

    connection.close()

    return {
        "total": len(alerts),
        "alerts": [dict(row) for row in alerts]
    }


@app.get("/api/verify/{batch_code}")
def verify_batch(batch_code: str):

    connection = get_connection()

    # Find shipment using batch ID
    shipment = connection.execute(
        "SELECT * FROM shipments WHERE batch_id = ?",
        (batch_code,)
    ).fetchone()

    if shipment is None:
        connection.close()
        raise HTTPException(
            status_code=404,
            detail="Batch not found"
        )

    # Retrieve temperature readings
    readings = connection.execute("""
        SELECT temperature, excursion_occurred,
               excursion_minutes_so_far
        FROM temperature_readings
        WHERE shipment_id = ?
        ORDER BY elapsed_min
    """, (shipment["id"],)).fetchall()

    if not readings:
        connection.close()
        raise HTTPException(
            status_code=404,
            detail="No temperature history available"
        )

    temperatures = [r["temperature"] for r in readings]

    highest = max(temperatures)
    lowest = min(temperatures)

    excursion_minutes = max(
        (r["excursion_minutes_so_far"] or 0)
        for r in readings
    )

    # Basic historical screening only
    if highest > shipment["max_temp"] or lowest < shipment["min_temp"]:
        verification_status = "Check with pharmacist"
    else:
        verification_status = "No recorded excursion"

    # Save verification log
    connection.execute("""
        INSERT INTO verification_logs (
            shipment_id,
            batch_code,
            verification_status,
            highest_temperature,
            lowest_temperature,
            total_excursion_minutes
        )
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        shipment["id"],
        batch_code,
        verification_status,
        highest,
        lowest,
        excursion_minutes
    ))

    connection.commit()
    connection.close()

    return {
        "batch_code": batch_code,
        "product": shipment["product"],
        "drug_type": shipment["drug_type"],
        "verification_status": verification_status,
        "highest_temperature": highest,
        "lowest_temperature": lowest,
        "total_excursion_minutes": excursion_minutes,
        "readings_checked": len(readings)
    }



@app.post("/api/predict")
def predict(data: dict):

    shipment_id = data.get("shipment_id")

    # 1. Validate shipment ID
    if not isinstance(shipment_id, int) or isinstance(shipment_id, bool):
        raise HTTPException(
            status_code=422,
            detail="A valid integer shipment_id is required."
        )

    connection = get_connection()

    try:
        # 2. Retrieve shipment details
        shipment = connection.execute(
            "SELECT * FROM shipments WHERE id = ?",
            (shipment_id,)
        ).fetchone()

        if shipment is None:
            raise HTTPException(
                status_code=404,
                detail="Shipment not found."
            )

        # 3. Automatically retrieve sensor history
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
            WHERE t.shipment_id = ?
            ORDER BY t.elapsed_min ASC
        """, (shipment_id,)).fetchall()

        sensor_history = [dict(row) for row in rows]

        # 4. Check minimum history
        if len(sensor_history) < 7:
            raise HTTPException(
                status_code=400,
                detail="At least 7 sensor readings spanning 30 minutes are required."
            )

        # 5. Generate predictions using trained ML models
        try:
            result = predict_shipment(sensor_history)
        except ValueError as error:
            raise HTTPException(
                status_code=400,
                detail=str(error)
            )

        forecasts = result["temperature_forecasts"]

        # 6. Save prediction to database
        cursor = connection.execute("""
            INSERT INTO predictions (
                shipment_id,
                temperature_20min,
                temperature_30min,
                temperature_60min,
                risk_probability,
                risk_threshold,
                risk_flag,
                threshold_status,
                model_package_version
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            shipment_id,
            forecasts["20_min"],
            forecasts["30_min"],
            forecasts["60_min"],
            result["risk_probability"],
            result["risk_threshold"],
            int(result["risk_flag"]),
            result["threshold_status"],
            model_service.model_package["package_version"]
        ))

        prediction_id = cursor.lastrowid

        # 7. Create alert if risk exceeds threshold
        if result["risk_flag"]:
            connection.execute("""
                INSERT INTO alerts (
                    shipment_id,
                    prediction_id,
                    alert_type,
                    severity,
                    message,
                    recommended_action
                )
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                shipment_id,
                prediction_id,
                "Predicted Temperature Excursion",
                "High",
                "The model predicts elevated risk of a future temperature excursion.",
                "Inspect the shipment cooling system and review the temperature history."
            ))

        connection.commit()

        # 8. Return prediction
        return {
            "shipment_id": shipment_id,
            **result,
            "prediction_id": prediction_id,
            "sensor_readings_used": len(sensor_history),
            "saved_to_database": True,
            "alert_created": result["risk_flag"]
        }

    finally:
        connection.close()
