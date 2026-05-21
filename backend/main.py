import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from routes.root import router as root_router
from routes.api import router as api_router

app = FastAPI(title="VitalLens API", version="1.0.0")

# CORS middleware for standalone frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include the routers
app.include_router(root_router)
app.include_router(api_router)

# Mount frontend production compiled static assets if the folder exists
FRONTEND_ASSETS = os.path.abspath(os.path.join(os.path.dirname(__file__), "../frontend/dist/assets"))
if os.path.exists(FRONTEND_ASSETS):
    app.mount("/assets", StaticFiles(directory=FRONTEND_ASSETS), name="assets")