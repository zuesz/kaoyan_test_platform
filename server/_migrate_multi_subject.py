"""Migration: add subject_ids and subject_order columns to test_sessions table."""
import sqlite3, sys

DB = "kaoyan_dev.db"

conn = sqlite3.connect(DB)
cur = conn.cursor()

# Check existing columns
cur.execute("PRAGMA table_info(test_sessions)")
cols = [r[1] for r in cur.fetchall()]
print(f"Current columns: {cols}")

added = []
for col, dtype in [("subject_ids", "TEXT"), ("subject_order", "TEXT")]:
    if col not in cols:
        cur.execute(f"ALTER TABLE test_sessions ADD COLUMN {col} TEXT DEFAULT '[]'")
        conn.commit()
        added.append(col)
        print(f"Added column: {col}")

if not added:
    print("Columns already exist, nothing to do.")
else:
    # Set default values for existing rows
    cur.execute("UPDATE test_sessions SET subject_ids = '[]' WHERE subject_ids IS NULL")
    cur.execute("UPDATE test_sessions SET subject_order = '[]' WHERE subject_order IS NULL")
    conn.commit()
    print("Migration complete.")

conn.close()
print("Done.")
