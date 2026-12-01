import { useState } from "react";
import { api, json } from "./lib/api";

export default function AwardPoints({ kind, sourceId, finders }) {
  const [selected, setSelected] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function approve() {
    setBusy(true);
    setResult("");
    try {
      const data = await api(`/api/assistant/rewards/${kind}/${sourceId}`, {
        method: "POST", body: json({ claimId: selected || undefined })
      });
      setResult(data.message);
      setDone(true);
    } catch (error) {
      setResult(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="it">
    {finders && <label>Verified finder
      <select value={selected} onChange={event => setSelected(event.target.value)} disabled={done}>
        <option value="">Select the person who returned the item</option>
        {finders.map(claim => <option key={claim._id} value={claim._id}>
          {claim.claimedBy?.name} · {claim.claimedBy?.rollNumber || claim.claimedBy?.email}
        </option>)}
      </select>
    </label>}
    <button type="button" className="btn s g" onClick={approve}
      disabled={done || busy || (finders && !selected)}>
      {kind === "report" ? "Approve report reward" : "Confirm handover and award points"}
    </button>
    {result && <p role="status">{result}</p>}
  </div>;
}
