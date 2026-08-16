# -*- coding: utf-8 -*-
import urllib.request, json

body = json.dumps({
    "subject_id": "e4862c49-6021-40a4-a29c-ae5dde5308c8",
    "target_score": 70,
    "start_date": "2026-08-14",
    "end_date": "2026-09-13",
    "daily_hours": 4,
    "phase": "basic"
}).encode("utf-8")

req = urllib.request.Request(
    "http://localhost:8000/api/v1/study-plans/generate",
    data=body,
    headers={"Content-Type": "application/json; charset=utf-8"},
    method="POST"
)
with urllib.request.urlopen(req) as resp:
    data = json.loads(resp.read().decode("utf-8"))

wp = data["weak_points"]
print(f"weak_points count: {len(wp)}")
for p in wp[:3]:
    print(f"  kp_name={p.get('kp_name','?')}")
    print(f"  action_label={p.get('action_label','?')}")
    rec = p.get('recommendation', '')
    print(f"  recommendation={rec[:80]}...")

print("\ndaily_tasks sample:")
for t in data["tasks"][:3]:
    print(f"  {t['description']}")
