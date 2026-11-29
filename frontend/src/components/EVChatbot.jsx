import React, { useCallback, useEffect, useRef, useState } from "react";
import "./EVChatbot.css";
import { createChatId } from '../utils/chatId';

import { API_URL as NODE_API_URL } from '../utils/config';

function sourceHost(source) {
  try { const url = new URL(source); return url.protocol === 'https:' ? url.hostname : ''; }
  catch { return ''; }
}

const firstMessage = {
  id: 1,
  role: "assistant",
  text: "Namaste! 👋 Main TataEV AI Assistant hoon. Aap EV range, battery, charging aur features ke baare mein pooch sakte hain.",
};

function FormattedMessage({ text }) {
  const formatBold = (line) =>
    line.split(/(\*\*.*?\*\*|\[[^\]]+\]\(https:\/\/[^\s)]+\))/g).map((part, index) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.test(part) ? (
        <a key={index} href={part.match(/\]\((.*)\)$/)[1]} target="_blank" rel="noopener noreferrer" style={{ color: "#62d9ff" }}>{part.match(/^\[([^\]]+)/)[1]}</a>
      ) : (
        <React.Fragment key={index}>{part}</React.Fragment>
      )
    );

  return (
    <div className="ev-message-content">
      {text.split("\n").map((line, index) => {
        const value = line.trim();

        if (!value) {
          return <div className="ev-line-space" key={index} />;
        }

        const heading = value.match(/^#{1,6}\s+(.*)$/);

        if (heading) {
          return (
            <div className="ev-message-heading" key={index}>
              {formatBold(heading[1])}
            </div>
          );
        }

        const numbered = value.match(/^(\d+)\.\s+(.*)$/);
        const bullet = value.match(/^[-*]\s+(.*)$/);

        if (bullet || numbered) {
          return (
            <div className="ev-message-bullet" key={index}>
              <span>{numbered ? `${numbered[1]}.` : '•'}</span>
              <span>{formatBold(numbered ? numbered[2] : bullet[1])}</span>
            </div>
          );
        }

        return (
          <div className="ev-message-line" key={index}>
            {formatBold(value)}
          </div>
        );
      })}
    </div>
  );
}

