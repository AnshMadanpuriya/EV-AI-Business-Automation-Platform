import React, { useEffect, useState } from 'react';
import API from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

export default function Staff() {
  const { user } = useAuth();
  const [staff,setStaff] = useState([]);
  const [form,setForm] = useState({name:'',email:'',password:'',role:'agent'});
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const refresh = () => API.get('/auth/users').then(({data}) => setStaff(data.users)).catch(() => setMessage('Unable to load staff.'));
  useEffect(() => { if (user?.role === 'admin') refresh(); }, [user?.role]);
  if (user?.role !== 'admin') return <p className="text-gray-300">Only dealership owners can manage staff.</p>;
  const submit = async e => {
    e.preventDefault(); setBusy(true); setMessage('');
    try { await API.post('/auth/users',form);setForm({name:'',email:'',password:'',role:'agent'});setMessage('Staff account created.');await refresh(); }
    catch (err) { setMessage(err.response?.data?.message || 'Could not create account.'); }
    finally { setBusy(false); }
  };
  return <div className="space-y-5">
    <div><h1 className="font-display text-2xl font-bold text-white">Dealership staff</h1><p className="text-gray-500 text-sm">Manage access to your dealership CRM · {user.company}</p></div>
    <form onSubmit={submit} className="card p-5 space-y-4"><h2 className="font-semibold text-white">Create staff account</h2>
      <div className="grid sm:grid-cols-2 gap-3">{['name','email','password'].map(field => <label className="text-sm capitalize text-gray-300" key={field}>{field}<input className="input-field mt-1" value={form[field]} type={field==='name'?'text':field} required minLength={field==='password'?12:3} onChange={e=>setForm(p=>({...p,[field]:e.target.value}))}/></label>)}
      <label className="text-sm text-gray-300">Role<select className="input-field mt-1" value={form.role} onChange={e=>setForm(p=>({...p,role:e.target.value}))}><option value="agent">Agent — manage leads</option><option value="viewer">Viewer — read only</option></select></label></div>
      <button disabled={busy} className="btn-primary px-4 py-2">{busy?'Creating…':'Create account'}</button>{message&&<p role="status" className="text-sm text-gray-300">{message}</p>}
    </form>
    <div className="card p-5"><h2 className="font-semibold text-white mb-3">Current staff</h2>{staff.map(m=><div key={m._id} className="flex justify-between border-b border-ev-border py-3"><div><div className="text-white">{m.name}</div><div className="text-xs text-gray-400">{m.email}</div></div><span className="text-sm text-gray-300">{m.role}</span></div>)}</div>
  </div>;
}
