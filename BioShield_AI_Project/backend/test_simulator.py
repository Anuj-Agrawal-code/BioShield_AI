from backend.simulator import generate_sensor_reading

for elapsed_min in range(5, 35, 5):
    reading = generate_sensor_reading(
        shipment_id=2,
        elapsed_min=elapsed_min
    )
    print(reading)