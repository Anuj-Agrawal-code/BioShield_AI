
import random
import uuid

from backend.database import get_connection


MEDICINE_PROFILES = {
    "Refrigerated": {
        "min_temp": 2.0,
        "max_temp": 8.0,
        "target_temp": 5.0
    },
    "Frozen": {
        "min_temp": -20.0,
        "max_temp": -15.0,
        "target_temp": -17.5
    }
}


def create_shipment(
    drug_type,
    origin,
    destination,
    planned_duration_min=180
):

    if drug_type not in MEDICINE_PROFILES:
        raise ValueError("Invalid medicine type.")

    profile = MEDICINE_PROFILES[drug_type]

    batch_id = "BS-" + uuid.uuid4().hex[:8].upper()

    product = (
        "Refrigerated Biologic"
        if drug_type == "Refrigerated"
        else "Frozen Biologic"
    )

    connection = get_connection()

    cursor = connection.execute("""
        INSERT INTO shipments (
            batch_id,
            product,
            drug_type,
            min_temp,
            max_temp,
            origin,
            destination,
            planned_duration_min,
            delay_minutes,
            insulation_coefficient,
            current_temperature,
            status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        batch_id,
        product,
        drug_type,
        profile["min_temp"],
        profile["max_temp"],
        origin,
        destination,
        planned_duration_min,
        0,
        random.uniform(0.001, 0.004),
        profile["target_temp"],
        "In Transit"
    ))

    shipment_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return {
        "shipment_id": shipment_id,
        "batch_id": batch_id,
        "drug_type": drug_type,
        "origin": origin,
        "destination": destination,
        "current_temperature": profile["target_temp"]
    }



def generate_sensor_reading(shipment_id, elapsed_min):

    connection = get_connection()

    shipment = connection.execute(
        "SELECT * FROM shipments WHERE id = ?",
        (shipment_id,)
    ).fetchone()

    if shipment is None:
        connection.close()
        raise ValueError("Shipment not found.")

    target = (
        shipment["min_temp"] + shipment["max_temp"]
    ) / 2

    # Initial prototype sensor values
    current_temp = target + random.uniform(-0.2, 0.2)
    ambient_temp = random.uniform(28, 40)
    humidity = random.uniform(50, 85)

    cooling_status = 1
    door_open = 0

    excursion_occurred = int(
        current_temp < shipment["min_temp"]
        or current_temp > shipment["max_temp"]
    )

    previous = connection.execute("""
        SELECT excursion_minutes_so_far,
               cumulative_degree_minutes
        FROM temperature_readings
        WHERE shipment_id = ?
        ORDER BY elapsed_min DESC
        LIMIT 1
    """, (shipment_id,)).fetchone()

    previous_excursion = (
        previous["excursion_minutes_so_far"] if previous else 0
    )

    previous_degree_minutes = (
        previous["cumulative_degree_minutes"] if previous else 0
    )

    excursion_minutes = (
        previous_excursion + (5 if excursion_occurred else 0)
    )

    cumulative_degree_minutes = previous_degree_minutes

    connection.execute("""
        INSERT INTO temperature_readings (
            shipment_id,
            elapsed_min,
            temperature,
            ambient_temp,
            humidity,
            cooling_status,
            door_open,
            excursion_occurred,
            excursion_minutes_so_far,
            cumulative_degree_minutes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        shipment_id,
        elapsed_min,
        current_temp,
        ambient_temp,
        humidity,
        cooling_status,
        door_open,
        excursion_occurred,
        excursion_minutes,
        cumulative_degree_minutes
    ))

    connection.execute("""
        UPDATE shipments
        SET current_temperature = ?
        WHERE id = ?
    """, (current_temp, shipment_id))

    connection.commit()
    connection.close()

    return {
        "shipment_id": shipment_id,
        "elapsed_min": elapsed_min,
        "temperature": round(current_temp, 3),
        "ambient_temp": round(ambient_temp, 2),
        "humidity": round(humidity, 2)
    }





if __name__ == "__main__":

    shipment = create_shipment(
        drug_type="Refrigerated",
        origin="Cuttack",
        destination="Bhubaneswar",
        planned_duration_min=180
    )

    print("\nNEW SIMULATED SHIPMENT:")
    print(shipment)


if __name__ == "__main__":

    reading = generate_sensor_reading(
        shipment_id=2,
        elapsed_min=0
    )

    print("\nFIRST SENSOR READING:")
    print(reading)