"""Lessons router — IELTS reading passage and question management."""
from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter()


class Question(BaseModel):
    id: str
    type: str  # multiple_choice | true_false_ng | fill_blank | matching
    text: str
    options: Optional[List[str]] = None
    correct_answer: str


class Lesson(BaseModel):
    id: str
    title: str
    passage: str
    difficulty: str  # beginner | intermediate | advanced
    questions: List[Question]
    locale: str = "en"  # en | uz | ru


# TODO: replace with actual DB queries via SQLAlchemy
SAMPLE_LESSON = Lesson(
    id="lesson-001",
    title="The History of the Silk Road",
    passage="The Silk Road was an ancient network of trade routes...",
    difficulty="intermediate",
    locale="en",
    questions=[
        Question(
            id="q1",
            type="multiple_choice",
            text="What was the primary purpose of the Silk Road?",
            options=["Military conquest", "Trade and cultural exchange", "Religious pilgrimage", "Scientific exploration"],
            correct_answer="Trade and cultural exchange",
        ),
        Question(
            id="q2",
            type="true_false_ng",
            text="The Silk Road was a single road connecting China to Europe.",
            correct_answer="FALSE",
        ),
    ],
)


@router.get("/", response_model=List[dict])
async def list_lessons():
    """List all available lessons."""
    return [{"id": SAMPLE_LESSON.id, "title": SAMPLE_LESSON.title, "difficulty": SAMPLE_LESSON.difficulty}]


@router.get("/{lesson_id}", response_model=Lesson)
async def get_lesson(lesson_id: str):
    """Get a specific lesson with its passage and questions."""
    return SAMPLE_LESSON


@router.post("/{lesson_id}/submit")
async def submit_answers(lesson_id: str, answers: dict):
    """Submit answers and get preliminary score (detailed feedback from AI agent)."""
    return {"lesson_id": lesson_id, "submitted": True, "message": "Answers received. Feedback generation queued."}
