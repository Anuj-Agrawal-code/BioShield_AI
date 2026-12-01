
from backend.database import DATABASE_PATH, initialize_database

# Delete the old database file
if DATABASE_PATH.exists():
    DATABASE_PATH.unlink()
    print("Old empty database removed.")

# Create the new database with all six tables
initialize_database()

print("Database reset completed successfully!")
