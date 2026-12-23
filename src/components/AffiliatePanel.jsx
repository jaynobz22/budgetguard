import { useEffect, useMemo, useRef, useState } from 'react'
import qrcode from '../vendor/qrcode.mjs'
import { MIN_PAYOUT } from '../../affiliates/rules.mjs'
const peso=n=>`₱${Number(n || 0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2})}`
const date=v=>new Date(v).toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'})
async function api(path, options={}) {
  const res=await fetch(path,{...options,cache:'no-store',headers:{'Content-Type':'application/json',authorization:`Bearer ${localStorage.getItem('budgetGuard_token') || ''}`}})
  const data=await res.json().catch(()=>({}))
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}
function Pages({page,hasMore,onPage,busy}) { return <div className="bg-aff-actions"><button className="bg-secondary-button" disabled={busy || page===1} onClick={()=>onPage(page-1)}>Previous page</button><span>Page {page}</span><button className="bg-secondary-button" disabled={busy || !hasMore} onClick={()=>onPage(page+1)}>Next page</button></div> }
function Dialog({title,onClose,children}) {
  const panel=useRef(null)
  useEffect(()=>{
    const previous=document.activeElement, overflow=document.body.style.overflow
    document.body.style.overflow='hidden'; panel.current?.focus()
    const key=e=>{
      if(e.key==='Escape') onClose()
      if(e.key==='Tab') {
        const nodes=[...panel.current.querySelectorAll('button,a[href],input')].filter(n=>!n.disabled)
        if(!nodes.length) return
        if(e.shiftKey && document.activeElement===nodes[0]) {e.preventDefault();nodes[nodes.length-1].focus()}
        else if(!e.shiftKey && document.activeElement===nodes[nodes.length-1]) {e.preventDefault();nodes[0].focus()}
      }
    }
    document.addEventListener('keydown',key)
    return ()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',key);previous?.focus()}
  },[])
  return <div className="bg-pay-backdrop"><section ref={panel} tabIndex={-1} className="bg-pay-dialog bg-payment" role="dialog" aria-modal="true" aria-label={title}><button className="bg-pay-close" aria-label="Close payout" onClick={onClose}>×</button><h2>{title}</h2>{children}</section></div>
}
function ReferralQR({code}) {
  const link=`https://budgetguard.cc/?ref=${encodeURIComponent(code)}`
  const image=useMemo(()=>{const qr=qrcode(0,'M');qr.addData(link);qr.make();return qr.createDataURL(6,24)},[link])
  const [notice,setNotice]=useState('')
  async function share() { try { if(navigator.share) await navigator.share({title:'Try BudgetGuard',text:'Check your shopping total before you pay.',url:link});else {await navigator.clipboard.writeText(link);setNotice('Referral link copied.')} } catch { setNotice('Sharing cancelled or unavailable. You can download the QR instead.') } }
  return <section className="bg-aff-card" aria-label="Your referral QR"><h3>Your personal referral QR</h3><p>Show this to another phone or download and print it. Scanning opens BudgetGuard registration with your referral code.</p><img className="bg-aff-qr" src={image} alt="Your BudgetGuard referral QR" width="300" height="300"/><strong className="bg-aff-code">{code}</strong><div className="bg-aff-actions"><a className="bg-primary-button" href={image} download={`BudgetGuard-${code}.gif`}>Download referral QR</a><button className="bg-secondary-button" onClick={share}>Share referral</button></div><p className="bg-aff-link">{link}</p>{notice&&<p role="status">{notice}</p>}</section>
}
function RequestDialog({available,busy,error,onClose,onSubmit}) {
  const [amount,setAmount]=useState(available.toFixed(2)),[name,setName]=useState(''),[qr,setQR]=useState(''),[fileError,setFileError]=useState('')
  async function upload(e) {
    setFileError('');setQR('')
    const file=e.target.files?.[0];if(!file) return
    if(!['image/png','image/jpeg'].includes(file.type) || file.size>307200) {setFileError('Choose a PNG or JPG QR smaller than 300 KB.');return}
    const reader=new FileReader();reader.onload=()=>setQR(String(reader.result));reader.onerror=()=>setFileError('Could not read this image.');reader.readAsDataURL(file)
  }
  return <Dialog title="Request affiliate payout" onClose={onClose}><p>Available: {peso(available)} · Minimum: {peso(MIN_PAYOUT)}</p><form onSubmit={e=>{e.preventDefault();onSubmit({amount:Number(amount),recipientName:name,qr})}}><label className="bg-field">Payout amount (₱)<input type="number" min={MIN_PAYOUT} max={available} step="0.01" value={amount} required onChange={e=>setAmount(e.target.value)}/></label><label className="bg-field">Recipient account name<input value={name} minLength={2} maxLength={100} required onChange={e=>setName(e.target.value)}/></label><label className="bg-field">Upload your payout QR<input type="file" accept="image/png,image/jpeg" required onChange={upload}/></label>{qr&&<img className="bg-aff-qr" src={qr} alt="Your uploaded payout QR"/>}{fileError&&<p role="alert">{fileError}</p>}{error&&<p role="alert">{error}</p>}<p>Upload a payment QR that accepts transfers, not your referral QR. Check the recipient name and QR. Only you and the administrator can view it.</p><button className="bg-primary-button" disabled={busy || !qr}>{busy?'Submitting…':'Submit payout request'}</button></form><p>Requested earnings are reserved while pending. They become paid only after the administrator sends the transfer and confirms it; rejected requests release the reservation.</p></Dialog>
}
export default function AffiliatePanel({user,onUpgrade}) {
  const [data,setData]=useState(null),[page,setPage]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(false),[notice,setNotice]=useState('')
  async function load(p=page) {setBusy(true);setError('');try{setData(await api(`/api/affiliate?page=${p}`))}catch(e){setError(e.message);setData(null)}finally{setBusy(false)}}
  useEffect(()=>{load(page)},[page,user.id])
  async function request(input) {setBusy(true);setError('');try{await api('/api/affiliate/payouts',{method:'POST',body:JSON.stringify(input)});setOpen(false);setNotice('Payout requested. Wait for the administrator to send and confirm your payment.');await load()}catch(e){setError(e.message)}finally{setBusy(false)}}
  const s=data?.summary
  return <section className="bg-shopping-panel bg-payment" aria-label="Affiliate dashboard"><p className="bg-payment-kicker">SHARE & EARN</p><h2>Affiliate dashboard</h2><p>Every account is automatically an affiliate. Sharing is optional; there is no earning guarantee.</p>{error&&!open&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}<button className="bg-secondary-button" disabled={busy} onClick={()=>load()}>{busy?'Loading…':'Refresh affiliate dashboard'}</button>{data&&<>
    {!data.eligible&&<div className="bg-aff-card"><strong>Your plan is Free.</strong><p>You can share your QR now, but Free earns no commission. Pro accepts active Pro, Premium or SMART AI sponsors; Premium accepts active Premium or SMART AI; SMART AI accepts active SMART AI only. Unqualified sponsors are skipped and missed commissions are not held for later.</p><button className="bg-primary-button" onClick={onUpgrade}>View Pro plans</button></div>}
    <div className="bg-store-stats"><div className="bg-store-main"><span>Available for payout</span><strong>{peso(s.available)}</strong></div><div><span>Total earned</span><strong>{peso(s.earned)}</strong></div><div><span>Pending payout</span><strong>{peso(s.reserved)}</strong></div><div><span>Total paid out</span><strong>{peso(s.paid)}</strong></div><div><span>Direct / second-level referrals</span><strong>{s.direct_count} / {s.second_count}</strong></div></div>
    <button className="bg-primary-button" disabled={busy || s.available<MIN_PAYOUT || !!data.pending} onClick={()=>{setError('');setOpen(true)}}>Request payout</button><p>{data.pending ? `A ${peso(data.pending.amount)} request is pending. You cannot submit another until it is reviewed.` : `Minimum payout is ${peso(MIN_PAYOUT)}.`}</p>
    <p>Current qualification: {user.plan === 'smart_ai' ? 'Pro, Premium and SMART AI commissions' : data.eligiblePremium ? 'Pro and Premium commissions; upgrade to SMART AI for SMART AI commissions' : data.eligible ? 'Pro commissions only; upgrade to active Premium or SMART AI for higher-tier commissions' : 'No new commissions while Free'}.</p>
    <ReferralQR code={s.referral_code}/>
    <section className="bg-aff-card"><h3>Two levels only</h3><p>Approved Pro (₱150/month): ₱10 direct + ₱5 second level. Premium (₱1,500/year): ₱250 direct + ₱50 second level. SMART AI (one-time ₱2,990/year): ₱350 direct + ₱100 second level. Pro accepts active Pro, Premium or SMART AI sponsors; Premium accepts active Premium or SMART AI; SMART AI accepts active SMART AI only. Unqualified sponsors are skipped upward. Only two sponsors are paid per payment; missed commissions are not held. No commission for registration alone.</p><p>Only new registrations can attach a sponsor. An existing account cannot change sponsor. New registrations without a valid referral code are assigned to Julius Dabon (jdabblogger@gmail.com). Existing referral connections are preserved. The scanned code stays on that browser for up to 30 days; another referral QR replaces it before registration. Bank payments are manually verified by the administrator.</p></section>
    <h3>Commission history</h3>{!data.commissions.length?<p>No commissions on this page.</p>:<ul className="bg-payment-history">{data.commissions.map(c=><li key={c.id}><strong>{peso(c.amount)} · Level {c.level} · {c.plan==='smart_ai'?'SMART AI':c.plan==='premium'?'Premium':'Pro'}</strong><p>{date(c.created_at)}</p></li>)}</ul>}
    <h3>Payout history</h3>{!data.payouts.length?<p>No payout requests on this page.</p>:<ul className="bg-payment-history">{data.payouts.map(p=><li key={p.id}><strong>{p.status.toUpperCase()} · {peso(p.amount)}</strong><p>Requested {date(p.created_at)} · {p.recipient_name}</p>{p.reference&&<p>Transfer reference: {p.reference}</p>}{p.review_note&&<p>{p.review_note}</p>}{p.reviewed_at&&<p>Reviewed {date(p.reviewed_at)}</p>}</li>)}</ul>}<Pages page={page} hasMore={data.hasMore} busy={busy} onPage={setPage}/>
  </>}{open&&s&&<RequestDialog available={s.available} busy={busy} error={error} onClose={()=>setOpen(false)} onSubmit={request}/>}</section>
}
export function AffiliateAdmin() {
  const [tab,setTab]=useState('payouts'),[page,setPage]=useState(1),[data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState(null),[verified,setVerified]=useState(false),[reference,setReference]=useState(''),[note,setNote]=useState('')
  const sequence=useRef(0)
  async function load(p=page,t=tab) {const seq=++sequence.current;setBusy(true);setError('');try{const next=await api(`/api/admin/${t==='payouts'?'affiliate-payouts':'affiliates'}?page=${p}`);if(seq===sequence.current)setData(next)}catch(e){if(seq===sequence.current){setError(e.message);setData(null)}}finally{if(seq===sequence.current)setBusy(false)}}
  useEffect(()=>{load(page,tab)},[page,tab])
  async function select(id) {setBusy(true);setError('');try{const d=await api(`/api/admin/affiliate-payouts/${id}`);setSelected(d.payout);setVerified(false);setReference('');setNote('')}catch(e){setError(e.message)}finally{setBusy(false)}}
  async function review(status) {setBusy(true);setError('');try{await api(`/api/admin/affiliate-payouts/${selected.id}`,{method:'PATCH',body:JSON.stringify({status,reference,note,verified})});setSelected(null);await load()}catch(e){setError(e.message)}finally{setBusy(false)}}
  return <section className="bg-shopping-panel bg-payment" aria-label="Affiliate administration"><h2>Affiliate administration</h2><div className="bg-subtabs bg-subtabs-2" role="tablist" aria-label="Affiliate admin sections">{[['payouts','Payout requests'],['affiliates','Active affiliates']].map(([id,label])=><button key={id} role="tab" aria-selected={tab===id} onClick={()=>{setData(null);setPage(1);setTab(id)}}>{label}</button>)}</div><button className="bg-secondary-button" disabled={busy} onClick={()=>load()}>{busy?'Loading…':'Refresh affiliate records'}</button>{error&&!selected&&<p role="alert">{error}</p>}{data && (tab==='payouts' ? data.payouts : data.affiliates) && <>
    {tab==='payouts'?<><p>Open a request to view, scan or download its payout QR. Send the money yourself, verify the recipient and amount, then mark it Paid. Pending requests appear first.</p><ul className="bg-payment-history">{data.payouts.map(p=><li key={p.id}><strong>{p.status.toUpperCase()} · {peso(p.amount)}</strong><p>{p.full_name} · {p.email}</p><p>{date(p.created_at)}</p><button disabled={busy} className="bg-secondary-button" onClick={()=>select(p.id)}>Open payout · {p.recipient_name}</button></li>)}</ul>{!data.payouts.length&&<p>No payout requests on this page.</p>}</>:<><p>Only users who have referred at least one registered account are listed. “Active” here means they have referrals, not necessarily a currently paid subscription.</p><ul className="bg-payment-history">{data.affiliates.map(a=><li key={a.id}><strong>{a.full_name}</strong><p>{a.email}</p><p>Direct: {a.direct_count} · Second level: {a.second_count}</p><p>Earned: {peso(a.earned)} · {a.eligiblePremium?'Qualified for Pro and Premium commissions':a.eligible?'Qualified for Pro commissions only':'No active paid plan'}</p></li>)}</ul>{!data.affiliates.length&&<p>No active affiliates on this page.</p>}</>}
    <Pages page={page} hasMore={data.hasMore} onPage={setPage} busy={busy}/>
  </>}{selected&&<Dialog title="Review affiliate payout" onClose={()=>setSelected(null)}><p><strong>{selected.full_name} · {peso(selected.amount)}</strong></p><p>Account name: {selected.recipient_name}</p><p>Status: {selected.status.toUpperCase()}</p><img className="bg-aff-qr" src={selected.qr} alt="Affiliate payout QR"/><a className="bg-primary-button" href={selected.qr} download={`payout-${selected.id}.${selected.qr.startsWith('data:image/png')?'png':'jpg'}`}>Download payout QR</a><p>Scan with another phone, or download and open it in your payment app. The app does not send money automatically. Verify the recipient in your payment app.</p>{error&&<p role="alert">{error}</p>}{selected.status==='pending'?<><label className="bg-field">Transfer reference<input value={reference} maxLength={100} onChange={e=>setReference(e.target.value)}/></label><label className="bg-field">Review note<input value={note} maxLength={300} onChange={e=>setNote(e.target.value)} placeholder="Required for rejection"/></label><label className="bg-verify"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/>I sent this payment and checked the recipient, amount and bank reference.</label><button className="bg-primary-button" disabled={busy || !verified || reference.trim().length<6} onClick={()=>review('paid')}>Approve as paid</button><button className="bg-secondary-button" disabled={busy || !note.trim()} onClick={()=>review('rejected')}>Reject payout</button></>:<><p>Transfer reference: {selected.reference || '—'}</p><p>{selected.review_note}</p></>}</Dialog>}</section>
}
