"""Agent API router — exposes LangGraph agents over HTTP."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List

from app.agents import content_generator, feedback_agent

router = APIRouter()


class FeedbackRequest(BaseModel):
    lesson_id: str
    passage: str
    question: str
    student_answer: str
    correct_answer: str
    locale: str = "en"


class ContentRequest(BaseModel):
    topic: str
    difficulty: str = "intermediate"
    question_types: List[str] = ["multiple_choice", "true_false_ng"]
    locale: str = "en"


@router.post("/feedback")
async def get_feedback(body: FeedbackRequest):
    """Run the FeedbackAgent and return CELTA-aligned evaluation."""
    result = await feedback_agent.ainvoke(body.model_dump())
    if result.get("error"):
        raise HTTPException(status_code=500, detail=result["error"])
    return {
        "lesson_id": result["lesson_id"],
        "feedback": result["feedback"],
        "score": result["score"],
    }


@router.post("/generate")
async def generate_content(body: ContentRequest):
    """Run the ContentGeneratorAgent to create a new IELTS lesson."""
    result = await content_generator.ainvoke(body.model_dump())
    if result.get("error"):
        raise HTTPException(status_code=500, detail=result["error"])
    return {
        "passage": result["passage"],
        "questions": result["questions"],
    }
