import React, { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';

const STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const CATEGORIES = ['general', 'billing', 'technical', 'account', 'feature_request', 'other'];

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (getToken()) {
      api.me()
        .then((r) => setUser(r.data))
        .catch(() => setToken(null))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  if (loading) return <Center>Loading…</Center>;
  if (!user) return <AuthScreen onAuthed={setUser} />;

  return <Main user={user} onLogout={() => { setToken(null); setUser(null); }} />;
}

function Center({ children }) {
  return <div style={{ padding: 40, textAlign: 'center' }}>{children}</div>;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
function AuthScreen({ onAuthed }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      const payload = mode === 'login' ? { email: form.email, password: form.password } : form;
      const r = mode === 'login' ? await api.login(payload) : await api.register(payload);
      setToken(r.data.token);
      onAuthed(r.data.user);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="auth">
      <h1>Support Ticket System</h1>
      <div className="tabs">
        <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Log in</button>
        <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Register</button>
      </div>
      <form onSubmit={submit}>
        {mode === 'register' && (
          <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        )}
        <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
        {mode === 'register' && <small>Min 8 chars, with uppercase, lowercase and a number.</small>}
        {error && <div className="error">{error}</div>}
        <button type="submit">{mode === 'login' ? 'Log in' : 'Create account'}</button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function Main({ user, onLogout }) {
  const [page, setPage] = useState('tickets');
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(() => {
    api.unreadCount().then((r) => setUnread(r.data.count)).catch(() => {});
  }, []);

  useEffect(() => { refreshUnread(); }, [refreshUnread]);

  return (
    <div className="app">
      <header>
        <h1>Support Tickets</h1>
        <nav>
          <button className={page === 'tickets' ? 'active' : ''} onClick={() => setPage('tickets')}>My Tickets</button>
          {user.role === 'admin' && <button className={page === 'admin' ? 'active' : ''} onClick={() => setPage('admin')}>Admin</button>}
          <button className={page === 'notifications' ? 'active' : ''} onClick={() => setPage('notifications')}>
            Notifications{unread ? ` (${unread})` : ''}
          </button>
          <span className="who">{user.name} · {user.role}</span>
          <button onClick={onLogout}>Log out</button>
        </nav>
      </header>
      <main>
        {page === 'tickets' && <Tickets user={user} />}
        {page === 'admin' && user.role === 'admin' && <Admin onChange={refreshUnread} />}
        {page === 'notifications' && <Notifications onChange={refreshUnread} />}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tickets (user)
// ---------------------------------------------------------------------------
function Tickets({ user }) {
  const [tickets, setTickets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.listTickets({ limit: 50 }).then((r) => setTickets(r.data)).catch((e) => setError(e.message));
  }, []);

  useEffect(() => { load(); }, [load]);

  if (selected) return <TicketDetail id={selected} user={user} onBack={() => { setSelected(null); load(); }} />;

  return (
    <section>
      <div className="row">
        <h2>My Tickets</h2>
        <button onClick={() => setShowNew((v) => !v)}>{showNew ? 'Cancel' : '+ New ticket'}</button>
      </div>
      {error && <div className="error">{error}</div>}
      {showNew && <NewTicket onCreated={() => { setShowNew(false); load(); }} />}
      <TicketTable tickets={tickets} onSelect={setSelected} />
    </section>
  );
}

function NewTicket({ onCreated }) {
  const [form, setForm] = useState({ title: '', description: '', category: 'general', priority: 'medium' });
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setError('');
    try { await api.createTicket(form); onCreated(); }
    catch (err) { setError(err.message); }
  }
  return (
    <form className="card" onSubmit={submit}>
      <h3>Create ticket</h3>
      <input placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} />
      <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
      <div className="row">
        <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      {error && <div className="error">{error}</div>}
      <button type="submit">Create</button>
    </form>
  );
}

function TicketTable({ tickets, onSelect }) {
  if (!tickets.length) return <p className="muted">No tickets yet.</p>;
  return (
    <table>
      <thead><tr><th>Title</th><th>Category</th><th>Priority</th><th>Status</th><th>Comments</th></tr></thead>
      <tbody>
        {tickets.map((t) => (
          <tr key={t.id} onClick={() => onSelect(t.id)} className="clickable">
            <td>{t.title}</td>
            <td>{t.category}</td>
            <td><Badge kind={t.priority}>{t.priority}</Badge></td>
            <td><Badge kind={t.status}>{t.status}</Badge></td>
            <td>{t.commentCount ?? 0}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------------------
// Ticket detail + comments
// ---------------------------------------------------------------------------
function TicketDetail({ id, user, onBack }) {
  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.getTicket(id).then((r) => setTicket(r.data)).catch((e) => setError(e.message));
    api.listComments(id).then((r) => setComments(r.data)).catch(() => {});
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function addComment(e) {
    e.preventDefault();
    try { await api.addComment(id, body); setBody(''); load(); }
    catch (err) { setError(err.message); }
  }

  async function remove() {
    if (!confirm('Delete this ticket?')) return;
    try { await api.deleteTicket(id); onBack(); }
    catch (err) { setError(err.message); }
  }

  if (!ticket) return <Center>Loading…</Center>;

  return (
    <section>
      <button onClick={onBack}>← Back</button>
      <div className="card">
        <h2>{ticket.title}</h2>
        <p>{ticket.description}</p>
        <div className="row">
          <Badge kind={ticket.priority}>{ticket.priority}</Badge>
          <Badge kind={ticket.status}>{ticket.status}</Badge>
          <span className="muted">{ticket.category}</span>
          <span className="muted">by {ticket.createdByName ?? ticket.createdBy}</span>
        </div>
        {(ticket.createdBy === user.id || user.role === 'admin') && (
          <button className="danger" onClick={remove}>Delete ticket</button>
        )}
      </div>

      <h3>Comments</h3>
      <ul className="comments">
        {comments.map((c) => (
          <li key={c.id}><strong>{c.authorName ?? c.authorId}</strong> <span className="muted">({c.authorRole})</span>: {c.body}</li>
        ))}
        {!comments.length && <li className="muted">No comments yet.</li>}
      </ul>
      <form onSubmit={addComment} className="row">
        <input placeholder="Add a comment" value={body} onChange={(e) => setBody(e.target.value)} required />
        <button type="submit">Comment</button>
      </form>
      {error && <div className="error">{error}</div>}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
function Admin({ onChange }) {
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState({ status: '', priority: '' });
  const [error, setError] = useState('');

  const load = useCallback(() => {
    const q = { limit: 100 };
    if (filters.status) q.status = filters.status;
    if (filters.priority) q.priority = filters.priority;
    api.adminListTickets(q).then((r) => setTickets(r.data)).catch((e) => setError(e.message));
    api.adminStats().then((r) => setStats(r.data)).catch(() => {});
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  async function update(id, data) {
    try { await api.adminUpdateTicket(id, data); load(); onChange(); }
    catch (err) { setError(err.message); }
  }

  return (
    <section>
      <h2>Admin dashboard</h2>
      {stats && (
        <div className="stats">
          <div><strong>{stats.total}</strong><span>total</span></div>
          <div><strong>{stats.open}</strong><span>open</span></div>
          <div><strong>{stats.inProgress}</strong><span>in progress</span></div>
          <div><strong>{stats.resolved}</strong><span>resolved</span></div>
          <div><strong>{stats.closed}</strong><span>closed</span></div>
        </div>
      )}
      <div className="row">
        <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value })}>
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      {error && <div className="error">{error}</div>}
      <table>
        <thead><tr><th>Title</th><th>Owner</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {tickets.map((t) => (
            <tr key={t.id}>
              <td>{t.title}</td>
              <td>{t.createdByName ?? t.createdBy}</td>
              <td>
                <select value={t.priority} onChange={(e) => update(t.id, { priority: e.target.value })}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </td>
              <td>
                <select value={t.status} onChange={(e) => update(t.id, { status: e.target.value })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </td>
              <td><Badge kind={t.status}>{t.status}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!tickets.length && <p className="muted">No tickets.</p>}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
function Notifications({ onChange }) {
  const [items, setItems] = useState([]);
  const load = useCallback(() => { api.notifications({ limit: 50 }).then((r) => setItems(r.data)).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);

  async function read(id) { await api.markRead(id); load(); onChange(); }
  async function readAll() { await api.markAllRead(); load(); onChange(); }

  return (
    <section>
      <div className="row"><h2>Notifications</h2><button onClick={readAll}>Mark all read</button></div>
      <ul className="comments">
        {items.map((n) => (
          <li key={n.id} className={n.read ? 'muted' : ''}>
            <strong>{n.title}</strong>: {n.body}
            {!n.read && <button onClick={() => read(n.id)}>mark read</button>}
          </li>
        ))}
        {!items.length && <li className="muted">No notifications.</li>}
      </ul>
    </section>
  );
}

function Badge({ kind, children }) {
  return <span className={`badge badge-${kind}`}>{children}</span>;
}
