"""
LangGraph-based IELTS AI Agents:
  - ContentGeneratorAgent: Generates IELTS Academic reading passages + questions
  - FeedbackAgent: Evaluates student answers with CELTA-aligned pedagogical feedback
"""
from typing import TypedDict, Annotated, List, Optional
from langgraph.graph import StateGraph, END
from langchain_google_vertexai import ChatVertexAI
from langchain_core.messages import HumanMessage, SystemMessage

from app.config import settings

# ─── Shared LLM ──────────────────────────────────────────────────────────────
def get_llm(temperature: float = 0.7):
    return ChatVertexAI(
        model=settings.gemini_model,
        project=settings.vertex_ai_project,
        location=settings.vertex_ai_location,
        temperature=temperature,
    )


# ─── Content Generator Agent ─────────────────────────────────────────────────
class ContentState(TypedDict):
    topic: str
    difficulty: str
    question_types: List[str]
    locale: str
    passage: Optional[str]
    questions: Optional[List[dict]]
    error: Optional[str]


CONTENT_SYSTEM_PROMPT = """You are an expert IELTS Academic Reading content creator with 20 years of CELTA training experience.
Your task is to create high-quality IELTS reading passages and questions following Cambridge IELTS standards.
- Passages should be 650-900 words, academic register, based on the given topic
- Questions must match the specified types exactly
- Difficulty must match: beginner (band 4-5), intermediate (band 6-7), advanced (band 7.5-9)
- Output valid JSON with keys: passage, questions (array of {id, type, text, options?, correct_answer})
- If locale is 'uz', add Uzbek translations for question instructions only
- If locale is 'ru', add Russian translations for question instructions only"""


def generate_passage_node(state: ContentState) -> ContentState:
    llm = get_llm(temperature=0.8)
    prompt = f"""Topic: {state['topic']}
Difficulty: {state['difficulty']}
Question types needed: {', '.join(state['question_types'])}
Locale: {state['locale']}

Generate the IELTS reading passage and questions as valid JSON."""

    try:
        response = llm.invoke([
            SystemMessage(content=CONTENT_SYSTEM_PROMPT),
            HumanMessage(content=prompt),
        ])
        import json, re
        # Extract JSON from response
        json_match = re.search(r'\{.*\}', response.content, re.DOTALL)
        if json_match:
            data = json.loads(json_match.group())
            return {**state, "passage": data.get("passage"), "questions": data.get("questions")}
        return {**state, "error": "Could not parse JSON from LLM response"}
    except Exception as e:
        return {**state, "error": str(e)}


def build_content_generator() -> StateGraph:
    graph = StateGraph(ContentState)
    graph.add_node("generate_passage", generate_passage_node)
    graph.set_entry_point("generate_passage")
    graph.add_edge("generate_passage", END)
    return graph.compile()


# ─── Feedback Agent ───────────────────────────────────────────────────────────
class FeedbackState(TypedDict):
    lesson_id: str
    passage: str
    question: str
    student_answer: str
    correct_answer: str
    locale: str
    feedback: Optional[str]
    score: Optional[float]
    error: Optional[str]


FEEDBACK_SYSTEM_PROMPT = """You are a CELTA-certified IELTS examiner providing pedagogically sound feedback.
Follow these principles:
1. Start with what the student did RIGHT (positive reinforcement)
2. Explain WHY their answer is correct/incorrect with specific evidence from the passage
3. Provide a clear, actionable tip to avoid similar errors
4. Give a score from 0.0 to 1.0
5. Keep feedback concise (3-4 sentences max)
6. If locale is 'uz', respond in Uzbek. If 'ru', respond in Russian. Otherwise use English.
Output JSON: {feedback: string, score: float, tip: string}"""


def evaluate_answer_node(state: FeedbackState) -> FeedbackState:
    llm = get_llm(temperature=0.3)
    prompt = f"""Passage excerpt: {state['passage'][:500]}...

Question: {state['question']}
Student's answer: {state['student_answer']}
Correct answer: {state['correct_answer']}
Locale: {state['locale']}

Evaluate and provide feedback as JSON."""

    try:
        response = llm.invoke([
            SystemMessage(content=FEEDBACK_SYSTEM_PROMPT),
            HumanMessage(content=prompt),
        ])
        import json, re
        json_match = re.search(r'\{.*\}', response.content, re.DOTALL)
        if json_match:
            data = json.loads(json_match.group())
            return {**state, "feedback": data.get("feedback"), "score": data.get("score")}
        return {**state, "error": "Could not parse JSON from LLM response"}
    except Exception as e:
        return {**state, "error": str(e)}


def build_feedback_agent() -> StateGraph:
    graph = StateGraph(FeedbackState)
    graph.add_node("evaluate_answer", evaluate_answer_node)
    graph.set_entry_point("evaluate_answer")
    graph.add_edge("evaluate_answer", END)
    return graph.compile()


# ─── Compiled Agent Instances (singleton) ─────────────────────────────────────
content_generator = build_content_generator()
feedback_agent = build_feedback_agent()
