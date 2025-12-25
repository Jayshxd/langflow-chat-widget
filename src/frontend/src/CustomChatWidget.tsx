import { useState, useEffect } from "react";

// Type Definition for a Message
interface Message {
  role: "user" | "ai"; // Define `role` as specifically "user" or "ai"
  content: string; // Define `content` as a string
}

export default function CustomChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]); // Explicitly define Message[] type
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Generate persistent session ID
  const getSessionId = (): string => {
    let sessionId = localStorage.getItem("langflow_chat_session_id");
    if (!sessionId) {
      sessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      localStorage.setItem("langflow_chat_session_id", sessionId);
    }
    return sessionId;
  };
  const sessionId = getSessionId();

// REPLACEMENT: Use XMLHttpRequest to bypass Langflow's broken fetch interceptor
  useEffect(() => {
    console.log("--- ATTEMPTING LOAD WITH XHR ---");
    
    const xhr = new XMLHttpRequest();
    // 1. Setup the request
    xhr.open("GET", `/api/v1/chat/history/${sessionId}?t=${Date.now()}`, true);
    
    // 2. Define what happens when data comes back
    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) { // 4 means "Done"
        if (xhr.status === 200) {
          try {
            const history = JSON.parse(xhr.responseText);
            console.log("HISTORY LOADED (XHR):", history);
            
            const formattedMessages = history.map((h: any) => ({
              role: h.sender === "user" ? "user" : "ai",
              content: h.message,
            }));
            setMessages(formattedMessages);
          } catch (e) {
            console.error("XHR JSON Error:", e);
          }
        } else {
          console.error("XHR Failed:", xhr.status, xhr.responseText);
        }
      }
    };

    // 3. Send it
    xhr.send();
  }, [sessionId]);

  const sendMessage = async () => {
    if (!input.trim()) return;

    // New message object
    const newMsg: Message = { role: "user", content: input };

    // Update messages state with the new user message
    setMessages((prev) => [...prev, newMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/v1/chat/widget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          message: newMsg.content,
          history: messages,
        }),
      });

      const data = await res.json();
      const aiMsg: Message = { role: "ai", content: data.response };
      setMessages((prev) => [...prev, aiMsg]); // Append AI-generated message
    } catch (e) {
      console.error("Error sending message:", e);
      const errorMsg: Message = { role: "ai", content: "Error: Failed to get response" };
      setMessages((prev) => [...prev, errorMsg]); // Append error message
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    if (confirm("Clear all chat history?")) {
      setMessages([]); // Clear state messages
      localStorage.removeItem("langflow_chat_session_id"); // Remove `session_id`
      window.location.reload(); // Reload page
    }
  };

  return (
    <div style={{ position: "fixed", bottom: "20px", right: "20px", zIndex: 9999 }}>
      {isOpen ? (
        <div
          style={{
            width: "300px",
            height: "400px",
            background: "white",
            border: "1px solid #ccc",
            borderRadius: "8px",
            display: "flex",
            flexDirection: "column",
            boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
          }}
        >
          <div
            style={{
              padding: "10px",
              background: "#333",
              color: "white",
              borderRadius: "8px 8px 0 0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span style={{ fontWeight: "bold" }}>GPT-5.2 Chat</span>
            <div>
              <button
                onClick={clearChat}
                title="Clear chat"
                style={{
                  background: "transparent",
                  border: "none",
                  color: "white",
                  fontSize: "16px",
                  cursor: "pointer",
                  padding: "0 8px",
                  marginRight: "5px",
                }}
              >
                🗑️
              </button>
              <button
                onClick={() => setIsOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "white",
                  fontSize: "20px",
                  cursor: "pointer",
                  padding: "0 5px",
                }}
              >
                ×
              </button>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "10px",
              background: "#f9f9f9",
            }}
          >
            {messages.length === 0 && (
              <div
                style={{
                  textAlign: "center",
                  color: "#999",
                  marginTop: "20px",
                  fontSize: "14px",
                }}
              >
                👋 Start a conversation!
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  textAlign: m.role === "user" ? "right" : "left",
                  margin: "8px 0",
                }}
              >
                <span style={{ 
  background: m.role === "user" ? "#007bff" : "#eee", 
  color: m.role === "user" ? "white" : "#333", 
  padding: "8px 12px", 
  borderRadius: "12px", 
  display: "inline-block", 
  maxWidth: "80%", 
  wordWrap: "break-word", 
  textAlign: "left",
  whiteSpace: "pre-wrap" // <--- ADDS SUPPORT FOR NEW LINES
}}>
  {/* This splits the text by "**" and makes every second part BOLD */}
  {m.content.split("**").map((part, i) => 
      i % 2 === 1 ? <strong key={i}>{part}</strong> : part
  )}
</span>
              </div>
            ))}
            {isLoading && (
              <div style={{ textAlign: "left", margin: "8px 0" }}>
                <span
                  style={{
                    background: "#eee",
                    color: "#333",
                    padding: "8px 12px",
                    borderRadius: "12px",
                    display: "inline-block",
                  }}
                >
                  Typing...
                </span>
              </div>
            )}
          </div>

          <div
            style={{
              padding: "10px",
              borderTop: "1px solid #ddd",
              background: "white",
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder="Type a message..."
              style={{
                width: "100%",
                padding: "8px 12px",
                border: "1px solid #ddd",
                borderRadius: "20px",
                outline: "none",
                fontSize: "14px",
                color: "#333",
                background: "#fff",
                boxSizing: "border-box",
              }}
            />
          </div>
        </div>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          style={{
            width: "60px",
            height: "60px",
            borderRadius: "50%",
            background: "#007bff",
            color: "white",
            border: "none",
            fontSize: "28px",
            cursor: "pointer",
            boxShadow: "0 4px 12px rgba(0,123,255,0.4)",
            transition: "transform 0.2s",
          }}
          onMouseOver={(e) => (e.currentTarget.style.transform = "scale(1.1)")}
          onMouseOut={(e) => (e.currentTarget.style.transform = "scale(1)")}
        >
          💬
        </button>
      )}
    </div>
  );
}