import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { Bell, CheckCircle2, ClipboardList, Clock, LayoutDashboard, Lock, LogOut, Plus, Search, Settings, ShieldCheck, Sparkles, TicketCheck, UserCheck, Users } from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, connectNotifications, setToken, type Notification, type Role, type Session, type Ticket, type UserSummary } from './api'
import './index.css'

const stored = (): Session | null => {
  try {
    const s = JSON.parse(localStorage.getItem('smartdesk.session') ?? 'null') as Session | null
    if (!s) return null
    const normalized = { ...s, role: roleLabel(s.role) as Role }
    setToken(normalized.accessToken)
    return normalized
  } catch { return null }
}

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical']
const STATUSES = ['New', 'Open', 'In Progress', 'Waiting for Customer', 'Resolved', 'Closed', 'Reopened']
const SLA_STATUSES = ['On Track', 'At Risk', 'Breached', 'Completed']
const ROLES = ['Customer', 'Agent', 'Admin']

const mapEnum = (list: string[], v: string | number | undefined) => {
  if (v === undefined || v === null) return '—'
  if (typeof v === 'number') return list[v] ?? String(v)
  return v.replaceAll(/([A-Z])/g, ' $1').trim()
}
const priorityLabel = (v: string | number | undefined) => mapEnum(PRIORITIES, v)
const statusLabel = (v: string | number | undefined) => mapEnum(STATUSES, v)
const slaLabel = (v: string | number | undefined) => mapEnum(SLA_STATUSES, v)
const roleLabel = (v: string | number | undefined) => mapEnum(ROLES, v)

const statusIndex = (v: string | number): number => typeof v === 'number' ? v : STATUSES.findIndex(s => s.replaceAll(' ', '') === String(v).replaceAll(' ', ''))
const NEXT_STATUSES: Record<number, number[]> = { 0: [1], 1: [2], 2: [3, 4], 3: [2], 4: [5, 6], 5: [6], 6: [2] }

const tag = (v: string) => `tag ${v.toLowerCase().replaceAll(' ', '-')}`

export default function App() {
  const [session, setSession] = useState<Session | null>(stored)
  useEffect(() => setToken(session?.accessToken), [session])
  const save = (s: Session | null) => {
    const normalized = s ? { ...s, role: roleLabel(s.role) as Role } : null
    setToken(normalized?.accessToken)
    setSession(normalized)
    normalized ? localStorage.setItem('smartdesk.session', JSON.stringify(normalized)) : localStorage.removeItem('smartdesk.session')
  }
  return <BrowserRouter>{session ? <Workspace session={session} logout={() => save(null)} /> : <Login onSuccess={save} />}</BrowserRouter>
}

