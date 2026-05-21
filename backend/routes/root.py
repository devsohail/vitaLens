import os
from fastapi import APIRouter, Response
from fastapi.responses import FileResponse, HTMLResponse

router = APIRouter()

# Path to the frontend build index.html
FRONTEND_DIST = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../frontend/dist"))
INDEX_HTML = os.path.join(FRONTEND_DIST, "index.html")

@router.get("/", include_in_schema=False)
async def root() -> Response:
    if os.path.exists(INDEX_HTML):
        return FileResponse(INDEX_HTML)
    
    # Fallback if the frontend has not been compiled yet (or in dev environment)
    return HTMLResponse(
        """
        <html>
          <head>
            <title>VitalLens Setup</title>
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f9fafb; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
              .card { background: #fff; padding: 40px; border-radius: 16px; border: 1px solid #e5e7eb; box-shadow: 0 4px 20px rgba(0,0,0,0.05); text-align: center; max-width: 400px; }
              h1 { font-size: 1.5rem; color: #111827; margin-bottom: 12px; }
              p { color: #6b7280; font-size: 0.9rem; line-height: 1.6; margin-bottom: 24px; }
              .btn { background: #111827; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; font-size: 0.85rem; display: inline-block; }
            </style>
          </head>
          <body>
            <div class="card">
              <div style="font-size: 3rem; margin-bottom: 16px;">🫀</div>
              <h1>VitalLens Frontend Setup</h1>
              <p>The backend is running perfectly, but the React frontend production bundle is missing. Please start your Vite development server or build the frontend, then refresh this page:</p>
              <a href="http://localhost:5173" class="btn">Go to Frontend Dev Server (Port 5173)</a>
            </div>
          </body>
        </html>
        """,
        status_code=200,
    )
