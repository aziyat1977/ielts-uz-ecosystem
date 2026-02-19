"""
IELTS-UZ AI Agent Service — LangGraph + Vertex AI (Gemini)
Two agents:
  1. ContentGeneratorAgent  — creates IELTS passages & questions
  2. FeedbackAgent          — evaluates student answers with CELTA pedagogy
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.config import settings
from app.routers import agents, health


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Warm up the Vertex AI client on startup
    import vertexai
    vertexai.init(project=settings.vertex_ai_project, location=settings.vertex_ai_location)
    yield


app = FastAPI(
    title="IELTS-UZ AI Agent",
    description="LangGraph + Vertex AI powered IELTS content generation and feedback service",
    version="0.1.0",
    lifespan=lifespan,
)

app.include_router(health.router)
app.include_router(agents.router, prefix="/agents", tags=["agents"])


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    return JSONResponse(status_code=500, content={"detail": str(exc)})
