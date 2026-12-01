
from backend.database import get_connection

connection = get_connection()

query = """
SELECT name
FROM sqlite_master
WHERE type = ?
AND name NOT LIKE ?
"""

tables = connection.execute(
    query, ("table", "sqlite_%")
).fetchall()

print("\nBioShield AI Database Tables:")

for table in tables:
    print("-", table["name"])

print("\nTotal tables:", len(tables))

connection.close()
