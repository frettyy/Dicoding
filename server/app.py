from flask import Flask, request, jsonify
from flask_cors import CORS
import requests
import os
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

DICODING_BASE = os.getenv("DICODING_BASE", "https://story-api.dicoding.dev/v1")
DICODING_VAPID_PUBLIC = os.getenv(
    "DICODING_VAPID_PUBLIC",
    "BCCs2eonMI-6H2ctvFaWg-UYdDv387Vno_bzUzALpB442r2lCnsHmtrx8biyPi_E-1fSGABK_Qs_GlvPoJJqxbk",
)


def forward_auth_headers(req_headers):
    headers = {"Content-Type": "application/json"}
    auth = req_headers.get("Authorization")
    if auth:
        headers["Authorization"] = auth
    return headers


@app.route("/api/vapidPublicKey", methods=["GET"])
def vapid_key():
    return jsonify({"publicKey": DICODING_VAPID_PUBLIC})


@app.route("/api/notifications/subscribe", methods=["POST"])
def subscribe():
    payload = request.get_json(force=True) or {}
    if not payload.get("endpoint") or not payload.get("keys"):
        return jsonify({"error": True, "message": "Missing subscription"}), 400

    headers = forward_auth_headers(request.headers)
    try:
        r = requests.post(
            f"{DICODING_BASE}/notifications/subscribe",
            json=payload,
            headers=headers,
            timeout=10,
        )
        # pass through Dicoding response body and status
        try:
            return (r.content, r.status_code, r.headers.items())
        except Exception:
            return (
                jsonify({"error": True, "message": "Upstream returned non-JSON"}),
                502,
            )
    except Exception as e:
        return jsonify({"error": True, "message": str(e)}), 500


@app.route("/api/notifications/subscribe", methods=["DELETE"])
def unsubscribe():
    payload = request.get_json(force=True) or {}
    if not payload.get("endpoint"):
        return jsonify({"error": True, "message": "Missing endpoint"}), 400

    headers = forward_auth_headers(request.headers)
    try:
        r = requests.delete(
            f"{DICODING_BASE}/notifications/subscribe",
            json=payload,
            headers=headers,
            timeout=10,
        )
        try:
            return (r.content, r.status_code, r.headers.items())
        except Exception:
            return (
                jsonify({"error": True, "message": "Upstream returned non-JSON"}),
                502,
            )
    except Exception as e:
        return jsonify({"error": True, "message": str(e)}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", 5000)), debug=True)
