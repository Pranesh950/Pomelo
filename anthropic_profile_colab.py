# Anthropic API profile check — paste into a Google Colab cell

import requests

API_KEY = "sk-ant-..."  # <-- paste your key here

headers = {
    "x-api-key": API_KEY,
    "anthropic-version": "2023-06-01",
    "content-type": "application/json"
}

# Fetch available models (proves key is valid)
print("=== Models ===")
r = requests.get("https://api.anthropic.com/v1/models", headers=headers)
if r.ok:
    for m in r.json()["data"]:
        print(f"  {m['type']}: {m['id']}")
else:
    print(f"Error: {r.status_code} {r.text}")

# Send a minimal message to confirm it works end-to-end
print("\n=== Quick test message ===")
r2 = requests.post(
    "https://api.anthropic.com/v1/messages",
    headers=headers,
    json={
        "model": "claude-sonnet-4-20250514",
        "max_tokens": 50,
        "messages": [{"role": "user", "content": "Say hi"}]
    }
)
if r2.ok:
    print(r2.json()["content"][0]["text"])
else:
    print(f"Error: {r2.status_code} {r2.text}")
