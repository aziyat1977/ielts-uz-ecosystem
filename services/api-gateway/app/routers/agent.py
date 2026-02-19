"""Agent proxy router — forwards requests to the AI Agent service."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import httpx

from app.config import settings

router = APIRouter()


class FeedbackRequest(BaseModel):
    lesson_id: str
    passage: str
    question: str
    student_answer: str
    correct_answer: str
    locale: str = "en"  # en | uz | ru


class ContentRequest(BaseModel):
    topic: str
    difficulty: str
    question_types: list[str]
    locale: str = "en"


@router.post("/feedback")
async def get_feedback(body: FeedbackRequest):
    """Forward to AI Agent for detailed IELTS answer feedback."""
    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            resp = await client.post(f"{settings.ai_agent_url}/agents/feedback", json=body.model_dump())
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPError as e:
            raise HTTPException(status_code=502, detail=f"AI Agent unreachable: {str(e)}")


@router.post("/generate")
async def generate_content(body: ContentRequest):
    """Forward to AI Agent to generate a new IELTS reading passage + questions."""
    async with httpx.AsyncClient(timeout=60.0) as client:
        try:
            resp = await client.post(f"{settings.ai_agent_url}/agents/generate", json=body.model_dump())
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPError as e:
            raise HTTPException(status_code=502, detail=f"AI Agent unreachable: {str(e)}")
