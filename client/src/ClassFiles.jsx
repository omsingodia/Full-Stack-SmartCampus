import {useEffect,useState} from "react";
import {api, API_URL,getToken,getCampusSlug} from "./lib/api";
export default function ClassFiles({id}) {
 const path="/api/classes/"+id+"/files";
 const [files,setFiles]=useState([]),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;api(path).then(rows=>{if(active)setFiles(rows)}).catch(e=>{if(active)setNotice(e.message)});return()=>{active=false}},[path]);
 async function upload(e){e.preventDefault();const form=e.currentTarget;setBusy(true);try{await api(path,{method:"POST",body:new FormData(form)});setFiles(await api(path));form.reset();setNotice("Uploaded.")}catch(e){setNotice(e.message)}finally{setBusy(false)}}
 async function download(f){try{const res=await fetch(API_URL+path+"/"+f._id,{headers:{Authorization:"Bearer "+getToken(),"X-Campus-Slug":getCampusSlug()}});if(!res.ok)throw Error("Download unavailable.");const url=URL.createObjectURL(await res.blob());const link=document.createElement("a");link.href=url;link.download=f.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}catch(e){setNotice(e.message)}}
 return <section className="card"><h3>Class files</h3><form onSubmit={upload}><label>Upload notes or assignments (PDF, up to 5 MB)<input name="file" type="file" required accept=".pdf,application/pdf"/></label><button className="btn s" disabled={busy}>Upload PDF</button></form><p role="status">{notice}</p>{files.map(f=><div className="it" key={f._id}><button className="btn s g" onClick={()=>download(f)}>{f.filename}</button> <small>{Math.ceil(f.bytes/1024)} KB</small></div>)}</section>
}
