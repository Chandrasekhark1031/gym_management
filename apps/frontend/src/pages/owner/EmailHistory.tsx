import { useCallback, useEffect, useState } from 'react';
import { Mail, RefreshCw, CalendarDays } from 'lucide-react';
import api from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';

type Entry = { id: string; recipient: string; type: string; subject: string; status: string; createdAt: string; errorCode?: string };
const typeLabels: Record<string,string> = { WELCOME:'Welcome email', EXPIRY_REMINDER:'Membership reminder', PAYMENT_RECEIPT:'Payment receipt', PASSWORD_RESET:'Password reset' };
const statusLabels: Record<string,string> = { ACCEPTED:'Accepted by Brevo', FAILED:'Failed', PROCESSING:'Processing', SKIPPED:'Not configured' };
const statusStyles: Record<string,string> = { ACCEPTED:'bg-green-100 text-green-800', FAILED:'bg-red-100 text-red-800', PROCESSING:'bg-amber-100 text-amber-800', SKIPPED:'bg-gray-100 text-gray-600' };
export default function EmailHistory() {
  const [emails,setEmails]=useState<Entry[]>([]);
  const [configured,setConfigured]=useState(false);
  const [loading,setLoading]=useState(true);
  const [running,setRunning]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [filter,setFilter]=useState('ALL');
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try{const {data}=await api.get('/emails/history');setEmails(data.emails);setConfigured(data.configured);}
    catch{setError('Unable to load email history. Please try again.');}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  async function runReminders(){
    setRunning(true);setError('');setMessage('');
    try{
      const {data}=await api.post('/emails/reminders',{}, {timeout:90000});
      const r=data.result;
      setMessage(r.selected===0?'No membership reminders are due today.':r.accepted+' accepted by Brevo, '+r.failed+' failed, '+r.skipped+' skipped. Refresh history for the latest status.');
      await load();
    }catch(err:any){setError(err.response?.data?.message||'Unable to run reminders. Refresh history before trying again.');}
    finally{setRunning(false);}
  }
  const filtered=emails.filter(e=>filter==='ALL'||e.type===filter);
  return <div>
    <PageHeader title="Email history" description="Track welcome emails, payment receipts, membership reminders and password reset requests." actions={<Button onClick={()=>void load()} disabled={loading||running}><RefreshCw size={16}/>Refresh</Button>}/>
    {!loading&&!configured&&!error&&<div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status"><strong>Brevo is not configured.</strong> Ask the FitBro administrator to configure the verified sender and server API key. Memberships and payments continue to work.</div>}
    <div className="mb-5 rounded-2xl border border-[#e3e8dd] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h2 className="flex items-center gap-2 font-semibold text-[#174b40]"><CalendarDays size={19}/> Membership expiry reminders</h2><p className="mt-2 text-sm text-gray-600">Checks active memberships expiring in 7, 3 or 1 days. Previously processed reminders are not repeated. Automatic checks require the server scheduler.</p></div>
        <Button onClick={()=>void runReminders()} loading={running} disabled={!configured||loading}>Run due reminders</Button>
      </div>
    </div>
    {error&&<p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {message&&<p role="status" className="mb-4 rounded-xl bg-green-50 p-3 text-sm text-green-900">{message}</p>}
    <div className="overflow-hidden rounded-2xl border border-[#e3e8dd] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e3e8dd] p-4">
        <h2 className="flex items-center gap-2 font-semibold"><Mail size={18}/> Recent emails <span className="text-sm font-normal text-gray-500">({filtered.length})</span></h2>
        <label className="flex items-center gap-2 text-sm text-gray-600">Type <select className="rounded-lg border border-gray-300 bg-white p-2 text-gray-900" value={filter} onChange={e=>setFilter(e.target.value)}><option value="ALL">All types</option>{Object.entries(typeLabels).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
      </div>
      {loading?<p className="p-6 text-gray-600" role="status">Loading email history…</p>:!filtered.length?<p className="p-6 text-gray-600">No emails to display.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-[#f6f8f5] text-gray-600"><tr>{['Email','Recipient','Status','Date'].map(v=><th scope="col" key={v} className="p-4 font-semibold">{v}</th>)}</tr></thead><tbody>{filtered.map(e=><tr key={e.id} className="border-t border-[#e3e8dd]"><td className="p-4"><strong>{typeLabels[e.type]||e.type}</strong><div className="mt-1 text-gray-500">{e.subject}</div></td><td className="break-all p-4">{e.recipient}</td><td className="p-4"><span className={'inline-block rounded-full px-3 py-1 text-xs font-semibold '+(statusStyles[e.status]||'bg-gray-100 text-gray-600')}>{statusLabels[e.status]||e.status}</span>{e.errorCode&&<div className="mt-1 text-xs text-gray-500">{e.errorCode}</div>}</td><td className="p-4 whitespace-nowrap">{new Date(e.createdAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})}</td></tr>)}</tbody></table></div>}
      <p className="border-t border-[#e3e8dd] px-4 py-3 text-xs text-gray-500">Latest 100 events for your gym. Accepted means the email provider received the request, not that the recipient opened or received it.</p>
    </div>
  </div>;
}
