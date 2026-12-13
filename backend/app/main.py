from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.heal import router as heal_router
from app.core.config import settings

app = FastAPI(
    title=settings.app_name,
    description="Hybrid-Autonomous Source Code Error Diagnosis, Self-Healing & Verification API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"^(chrome-extension://.*|https://.*\.vercel\.app)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(heal_router)


@app.get("/")
async def root():
    return {
        "service": "CodeCure API",
        "tagline": "Diagnoses. Heals. Verifies.",
        "docs": "/docs",
        "health": "/health",
    }


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "CodeCure API"}