export default function EVChatbot({ open, onOpenChange } = {}) {
  const [localOpen, setLocalOpen] = useState(false);
  const isOpen = open ?? localOpen;
  const setIsOpen = value => { const next = typeof value === "function" ? value(isOpen) : value; setLocalOpen(next); onOpenChange?.(next); };
  const [messages, setMessages] = useState([firstMessage]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [service, setService] = useState("checking");
  const [syncState, setSyncState] = useState(null);
  const [ragStatus, setRagStatus] = useState(null);

  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);
  const catalogContextRef = useRef(null);
  const chatGeneration = useRef(0);
  const sessionId = useRef(null);
  if (sessionId.current === null) sessionId.current = `s_${createChatId()}`;

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || !isOpen) return undefined;

    const frame = window.requestAnimationFrame(() => {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 200);
    }
  }, [isOpen]);

  const checkServices = useCallback(async () => {
    setService("checking");

    const readHealth = async (url) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);

      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) return null;
        return await response.json();
      } catch {
        return null;
      } finally {
        clearTimeout(timeout);
      }
    };

    const nodeHealth = await readHealth(`${NODE_API_URL}/health`);
    if (nodeHealth) {
      const status = await readHealth(`${NODE_API_URL}/assistant/status`);
      setRagStatus(status?.rag || null);
      setService(status?.rag?.ready && status.rag.mode === 'rag' ? 'rag' : status?.rag?.ready && status.rag.mode === 'mistral' ? 'mistral' : 'fallback');
      return;
    }

    setService("offline");
  }, []);

  useEffect(() => {
    if (isOpen) checkServices();
  }, [checkServices, isOpen]);

  const clearChat = () => {
    sessionId.current = `s_${createChatId()}`;
    setMessages([firstMessage]);
    catalogContextRef.current = null;
    chatGeneration.current += 1;
    setLoading(false);
    setInput("");
  };

  const startNewChat = () => {
    clearChat();
    checkServices();
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const sendMessage = async () => {
    const question = input.trim();

    if (!question || loading) return;

    const generation = chatGeneration.current;
    const messageId = createChatId();
    const userMessage = {
      id: Date.now(),
      role: "user",
      text: question,
    };

    setMessages((previous) => [...previous, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const history = messages.slice(-8).map((message) => ({
        role: message.role,
        content: message.text.slice(0, 1200),
      }));
      const services = [{ url: `${NODE_API_URL}/chat`, answerKey: 'response', status: 'fallback', timeout: 30000 }];
      let answer = "";
      let answerSources = [];
      let answerNotice = "";

      for (const current of services) {
        if (generation !== chatGeneration.current) return;
        const controller = new AbortController();
        const timeout = window.setTimeout(
          () => controller.abort(),
          current.timeout,
        );

        try {
          const response = await fetch(current.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: question, messageId, history, catalog_context: catalogContextRef.current, ...(current.status === "fallback" && sessionId.current ? { sessionId: sessionId.current } : {}), ...(current.catalogOnly ? { catalogOnly: true } : {}) }),
            signal: controller.signal,
          });
          const data = await response.json();
          if (generation !== chatGeneration.current) return;

          if (response.ok && data[current.answerKey]) {
            answer = data[current.answerKey];
            setSyncState(data.messageSync || null);
            if (data.sessionId) sessionId.current = data.sessionId;
            catalogContextRef.current = data.catalog_context || null;
            answerSources = Array.isArray(data.sources) ? data.sources.filter(s => typeof s === "string").slice(0, 8) : [];
            answerNotice = typeof data.notice === "string" ? data.notice : "";
            if (data.mode === "rag") { setService("rag"); }
            else if (data.mode === "catalog" || data.mode === "local") {
              setService("fallback");
            } else if (data.mode === "live-retrieval") {
              setService("live");
            } else if (data.mode === "mistral") {
              setService("mistral");
            } else if (current.status === "rag") {
              setService("rag");
            } else {
              setService("fallback");
            }
            break;
          }
        } catch {
          // Fall back to reference data instead of repeating a slow AI request.
        } finally {
          window.clearTimeout(timeout);
        }
      }

      if (!answer) throw new Error("No EV assistant service is available.");

      setMessages((previous) => [
        ...previous,
        {
          id: Date.now() + 1,
          role: "assistant",
          text: answer,
          sources: answerSources,
          notice: answerNotice,
        },
      ]);
    } catch (error) {
      if (generation !== chatGeneration.current) return;
      setMessages((previous) => [
        ...previous,
        {
          id: Date.now() + 1,
          role: "assistant",
          error: true,
          text: "The assistant is temporarily unavailable. Please retry shortly.",
        },
      ]);
      setService("offline");
    } finally {
      if (generation === chatGeneration.current) setLoading(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const showQuickActions = messages.length === 1 && !loading;

  return (
    <div className="ev-chatbot-root">
      {isOpen && (
        <section
          className="ev-chat-window" role="dialog" aria-label="EV chat assistant"
          onWheel={(event) => event.stopPropagation()}
        >
          <header className="ev-chat-header">
            <div className="ev-chat-agent">
              <img
                src="/ev-ai-chatbot-logo.png"
                alt="EV AI Assistant"
                className="ev-chat-header-logo"
              />

              <div>
                <div className="ev-chat-title">TataEV AI Assistant</div>

                <div className={`ev-chat-status ${service}`}>
                  <span className="ev-status-dot" />
                  {service === "rag" && "RAG Assistant Online"}
                  {service === "mistral" && "Mistral Assistant Online"}
                  {service === "fallback" && (ragStatus?.configured && !ragStatus.reachable ? "Local assistant · Python RAG offline" : "Local EV Assistant Online")}
                  {service === "live" && "EV sources retrieved"}
                  {service === "checking" && "Checking AI service..."}
                  {service === "offline" && "AI service offline"}
                </div>
              </div>
            </div>

            <div className="ev-chat-actions">
              <button
                type="button"
                className="ev-header-button"
                onClick={startNewChat}
                title="New chat and retry connection"
                aria-label="New chat and retry connection"
              >
                ↻
              </button>

              <button
                type="button"
                className="ev-header-button"
                onClick={() => setIsOpen(false)}
                title="Close chatbot" aria-label="Close chatbot"
              >
                ×
              </button>
            </div>
          </header>

          <div
            ref={messagesContainerRef}
            className="ev-chat-messages"
            onWheel={(event) => event.stopPropagation()}
            aria-live="polite"
          >
            {messages.map((message) => (
              <div
                className={`ev-message-row ${message.role} ${
                  message.error ? "error" : ""
                }`}
                key={message.id}
              >
                {message.role === "assistant" && (
                  <img
                    src="/ev-ai-chatbot-logo.png"
                    alt=""
                    className="ev-message-avatar"
                  />
                )}

                <div className="ev-message-bubble">
                  <FormattedMessage text={message.text} />
                  {message.sources?.length > 0 && (
                    <details aria-label="Answer sources" style={{ marginTop: 10, fontSize: 12, overflowWrap: 'anywhere' }}>
                      <summary style={{ cursor: 'pointer' }}>Sources / references ({message.sources.length})</summary>
                      {message.sources.map((source, index) => (
                        <div key={`${source}-${index}`}>
                          {sourceHost(source)
                            ? <a href={source} target="_blank" rel="noopener noreferrer" style={{ color: '#62d9ff' }}>Source {index + 1}: {sourceHost(source)}</a>
                            : <span>{source}</span>}
                        </div>
                      ))}
                    </details>
                  )}
                  {message.notice && <div style={{ marginTop: 8, fontSize: 11, color: '#a5b4c7' }}>{message.notice}</div>}
                </div>
              </div>
            ))}

            {loading && (
              <div className="ev-message-row assistant">
                <img
                  src="/ev-ai-chatbot-logo.png"
                  alt=""
                  className="ev-message-avatar"
                />

                <div className="ev-message-bubble ev-typing">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
          </div>

          {showQuickActions && (
            <div className="ev-suggestions" aria-label="Suggested EV questions">
              <button
                type="button"
                onClick={() =>
                  setInput("Nexon EV aur Curvv EV ki range compare karo")
                }
              >
                Compare range
              </button>

              <button
                type="button"
                onClick={() => setInput("Fast charging ke baare mein batao")}
              >
                Charging
              </button>

              <button type="button" onClick={() => { setIsOpen(false); document.getElementById('charging-stations')?.scrollIntoView({ behavior: 'smooth' }); }}>
                Find charging stations
              </button>

              {service === "offline" && (
                <button type="button" onClick={checkServices}>
                  Retry connection
                </button>
              )}
            </div>
          )}

          <footer className="ev-chat-footer">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="EV ke baare mein poochiye..."
              rows="1"
              maxLength="500"
              disabled={loading}
            />

            <button
              type="button"
              className="ev-send-button"
              onClick={sendMessage}
              disabled={!input.trim() || loading}
              aria-label="Send message"
            >
              ➤
            </button>
          </footer>

          <div className="ev-chat-powered" role="status">
            {syncState === 'queued' ? 'Chat saved · Google Sheets sync queued' : syncState === 'synced' ? 'Chat saved to Google Sheets' : syncState === 'failed' ? 'Chat saved · sheet sync needs staff attention' : syncState === 'not-configured' ? 'Chat saved for dealership follow-up' : syncState === 'database-unavailable' ? 'History is temporarily unavailable' : 'Messages may be saved for dealership follow-up'}
          </div>
          <div className="ev-chat-powered">
            {service === "fallback"
              ? "Grounded local EV knowledge"
              : service === "live"
                ? "AI + retrieved EV sources"
              : service === "mistral"
                ? "Powered by Mistral AI"
                : "Powered by Mistral AI + RAG"}
          </div>
        </section>
      )}

      <button
        type="button"
        className={`ev-chat-launcher ${isOpen ? "opened" : ""}`}
        onClick={() => setIsOpen((previous) => !previous)}
        aria-label="Open EV AI chatbot" aria-expanded={isOpen}
      >
        {isOpen ? (
          <span>×</span>
        ) : (
          <img src="/ev-ai-chatbot-logo.png" alt="Open EV chatbot" />
        )}
      </button>
    </div>
  );
}
