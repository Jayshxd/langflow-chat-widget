from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from sqlmodel import SQLModel, Field, select
from datetime import datetime
from openai import OpenAI
import os

# --- DATABASE MODEL ---
class ChatSession(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    session_id: str
    message: str
    sender: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)

# --- DTOs ---
class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    session_id: str
    message: str
    history: List[Message] = []

class ChatResponse(BaseModel):
    response: str

# --- ROUTER ---
router = APIRouter(tags=["Chat Widget"])

# --- DEPENDENCY HELPER (Async Fix) ---
async def get_session():
    from langflow.services.deps import session_scope
    async with session_scope() as session:
        yield session

# --- ENDPOINTS ---

@router.post("/chat/widget", response_model=ChatResponse)
async def chat_with_gpt(
    payload: ChatRequest,
    db = Depends(get_session)
):
    ai_text = "Error processing request"

    # 1. Save User Message (Async Await)
    try:
        user_msg = ChatSession(session_id=payload.session_id, sender="user", message=payload.message)
        db.add(user_msg)
        await db.commit() # <--- Crucial for session_scope
    except Exception as db_err:
        print(f"DB Save Warning: {db_err}")

    # 2. Call GPT-5.2
    try:
        api_key = os.getenv("OPENAI_API_KEY")
        base_url = os.getenv("OPENAI_API_BASE")
        
        if not api_key:
            ai_text = "Error: OPENAI_API_KEY missing."
        else:
            client = OpenAI(api_key=api_key, base_url=base_url)
            
            # Map frontend roles to OpenAI roles
            messages = [{"role": "assistant" if m.role == "ai" else m.role, "content": m.content} for m in payload.history]
            messages.append({"role": "user", "content": payload.message})

            completion = client.chat.completions.create(
                model="gpt-5.2", 
                messages=messages
            )
            ai_text = completion.choices[0].message.content

    except Exception as e:
        print(f"GPT Error: {e}")
        ai_text = f"AI Error: {str(e)}"

    # 3. Save AI Response (Async Await)
    try:
        ai_msg = ChatSession(session_id=payload.session_id, sender="ai", message=ai_text)
        db.add(ai_msg)
        await db.commit() # <--- Crucial for session_scope
    except Exception:
        pass 

    return ChatResponse(response=ai_text)

@router.get("/chat/history/{session_id}")
async def get_chat_history(session_id: str, db = Depends(get_session)):
    try:
        statement = select(ChatSession).where(ChatSession.session_id == session_id)
        # Async Execution
        results = await db.exec(statement) 
        return results.all()
    except Exception as e:
        print(f"History Error: {e}")
        return []