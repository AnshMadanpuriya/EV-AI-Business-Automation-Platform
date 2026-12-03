import React, { useEffect, useState } from 'react';
import API from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
export default function Integrations() {
  const { user }=useAuth();
  const [data,setData]=useState(null);const [error,setError]=useState('');const [loading,setLoading]=useState(false);
  const load=async()=>{setLoading(true);setError('');try{setData((await API.get('/integrations/status')).data);}catch(e){setError(e.response?.data?.message||'Cannot read integration status.');}finally{setLoading(false);}};
  useEffect(()=>{load();},[]);
  const count=(items,status)=>items?.find(item=>item._id===status)?.count||0;
  const retry=async()=>{try{await API.post('/integrations/messages/retry');await load();}catch(e){setError(e.response?.data?.message||'Retry could not be queued.');}};
  return <div className="space-y-5"><div className="flex flex-wrap gap-3 items-center justify-between"><h1 className="text-2xl text-white font-bold">Google Sheets sync</h1><button type="button" disabled={loading} onClick={load} className="btn-primary px-4 py-3">Refresh status</button></div>
    {error&&<p role="alert" className="text-amber-300">{error}</p>}
    {data&&<><p className="text-gray-300">{data.sheets.configured?'Google Sheets is configured. The counts below show actual delivery state.':'Google Sheets setup is pending. Saved records remain queued until it is connected.'}</p>
    <div className="grid sm:grid-cols-2 gap-4">{[['Bookings',data.sheets.bookings],['Chat messages',data.sheets.messages]].map(([name,items])=><section key={name} className="card p-5"><h2 className="text-lg text-white mb-4">{name}</h2>{['queued','synced','failed'].map(status=><p key={status} className="flex justify-between text-gray-300 py-2"><span className="capitalize">{status}</span><strong>{count(items,status)}</strong></p>)}</section>)}</div>
    <p className="text-sm text-gray-400">Last successful message sync: {data.sheets.lastMessageSyncedAt?new Date(data.sheets.lastMessageSyncedAt).toLocaleString():'None recorded yet'}</p>
    {['admin','manager','agent'].includes(user?.role)&&<button type="button" onClick={retry} className="btn-primary px-4 py-3">Retry failed messages</button>}</>}
  </div>;
}
