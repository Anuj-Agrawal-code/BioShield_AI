
import random
from datetime import datetime, timedelta

from backend.database import get_connection, initialize_database


# ==========================================================
# CONFIGURATION
# ==========================================================

DEMO_PREFIX = "BS-DEMO-"

MEDICINE_PROFILES = {
    "Refrigerated": {
        "min_temp": 2.0,
        "max_temp": 8.0,
        "target_temp": 5.0,
        "product": "Demo Refrigerated Biologic"
    },
    "Frozen": {
        "min_temp": -20.0,
        "max_temp": -15.0,
        "target_temp": -17.5,
        "product": "Demo Frozen Biologic"
    }
}

ROUTES = [
    ("Bhubaneswar", "Cuttack"),
    ("Cuttack", "Puri"),
    ("Bhubaneswar", "Sambalpur"),
    ("Rourkela", "Bhubaneswar"),
    ("Berhampur", "Bhubaneswar"),
    ("Balasore", "Cuttack"),
    ("Angul", "Sambalpur"),
    ("Jharsuguda", "Rourkela"),
    ("Jajpur", "Bhubaneswar"),
    ("Koraput", "Berhampur"),
    ("Baripada", "Balasore"),
    ("Keonjhar", "Cuttack"),
    ("Bhadrak", "Bhubaneswar"),
    ("Puri", "Berhampur"),
    ("Sambalpur", "Bhubaneswar"),
    ("Cuttack", "Rourkela"),
    ("Bhubaneswar", "Balasore"),
    ("Berhampur", "Koraput"),
    ("Angul", "Cuttack"),
    ("Rourkela", "Jharsuguda")
]

SCENARIOS = (
    ["normal"] * 7
    + ["excursion"] * 4
    + ["cooling_failure"] * 3
    + ["delay"] * 3
    + ["door_open"] * 3
)


# ==========================================================
# HELPER FUNCTIONS
# ==========================================================

def get_temperature_excess(temperature, minimum, maximum):
    """Return the amount by which temperature exceeds the safe range."""

    if temperature > maximum:
        return temperature - maximum

    if temperature < minimum:
        return minimum - temperature

    return 0.0


def generate_temperature_readings(
    rng,
    profile,
    scenario,
    total_duration,
    insulation
):
    """
    Generate deterministic 5-minute sensor readings.

    Cooling normally keeps the medicine near its target.
    Cooling failures and door openings introduce temperature changes.
    """

    minimum = profile["min_temp"]
    maximum = profile["max_temp"]
    target = profile["target_temp"]

    ambient_temp = rng.uniform(28.0, 40.0)
    temperature = target + rng.uniform(-0.1, 0.1)

    # Event windows, in minutes
    failure_start = 45
    failure_end = min(180, total_duration)

    door_start = 60
    door_end = min(75, total_duration)

    previous_excess = 0.0
    excursion_minutes = 0.0
    cumulative_degree_minutes = 0.0

    readings = []

    for elapsed in range(0, total_duration + 1, 5):

        ambient_temp = rng.uniform(28.0, 40.0)
        humidity = rng.uniform(50.0, 85.0)

        cooling_status = 1
        door_open = 0

        if (
            scenario == "cooling_failure"
            and failure_start <= elapsed <= failure_end
        ):
            cooling_status = 0

        if (
            scenario == "door_open"
            and door_start <= elapsed <= door_end
        ):
            door_open = 1

        if elapsed > 0:

            if cooling_status == 0:
                # Temperature gradually moves toward ambient
                temperature += (
                    (ambient_temp - temperature) * 0.035
                )
                temperature += rng.uniform(-0.04, 0.04)

            else:
                # Cooling system maintains the target temperature
                temperature += (target - temperature) * 0.45

                # Small environmental heat gain
                temperature += (
                    (ambient_temp - temperature)
                    * insulation
                    * 5
                    * 0.2
                )

                temperature += rng.uniform(-0.08, 0.08)

            if door_open:
                # Additional heat transfer while the door is open
                temperature += (
                    (ambient_temp - temperature) * 0.02
                )

        temperature = round(temperature, 3)

        excess = get_temperature_excess(
            temperature,
            minimum,
            maximum
        )

        excursion_occurred = int(excess > 0)

        if elapsed > 0 and excursion_occurred:
            excursion_minutes += 5

        # Match the training convention currently used in the project:
        # each interval contributes current excess * 2.5.
        if elapsed > 0:
            cumulative_degree_minutes += excess * 2.5

        readings.append({
            "elapsed_min": elapsed,
            "temperature": temperature,
            "ambient_temp": round(ambient_temp, 2),
            "humidity": round(humidity, 2),
            "cooling_status": cooling_status,
            "door_open": door_open,
            "excursion_occurred": excursion_occurred,
            "excursion_minutes_so_far": excursion_minutes,
            "cumulative_degree_minutes": round(
                cumulative_degree_minutes, 3
            )
        })

    return readings


