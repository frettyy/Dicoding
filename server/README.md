# Flask Proxy Server

This tiny proxy forwards `/api` requests to the Dicoding Story API so the client doesn't call Dicoding directly.

Quick start (Windows PowerShell):

1. Open PowerShell in this `server/` folder.
2. Create a virtual environment and install dependencies, then run the app (recommended):

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python app.py
```

If `pip install -r requirements.txt` fails, copy the full error output and paste it here so it can be diagnosed.

Environment variables (optional):

- `DICODING_BASE` — base URL for Dicoding Story API (default used in app)
- `DICODING_VAPID_PUBLIC` — override public VAPID key if needed
- `PORT` — port to run Flask on (default `5000`)

If you prefer not to use a virtualenv, ensure the packages in `requirements.txt` are installed in your global Python environment.

After the server is running, start the Vite dev server from project root:

```powershell
npm run dev
```

This project includes a Vite dev proxy that forwards `/api` to `http://localhost:5000`.
