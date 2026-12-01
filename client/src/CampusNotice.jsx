import {useEffect,useState} from "react";
import {io} from "socket.io-client";
import {API_URL,getCampusSlug} from "./lib/api";
import {Link} from "react-router-dom";
export default function CampusNotice({token}) {
 const [notice,setNotice]=useState(null);
 useEffect(()=>{const socket=io(API_URL,{auth:{token,campusSlug:getCampusSlug()}});
 socket.on("reward-updated",()=>setNotice({text:"Your campus points were updated.",path:"/assistant"}));
 socket.on("report-status",row=>setNotice({text:row.reportId+" · "+row.status,path:"/assistant"}));
 return()=>socket.disconnect()},[token]);
 return notice && <div role="status" className="card" style={{position:"fixed",bottom:72,right:18,zIndex:10}}><Link to={notice.path}>{notice.text}</Link> <button onClick={()=>setNotice(null)} aria-label="Dismiss notification">×</button></div>
}