def add_simulation_event(
    connection,
    shipment_id,
    event_type,
    event_value,
    description
):
    """Insert an event only if the same event does not already exist."""

    existing = connection.execute("""
        SELECT 1
        FROM simulation_events
        WHERE shipment_id = ?
          AND event_type = ?
          AND event_value = ?
        LIMIT 1
    """, (
        shipment_id,
        event_type,
        event_value
    )).fetchone()

    if existing is None:
        connection.execute("""
            INSERT INTO simulation_events (
                shipment_id,
                event_type,
                event_value,
                description
            )
            VALUES (?, ?, ?, ?)
        """, (
            shipment_id,
            event_type,
            event_value,
            description
        ))


# ==========================================================
# MAIN SEEDING FUNCTION
# ==========================================================

def seed_demo_data():

    initialize_database()

    rng = random.Random(42)

    scenarios = SCENARIOS.copy()
    rng.shuffle(scenarios)

    connection = get_connection()

    try:
        before_shipments = connection.execute(
            "SELECT COUNT(*) FROM shipments"
        ).fetchone()[0]

        before_readings = connection.execute(
            "SELECT COUNT(*) FROM temperature_readings"
        ).fetchone()[0]

        created_shipments = 0
        inserted_readings = 0

        for index in range(20):

            batch_id = f"{DEMO_PREFIX}{index + 1:03d}"

            scenario = scenarios[index]

            drug_type = (
                "Refrigerated"
                if index % 2 == 0
                else "Frozen"
            )

            profile = MEDICINE_PROFILES[drug_type]

            origin, destination = ROUTES[index]

            planned_duration = rng.choice(
                [180, 240, 300, 360, 420, 480, 540, 600]
            )

            delay_minutes = (
                rng.choice([30, 60, 90])
                if scenario == "delay"
                else 0
            )

            total_duration = min(
                planned_duration + delay_minutes,
                720
            )

            insulation = round(
                rng.uniform(0.001, 0.002),
                5
            )

            # --------------------------------------------------
            # 1. CREATE SHIPMENT IF IT DOES NOT EXIST
            # --------------------------------------------------

            existing_shipment = connection.execute("""
                SELECT id
                FROM shipments
                WHERE batch_id = ?
            """, (batch_id,)).fetchone()

            if existing_shipment is None:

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
                    profile["product"],
                    drug_type,
                    profile["min_temp"],
                    profile["max_temp"],
                    origin,
                    destination,
                    planned_duration,
                    delay_minutes,
                    insulation,
                    profile["target_temp"],
                    "Delayed" if delay_minutes > 0 else "In Transit"
                ))

                shipment_id = cursor.lastrowid
                created_shipments += 1

            else:
                shipment_id = existing_shipment["id"]

            # --------------------------------------------------
            # 2. GENERATE SENSOR READINGS
            # --------------------------------------------------

            readings = generate_temperature_readings(
                rng=rng,
                profile=profile,
                scenario=scenario,
                total_duration=total_duration,
                insulation=insulation
            )

            # The last reading is treated as the latest reading.
            latest_temperature = readings[-1]["temperature"]

            # Generate a consistent simulated timeline ending now.
            end_time = datetime.now()

            for reading in readings:

                recorded_at = (
                    end_time
                    - timedelta(
                        minutes=total_duration - reading["elapsed_min"]
                    )
                ).strftime("%Y-%m-%d %H:%M:%S")

                cursor = connection.execute("""
                    INSERT OR IGNORE INTO temperature_readings (
                        shipment_id,
                        elapsed_min,
                        temperature,
                        ambient_temp,
                        humidity,
                        cooling_status,
                        door_open,
                        excursion_occurred,
                        excursion_minutes_so_far,
                        cumulative_degree_minutes,
                        recorded_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    shipment_id,
                    reading["elapsed_min"],
                    reading["temperature"],
                    reading["ambient_temp"],
                    reading["humidity"],
                    reading["cooling_status"],
                    reading["door_open"],
                    reading["excursion_occurred"],
                    reading["excursion_minutes_so_far"],
                    reading["cumulative_degree_minutes"],
                    recorded_at
                ))

                inserted_readings += cursor.rowcount

            # Update the shipment using the latest generated reading.
            connection.execute("""
                UPDATE shipments
                SET current_temperature = ?
                WHERE id = ?
            """, (
                latest_temperature,
                shipment_id
            ))

            # --------------------------------------------------
            # 3. RECORD SIMULATION EVENTS
            # --------------------------------------------------

            if scenario in ["excursion", "cooling_failure"]:
                add_simulation_event(
                    connection,
                    shipment_id,
                    "Temperature Excursion",
                    "High Temperature",
                    "Simulated temperature excursion during transit."
                )

            if scenario == "cooling_failure":
                add_simulation_event(
                    connection,
                    shipment_id,
                    "Cooling Failure",
                    "Cooling Off",
                    "Cooling system was switched off during simulation."
                )

            if scenario == "door_open":
                add_simulation_event(
                    connection,
                    shipment_id,
                    "Door Opened",
                    "Open",
                    "Shipment door was opened during transit."
                )

            if scenario == "delay":
                add_simulation_event(
                    connection,
                    shipment_id,
                    "Transport Delay",
                    str(delay_minutes),
                    "Simulated transport delay."
                )

        connection.commit()

        after_shipments = connection.execute(
            "SELECT COUNT(*) FROM shipments"
        ).fetchone()[0]

        after_readings = connection.execute(
            "SELECT COUNT(*) FROM temperature_readings"
        ).fetchone()[0]

        demo_shipments = connection.execute("""
            SELECT COUNT(*)
            FROM shipments
            WHERE batch_id LIKE ?
        """, (f"{DEMO_PREFIX}%",)).fetchone()[0]

        demo_readings = connection.execute("""
            SELECT COUNT(*)
            FROM temperature_readings r
            JOIN shipments s ON s.id = r.shipment_id
            WHERE s.batch_id LIKE ?
        """, (f"{DEMO_PREFIX}%",)).fetchone()[0]

        print("\n========================================")
        print("       BIOSHIELD AI DEMO DATA REPORT")
        print("========================================")

        print(f"Existing shipments before: {before_shipments}")
        print(f"New demo shipments created: {created_shipments}")
        print(f"Total shipments now: {after_shipments}")

        print(f"\nNew readings inserted: {inserted_readings}")
        print(f"Total readings before: {before_readings}")
        print(f"Total readings now: {after_readings}")

        print(f"\nDemo shipments in database: {demo_shipments}")
        print(f"Demo sensor readings: {demo_readings}")

        print("\nDemo batch IDs:")
        for index in range(1, 21):
            print(f"  BS-DEMO-{index:03d}")

        print("\nDemo data seeding completed successfully!")
        print("========================================\n")

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


if __name__ == "__main__":
    seed_demo_data()
