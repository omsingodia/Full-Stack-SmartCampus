import { useEffect, useState } from "react";
import { api, json } from "./lib/api";
import { Link } from "react-router-dom";
export default function FaqEditor() {
  const [rows, setRows] = useState([]);
  const [awards, setAwards] = useState([]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [notice, setNotice] = useState("");
  const load = () => api("/api/assistant/faqs").then(setRows);
  useEffect(() => { load().catch(e => setNotice(e.message)); }, []);
  useEffect(() => { api("/api/assistant/approvals").then(setAwards).catch(e=>setNotice(e.message)); }, []);
  async function publish(e) {
    e.preventDefault();
    try {
      await api("/api/assistant/faqs", { method:"POST", body:json({question,answer}) });
      await load(); setQuestion(""); setAnswer(""); setNotice("Published to this campus.");
    } catch (error) { setNotice(error.message); }
  }
  return <section className="card"><h3>Campus administration</h3>
    <p><Link to="/reports">Review resolved reports</Link> · <Link to="/lost-found">Verify item handovers</Link></p>
    <h4>Recent approvals</h4>
    {awards.length===0 && <p>No approvals to show.</p>}
    {awards.map(a=><p key={a._id}><b>{a.beneficiary?.name || "Campus member"}</b> · {a.title} · +{a.points} points</p>)}
    <h4>University FAQ editor</h4>
    <form onSubmit={publish}><label>Student question<input required maxLength={200} value={question} onChange={e=>setQuestion(e.target.value)}/></label>
    <label>Approved answer<textarea required maxLength={1600} value={answer} onChange={e=>setAnswer(e.target.value)}/></label>
    <button className="btn">Publish answer</button></form><p role="status">{notice}</p>
    {rows.map(f=><button key={f._id} className="btn s g" onClick={()=>{setQuestion(f.question);setAnswer(f.answer)}}>{f.question}</button>)}</section>;
}