function Login({ onSuccess }: { onSuccess: (s: Session) => void }) {
  const [register, setRegister] = useState(false), [error, setError] = useState(''), [loading, setLoading] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setLoading(true); setError('')
    const f = new FormData(e.currentTarget)
    try {
      const { data } = await api.post<Session>(
        register ? '/auth/register' : '/auth/login',
        register
          ? { name: f.get('name'), email: f.get('email'), password: f.get('password'), department: f.get('department') }
          : { email: f.get('email'), password: f.get('password') }
      )
      onSuccess(data)
    } catch {
      setError('Unable to authenticate. Check the API and your credentials.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <main className="login">
      <section className="brand-panel">
        <div className="brand"><Sparkles /> SmartDesk</div>
        <h1>Support work,<br /><em>made clearer.</em></h1>
        <p>AI-assisted triage, accountable SLAs, and one calm workspace for IT teams.</p>
        <div className="feature"><CheckCircle2 /> Confidence-aware ticket classification</div>
        <div className="feature"><CheckCircle2 /> Live assignment and SLA updates</div>
      </section>
      <section className="auth-panel">
        <form onSubmit={submit} className="auth-card">
          <p className="eyebrow">WELCOME TO SMARTDESK</p>
          <h2>{register ? 'Create your customer account' : 'Sign in to your workspace'}</h2>
          {register && <label>Name<input required name="name" placeholder="Your name" /></label>}
          <label>Email<input required type="email" name="email" placeholder="you@company.com" /></label>
          {register && <label>Department<input name="department" placeholder="Optional" /></label>}
          <label>Password<input required minLength={12} type="password" name="password" placeholder="••••••••••••" /></label>
          {error && <p className="error">{error}</p>}
          <button disabled={loading}>{loading ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
          <p className="muted">
            {register ? 'Already have an account?' : 'New to SmartDesk?'}
            <button type="button" className="link" onClick={() => setRegister(!register)}>{register ? 'Sign in' : 'Create account'}</button>
          </p>
        </form>
      </section>
    </main>
  )
}

function Workspace({ session, logout }: { session: Session; logout: () => void }) {
  const [notifications, setNotifications] = useState<Notification[]>([])
  useEffect(() => {
    void api.get<Notification[]>('/notifications').then(r => setNotifications(r.data)).catch(() => undefined)
    const c = connectNotifications(session.accessToken, n => setNotifications(x => [n, ...x]))
    return () => { void c.stop() }
  }, [session.accessToken])
  const unread = notifications.filter(n => !n.isRead).length
  const read = async (n: Notification) => {
    if (!n.isRead) {
      await api.put(`/notifications/${n.id}/read`)
      setNotifications(xs => xs.map(x => x.id === n.id ? { ...x, isRead: true } : x))
    }
  }
  return (
    <div className="shell">
      <aside>
        <div className="brand"><Sparkles /> SmartDesk</div>
        <p className="role">{session.role} workspace</p>
        <nav>
          <NavLink to="/dashboard"><LayoutDashboard /> Dashboard</NavLink>
          <NavLink to="/tickets"><ClipboardList /> Tickets</NavLink>
          {session.role !== 'Customer' && <NavLink to="/queue"><TicketCheck /> Team queue</NavLink>}
          {session.role === 'Admin' && <NavLink to="/people"><Users /> People</NavLink>}
          <NavLink to="/settings"><Settings /> Settings</NavLink>
        </nav>
        <button className="logout" onClick={logout}><LogOut /> Sign out</button>
      </aside>
      <div className="page">
        <header>
          <div>
            <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <h1>Good day, {session.name.split(' ')[0]}.</h1>
          </div>
          <div className="header-actions">
            <div className="notification-menu">
              <Bell />
              <span>{unread}</span>
              <div className="notifications">
                {notifications.length ? notifications.slice(0, 6).map(n => (
                  <button key={n.id} className={n.isRead ? '' : 'unread'} onClick={() => void read(n)}>
                    <strong>{n.type}</strong>
                    <small>{n.message}</small>
                  </button>
                )) : <p className="muted">No notifications yet.</p>}
              </div>
            </div>
            <div className="avatar">{session.name[0]}</div>
          </div>
        </header>
        <Routes>
          <Route path="/dashboard" element={<Dashboard role={session.role} />} />
          <Route path="/tickets" element={<Tickets role={session.role} />} />
          <Route path="/tickets/:id" element={<TicketDetail session={session} />} />
          <Route path="/queue" element={<Tickets role={session.role} queue />} />
          {session.role === 'Admin' && <Route path="/people" element={<People />} />}
          <Route path="/settings" element={<SettingsPage session={session} />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </div>
    </div>
  )
}

function Dashboard({ role }: { role: Role }) {
  const [tickets, setTickets] = useState<Ticket[]>([])
  useEffect(() => { void api.get('/tickets?pageSize=100').then(r => setTickets(r.data.items)).catch(() => undefined) }, [])
  const stats = [
    ['Open tickets', tickets.filter(t => !['Resolved', 'Closed'].includes(statusLabel(t.status))).length, 'indigo'],
    ['High priority', tickets.filter(t => ['High', 'Critical'].includes(priorityLabel(t.priority))).length, 'orange'],
    ['AI review needed', tickets.filter(t => t.aiReviewRequired).length, 'violet'],
    ['Resolved', tickets.filter(t => ['Resolved', 'Closed'].includes(statusLabel(t.status))).length, 'green']
  ]
  const chart = PRIORITIES.map(priority => ({ priority, tickets: tickets.filter(t => priorityLabel(t.priority) === priority).length }))
  return (
    <>
      <div className="metrics">
        {stats.map(([name, value, tone]) => (
          <article className={`metric ${tone}`} key={name as string}>
            <p>{name}</p>
            <strong>{value}</strong>
            <small>{role === 'Customer' ? 'Your support activity' : 'Current workload'}</small>
          </article>
        ))}
      </div>
      <section className="dashboard-grid">
        <article className="card">
          <p className="eyebrow">OVERVIEW</p>
          <h2>Tickets by priority</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chart}>
                <XAxis dataKey="priority" axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="tickets" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="card">
          <p className="eyebrow">TRIAGE AUTOMATION</p>
          <h2>AI transparency</h2>
          <p className="muted">{tickets.filter(t => !t.aiReviewRequired && t.aiConfidence).length} tickets were auto-classified. {tickets.filter(t => t.aiReviewRequired).length} need review.</p>
          <div className="ai-note"><Sparkles /> AI aids triage; agents retain the final decision.</div>
        </article>
      </section>
    </>
  )
}

function Tickets({ role, queue = false }: { role: Role; queue?: boolean }) {
  const [tickets, setTickets] = useState<Ticket[]>([]), [search, setSearch] = useState(''), [newTicket, setNewTicket] = useState(false)
  const nav = useNavigate()
  const load = () => void api.get(`/tickets?pageSize=100${search ? `&search=${encodeURIComponent(search)}` : ''}`).then(r => setTickets(r.data.items)).catch(() => setTickets([]))
  useEffect(load, [search])
  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const { data } = await api.post<Ticket>('/tickets', { title: f.get('title'), description: f.get('description'), priority: Number(f.get('priority')) })
    nav(`/tickets/${data.id}`)
  }
  return (
    <section>
      <div className="toolbar">
        <div>
          <p className="eyebrow">{queue ? 'AGENT WORK QUEUE' : 'SERVICE DESK'}</p>
          <h2>{queue ? 'Team queue' : 'Tickets'}</h2>
        </div>
        {role === 'Customer' && <button onClick={() => setNewTicket(true)}><Plus /> New ticket</button>}
      </div>
      <div className="filter"><Search /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tickets" /></div>
      <div className="table-card">
        <table>
          <thead><tr><th>Ticket</th><th>Priority</th><th>Status</th><th>SLA</th><th>AI triage</th><th>Updated</th></tr></thead>
          <tbody>
            {tickets.map(t => (
              <tr key={t.id} onClick={() => nav(`/tickets/${t.id}`)}>
                <td><strong>{t.ticketNumber}</strong><span>{t.title}</span></td>
                <td><span className={tag(priorityLabel(t.priority))}>{priorityLabel(t.priority)}</span></td>
                <td><span className={tag(statusLabel(t.status))}>{statusLabel(t.status)}</span></td>
                <td><span className={tag(slaLabel(t.slaStatus))}>{slaLabel(t.slaStatus)}</span></td>
                <td>{t.aiPredictedCategory ? <span className="ai-inline"><Sparkles /> {t.aiPredictedCategory}{t.aiReviewRequired && ' · Review'}</span> : '—'}</td>
                <td>{new Date(t.updatedAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!tickets.length && <p className="empty">No tickets match this view.</p>}
      </div>
      {newTicket && (
        <Modal title="Create support ticket" close={() => setNewTicket(false)}>
          <form onSubmit={create} className="stack">
            <label>Title<input required name="title" placeholder="Briefly describe the issue" /></label>
            <label>Description<textarea required name="description" placeholder="Impact, error messages, and relevant details." /></label>
            <label>Priority<select name="priority" defaultValue="1"><option value="0">Low</option><option value="1">Medium</option><option value="2">High</option><option value="3">Critical</option></select></label>
            <button>Create ticket</button>
          </form>
        </Modal>
      )}
    </section>
  )
}

function TicketDetail({ session }: { session: Session }) {
  const { id } = useParams()
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [comment, setComment] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [agents, setAgents] = useState<UserSummary[]>([])
  const [selectedAgent, setSelectedAgent] = useState('')
  const [actionError, setActionError] = useState('')

  const load = () => void api.get<Ticket>(`/tickets/${id}`).then(r => {
    setTicket(r.data)
    setSelectedAgent(r.data.assignedAgentId ?? '')
  })
  useEffect(load, [id])

  useEffect(() => {
    if (session.role !== 'Customer') {
      void api.get<UserSummary[]>('/users').then(r => {
        setAgents(r.data.filter(u => roleLabel(u.role) === 'Agent' && u.isActive))
      }).catch(() => undefined)
    }
  }, [session.role])

  if (!ticket) return <p className="muted">Loading ticket…</p>

  const currentIdx = statusIndex(ticket.status)
  const validNext = NEXT_STATUSES[currentIdx] ?? []
  const canWork = session.role === 'Admin' || (session.role === 'Agent' && ticket.assignedAgentId === session.userId)
  const canClaim = session.role === 'Agent' && !ticket.assignedAgentId

  const add = async (e: FormEvent) => {
    e.preventDefault(); setActionError('')
    try {
      await api.post(`/tickets/${id}/comments`, { content: comment, isInternal })
      setComment(''); setIsInternal(false); load()
    } catch { setActionError('Could not post comment.') }
  }

  const claim = async () => {
    setActionError('')
    try { await api.put(`/tickets/${id}/assign`, { agentId: session.userId }); load() }
    catch { setActionError('Unable to claim ticket.') }
  }

  const assignAgent = async (e: FormEvent) => {
    e.preventDefault(); if (!selectedAgent) return; setActionError('')
    try { await api.put(`/tickets/${id}/assign`, { agentId: selectedAgent }); load() }
    catch { setActionError('Unable to assign agent.') }
  }

  const changeStatus = async (status: number) => {
    setActionError('')
    try { await api.put(`/tickets/${id}/status`, { status }); load() }
    catch { setActionError('Status transition failed.') }
  }

  const assignedName = agents.find(a => a.id === ticket.assignedAgentId)?.name ?? (ticket.assignedAgentId ? 'Assigned' : 'Unassigned')

  return (
    <section className="detail">
      <div className="detail-main">
        <p className="eyebrow">{ticket.ticketNumber}</p>
        <h2>{ticket.title}</h2>
        <p className="description">{ticket.description}</p>
        <article className="card">
          <h3>Conversation</h3>
          {ticket.comments?.map(c => (
            <div className={`comment ${c.isInternal ? 'internal-comment' : ''}`} key={c.id}>
              <div className="avatar small">{c.isInternal ? <Lock size={13} /> : 'U'}</div>
              <div>
                <strong>{c.isInternal ? 'Internal note (Team only)' : 'Support update'}</strong>
                <small>{new Date(c.createdAt).toLocaleString()}</small>
                <p>{c.content}</p>
              </div>
            </div>
          ))}
          {statusLabel(ticket.status) !== 'Closed' && (session.role !== 'Agent' || canWork) && (
            <form onSubmit={add} className="comment-form">
              <textarea value={comment} onChange={e => setComment(e.target.value)} required placeholder="Write a reply…" />
              <div className="comment-actions">
                {session.role !== 'Customer' && (
                  <label className="checkbox-label">
                    <input type="checkbox" checked={isInternal} onChange={e => setIsInternal(e.target.checked)} />
                    Internal note
                  </label>
                )}
                <button>Send reply</button>
              </div>
            </form>
          )}
        </article>
        <article className="card">
          <h3>Activity timeline</h3>
          {ticket.history?.map(h => (
            <div className="timeline" key={h.id}>
              <span />
              <div>
                <strong>{h.action.replaceAll(/([A-Z])/g, ' $1')}{h.newValue ? `: ${h.newValue}` : ''}</strong>
                <small>{new Date(h.timestamp).toLocaleString()}</small>
              </div>
            </div>
          ))}
        </article>
      </div>
      <aside className="detail-side">
        <article className="card">
          <p className="eyebrow">TICKET DETAILS</p>
          <Detail label="Status" value={statusLabel(ticket.status)} />
          <Detail label="Priority" value={priorityLabel(ticket.priority)} />
          <Detail label="Assignee" value={assignedName} />
          <Detail label="Created" value={new Date(ticket.createdAt).toLocaleString()} />
        </article>

        <article className="card">
          <p className="eyebrow"><Clock size={12} /> SLA TRACKING</p>
          <Detail label="SLA Status" value={slaLabel(ticket.slaStatus)} />
          <Detail label="First response due" value={ticket.firstResponseDueAt ? new Date(ticket.firstResponseDueAt).toLocaleString() : '—'} />
          <Detail label="Resolution due" value={ticket.dueAt ? new Date(ticket.dueAt).toLocaleString() : '—'} />
        </article>

        {session.role !== 'Customer' && (
          <article className="card">
            <p className="eyebrow"><UserCheck size={12} /> WORKFLOW ACTIONS</p>
            {actionError && <p className="error">{actionError}</p>}
            {canClaim && <button className="full-btn" onClick={() => void claim()}>Claim ticket</button>}
            {session.role === 'Admin' && (
              <form onSubmit={assignAgent} className="assign-form">
                <select value={selectedAgent} onChange={e => setSelectedAgent(e.target.value)}>
                  <option value="">Select agent…</option>
                  {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <button disabled={!selectedAgent}>Assign</button>
              </form>
            )}
            {canWork && validNext.length > 0 && (
              <div className="status-actions">
                <span className="muted">Move status to:</span>
                <div className="status-btns">
                  {validNext.map(s => (
                    <button key={s} type="button" className="secondary-btn" onClick={() => void changeStatus(s)}>
                      {STATUSES[s]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </article>
        )}

        <article className="card ai-card">
          <p className="eyebrow"><Sparkles /> AI CLASSIFICATION</p>
          <Detail label="Category" value={ticket.aiPredictedCategory ?? 'Not classified'} />
          <Detail label="Priority" value={priorityLabel(ticket.aiPredictedPriority)} />
          <Detail label="Confidence" value={ticket.aiConfidence ? `${Math.round(ticket.aiConfidence * 100)}%` : '—'} />
          {ticket.aiReviewRequired && <p className="review">Agent review required before relying on this prediction.</p>}
        </article>
      </aside>
    </section>
  )
}

function People() {
  const [users, setUsers] = useState<UserSummary[]>([])
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  const load = () => void api.get<UserSummary[]>('/users').then(r => setUsers(r.data)).catch(() => undefined)
  useEffect(() => { load() }, [])

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setError('')
    const f = new FormData(e.currentTarget)
    try {
      await api.post('/users', {
        name: f.get('name'),
        email: f.get('email'),
        password: f.get('password'),
        role: Number(f.get('role')),
        department: f.get('department') || null
      })
      setOpen(false); load()
    } catch {
      setError('Could not create user. Ensure email is unique and password is at least 12 characters.')
    }
  }

  return (
    <section>
      <div className="toolbar">
        <div>
          <p className="eyebrow">ADMINISTRATION</p>
          <h2>People & roles</h2>
        </div>
        <button onClick={() => setOpen(true)}><Plus /> Add team member</button>
      </div>
      <div className="table-card">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th></tr></thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id}>
                <td><strong>{u.name}</strong></td>
                <td>{u.email}</td>
                <td><span className={tag(roleLabel(u.role))}>{roleLabel(u.role)}</span></td>
                <td>{u.department ?? '—'}</td>
                <td><span className={tag(u.isActive ? 'Resolved' : 'Closed')}>{u.isActive ? 'Active' : 'Inactive'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <Modal title="Add team member" close={() => setOpen(false)}>
          <form onSubmit={create} className="stack">
            <label>Name<input required name="name" placeholder="Full name" /></label>
            <label>Email<input required type="email" name="email" placeholder="agent@smartdesk.local" /></label>
            <label>Role<select name="role" defaultValue="1"><option value="1">Agent</option><option value="2">Admin</option><option value="0">Customer</option></select></label>
            <label>Department<input name="department" placeholder="IT Support" /></label>
            <label>Password<input required minLength={12} type="password" name="password" placeholder="At least 12 characters" /></label>
            {error && <p className="error">{error}</p>}
            <button>Create user</button>
          </form>
        </Modal>
      )}
    </section>
  )
}

function SettingsPage({ session }: { session: Session }) {
  const [info, setInfo] = useState<{ name: string; version: string; environment: string } | null>(null)
  useEffect(() => { void api.get('/system/info').then(r => setInfo(r.data)).catch(() => undefined) }, [])
  return (
    <section className="dashboard-grid">
      <article className="card">
        <p className="eyebrow">ACCOUNT</p>
        <h2>Your profile</h2>
        <Detail label="Name" value={session.name} />
        <Detail label="Email" value={session.email} />
        <Detail label="Role" value={session.role} />
        <Detail label="Session expires" value={new Date(session.expiresAt).toLocaleString()} />
      </article>
      <article className="card">
        <p className="eyebrow"><ShieldCheck size={12} /> SYSTEM</p>
        <h2>Workspace status</h2>
        <Detail label="Service" value={info?.name ?? 'SmartDesk API'} />
        <Detail label="Version" value={info?.version ?? '1.0.0'} />
        <Detail label="Environment" value={info?.environment ?? 'Development'} />
      </article>
    </section>
  )
}

const Detail = ({ label: name, value }: { label: string; value: string }) => <div className="detail-row"><span>{name}</span><strong>{value}</strong></div>
const Modal = ({ title, close, children }: { title: string; close: () => void; children: ReactNode }) => <div className="modal-backdrop"><article className="modal"><button className="close" onClick={close}>×</button><h2>{title}</h2>{children}</article></div>
