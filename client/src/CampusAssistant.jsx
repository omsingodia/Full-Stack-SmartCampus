import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";
import { api, API_URL, getCampusSlug, json } from "./lib/api";
import { useAuth } from "./context/AuthContext";

import FaqEditor from "./FaqEditor";
import "./campus-assistant.css";
const prompts = ["How can I claim my lost wallet?", "How do I earn reward points?", "What is the procedure to report an issue?", "How can I join my ClassSpace group?", "Where can I find my semester notes?"];

export default function CampusAssistant() {
  const { token, user } = useAuth();
  const [wallet, setWallet] = useState(null);
  const [walletError, setWalletError] = useState("");
  const [revision, setRevision] = useState(0);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const log = useRef(null);
  const pending = useRef(false);

  useEffect(() => {
    const socket = io(API_URL, { auth: { token, campusSlug: getCampusSlug() } });
    const refresh = () => setRevision(value => value + 1);
    socket.on("connect", refresh);
    socket.on("reward-updated", refresh);
    return () => socket.disconnect();
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    api("/api/assistant/wallet", { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) { setWallet(data); setWalletError(""); }
    }).catch(error => {
      if (!controller.signal.aborted) setWalletError(error.message);
    });
    return () => controller.abort();
  }, [revision, token]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, busy]);

  async function ask(text) {
    const question = text.trim();
    if (!question || pending.current) return;
    pending.current = true;
    setBusy(true);
    setInput("");
    setMessages(history => [...history, { speaker: "You", text: question }]);
    try {
      const [data] = await Promise.all([
        api("/api/assistant/ask", { method: "POST", body: json({ question }) }),
        new Promise(resolve => window.setTimeout(resolve, 1400))
      ]);
      setMessages(history => [...history, { speaker: "CampusSaathi", text: data.reply, ...data }]);
    } catch (error) {
      setMessages(history => [...history, { speaker: "CampusSaathi", text: error.message }]);
      setInput(question);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="wrap page-content saathi">
    <h2>CampusSaathi</h2>
    <div className="two">
      <section className="card">
        <h3>Campus chat</h3><p>Hi, I’m CampusSaathi. Ask about your class, a lost item, a campus report or your rewards.</p>
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          {prompts.map(prompt => <button key={prompt} className="btn s g" disabled={busy}
            onClick={() => ask(prompt)}>{prompt}</button>)}
        </div>
        <div ref={log} className="log" role="log" aria-label="Conversation" aria-live="polite"
          style={{ maxHeight: "23rem", overflowY: "auto" }}>
          {messages.map((message, index) => <div className={message.speaker==="You" ? "bubble mine" : "bubble"} key={index}>
            <strong>{message.speaker}</strong>
            <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{message.text}</p>
            {message.path && message.path !== "/assistant" && <Link to={message.path}>{message.label}</Link>}
          </div>)}
          {busy && <p role="status">CampusSaathi is typing…</p>}
        </div>
        <form onSubmit={event => { event.preventDefault(); ask(input); }}>
          <label htmlFor="campus-question">Your question</label>
          <input id="campus-question" value={input} maxLength={400} placeholder="Ask in English or Hinglish"
            onChange={event => setInput(event.target.value)} />
          <button type="submit" className="btn s" disabled={busy || !input.trim()}>Send</button>
        </form>
      </section>
      <section className="card">
        <h3>My campus points</h3>
        {walletError && <p role="alert">{walletError}</p>}
        {wallet ? <>
          <p aria-live="polite"><strong style={{ fontSize: "2rem" }}>{wallet.total}</strong> points earned</p>
          <h4>Recent rewards</h4>
          {wallet.recent.length === 0 && <p>Your first approved contribution will appear here.</p>}
          {wallet.recent.map(entry => <div className="it" key={entry._id}>
            <div className="row"><strong>{entry.title}</strong><b>+{entry.points}</b></div>
            <small>{entry.kind === "report" ? "Resolved report" : "Item returned"} · {new Date(entry.createdAt).toLocaleDateString()}</small>
          </div>)}
        </> : !walletError && <p>Loading your points…</p>}
        <button className="btn s g" onClick={() => setRevision(value => value + 1)}>Refresh points</button>
      </section>
    </div>
    {user?.role==="Admin" && <FaqEditor/>}
  </div>;
}
