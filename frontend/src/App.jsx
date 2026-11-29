import React, { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import { Icon } from './components/Icons.jsx';
import { Button, Card, Badge, Field, Spinner, EmptyState, Avatar } from './components/ui.jsx';
import { useToast } from './components/Toast.jsx';

const STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const CATEGORIES = ['general', 'billing', 'technical', 'account', 'feature_request', 'other'];

const STATUS_LABEL = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' };

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------
export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem('sts_theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sts_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (getToken()) {
      api.me().then((r) => setUser(r.data)).catch(() => setToken(null)).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  if (loading) return <div className="app-loading"><Spinner label="Loading…" /></div>;
  if (!user) return <AuthScreen onAuthed={setUser} theme={theme} onToggleTheme={toggleTheme} />;

  return (
    <Layout user={user} theme={theme} onToggleTheme={toggleTheme} onLogout={() => { setToken(null); setUser(null); }}>
      <Main user={user} />
    </Layout>
  );
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
function Layout({ user, theme, onToggleTheme, onLogout, children }) {
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><Icon.Ticket size={20} /></span>
          <div className="brand-text">
            <strong>Support</strong>
            <span>Ticket System</span>
          </div>
        </div>
        <div className="topbar-right">
          <button className="icon-btn" onClick={onToggleTheme} title="Toggle theme" aria-label="Toggle theme">
            {theme === 'dark' ? <Icon.Sun size={18} /> : <Icon.Moon size={18} />}
          </button>
          <div className="user-chip">
            <Avatar name={user.name} />
            <div className="user-meta"><strong>{user.name}</strong><span className="muted">{user.role}</span></div>
          </div>
          <button className="icon-btn" onClick={onLogout} title="Log out" aria-label="Log out"><Icon.Logout size={18} /></button>
        </div>
      </header>
      <div className="shell">{children}</div>
    </div>
  );
}

// Main renders nav + page
function Main({ user }) {
  const [page, setPage] = useState('tickets');
  const [unread, setUnread] = useState(0);
  const toast = useToast();

  const refreshUnread = useCallback(() => {
    api.unreadCount().then((r) => setUnread(r.data.count)).catch(() => {});
  }, []);
  useEffect(() => { refreshUnread(); }, [refreshUnread]);

  // expose nav inside Layout's nav slot via portal-free approach: render our own nav bar
  return (
    <div className="main-wrap">
      <nav className="tabbar" role="tablist">
        <Tab active={page === 'tickets'} onClick={() => setPage('tickets')} icon={<Icon.Ticket size={16} />}>My Tickets</Tab>
        {user.role === 'admin' && (
          <Tab active={page === 'admin'} onClick={() => setPage('admin')} icon={<Icon.Grid size={16} />}>Admin</Tab>
        )}
        <Tab active={page === 'notifications'} onClick={() => setPage('notifications')} icon={<Icon.Bell size={16} />}>
          Notifications {unread > 0 && <span className="count-pill">{unread}</span>}
        </Tab>
      </nav>

      <main className="content">
        {page === 'tickets' && <TicketsView user={user} toast={toast} />}
        {page === 'admin' && user.role === 'admin' && <AdminView toast={toast} onChange={refreshUnread} />}
        {page === 'notifications' && <NotificationsView toast={toast} onChange={refreshUnread} />}
      </main>
    </div>
  );
}

function Tab({ active, onClick, icon, children }) {
  return <button role="tab" aria-selected={active} className={`tab ${active ? 'active' : ''}`} onClick={onClick}>{icon}<span>{children}</span></button>;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
function AuthScreen({ onAuthed, theme, onToggleTheme }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function submit(e) {
    e.preventDefault(); setError(''); setFields({}); setBusy(true);
    try {
      const payload = mode === 'login' ? { email: form.email, password: form.password } : form;
      const r = mode === 'login' ? await api.login(payload) : await api.register(payload);
      setToken(r.data.token);
      onAuthed(r.data.user);
      toast.success(mode === 'login' ? 'Welcome back!' : 'Account created');
    } catch (err) { setError(err.message); setFields(err.fields || {}); }
    finally { setBusy(false); }
  }

  return (
    <div className="auth-page">
      <div className="auth-top">
        <button className="icon-btn" onClick={onToggleTheme} aria-label="Toggle theme">{theme === 'dark' ? <Icon.Sun size={18} /> : <Icon.Moon size={18} />}</button>
      </div>
      <Card className="auth-card">
        <div className="auth-head">
          <span className="brand-mark lg"><Icon.Spark size={24} /></span>
          <h1>Support Tickets</h1>
          <p className="muted">Raise issues, track progress, and get help fast.</p>
        </div>
        <div className="seg" role="tablist">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Log in</button>
          <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Sign up</button>
        </div>
        <form onSubmit={submit} className="form">
          {mode === 'register' && (
            <Field label="Name" error={fields.name}>
              <div className="input-wrap"><Icon.User size={16} className="input-icon" /><input placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            </Field>
          )}
          <Field label="Email" error={fields.email}>
            <div className="input-wrap"><Icon.Mail size={16} className="input-icon" /><input type="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
          </Field>
          <Field label="Password" error={fields.password} hint={mode === 'register' ? 'Min 8 chars, with uppercase, lowercase & a number.' : undefined}>
            <div className="input-wrap"><Icon.Lock size={16} className="input-icon" /><input type="password" placeholder="••••••••" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={mode === 'register' ? 8 : 1} /></div>
          </Field>
          {error && <div className="alert alert-error">{error}</div>}
          <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</Button>
        </form>
      </Card>
      <p className="auth-foot muted">Demo admin: admin@example.com / Admin@12345</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tickets list
// ---------------------------------------------------------------------------
function TicketsView({ user, toast }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    api.listTickets({ limit: 100 }).then((r) => setTickets(r.data)).catch((e) => toast.error(e.message)).finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  if (selected) return <TicketDetail id={selected} user={user} toast={toast} onBack={() => { setSelected(null); load(); }} />;

  const filtered = tickets.filter((t) =>
    (!statusFilter || t.status === statusFilter) &&
    (!search || `${t.title} ${t.description} ${t.category}`.toLowerCase().includes(search.toLowerCase())));

  return (
    <section className="page">
      <div className="page-head">
        <div><h1>My Tickets</h1><p className="muted">{tickets.length} total · track status & replies</p></div>
        <Button variant="primary" icon={<Icon.Plus size={16} />} onClick={() => setShowNew((v) => !v)}>{showNew ? 'Close' : 'New ticket'}</Button>
      </div>

      {showNew && <NewTicket toast={toast} onCreated={() => { setShowNew(false); load(); }} />}

      <Card className="toolbar-card">
        <div className="input-wrap grow"><Icon.Search size={16} className="input-icon" /><input placeholder="Search title, description, category…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </Card>

      {loading ? <Spinner /> : filtered.length ? (
        <div className="ticket-grid">
          {filtered.map((t) => (
            <button key={t.id} className="ticket-card" onClick={() => setSelected(t.id)}>
              <div className="ticket-card-top">
                <Badge kind={t.priority}>{t.priority}</Badge>
                <span className={`status-dot status-${t.status}`} />
              </div>
              <h3>{t.title}</h3>
              <p className="muted clamp">{t.description}</p>
              <div className="ticket-card-meta">
                <span className="muted">{t.category}</span>
                <span className="muted">{t.commentCount ?? 0} comments</span>
                <Badge kind={t.status}>{STATUS_LABEL[t.status]}</Badge>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState icon={<Icon.Ticket size={28} />} title="No tickets here" message={search || statusFilter ? 'Try adjusting your filters.' : 'Raise your first support ticket.'} action={!search && !statusFilter && <Button variant="primary" icon={<Icon.Plus size={16} />} onClick={() => setShowNew(true)}>New ticket</Button>} />
      )}
    </section>
  );
}

function NewTicket({ toast, onCreated }) {
  const [form, setForm] = useState({ title: '', description: '', category: 'general', priority: 'medium' });
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setFields({}); setBusy(true);
    try { await api.createTicket(form); toast.success('Ticket created'); onCreated(); }
    catch (err) { toast.error(err.message); setFields(err.fields || {}); }
    finally { setBusy(false); }
  }
  return (
    <Card className="form-card">
      <h3>Create ticket</h3>
      <form onSubmit={submit} className="form">
        <Field label="Title" error={fields.title}><input placeholder="Short summary" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} /></Field>
        <Field label="Description" error={fields.description}><textarea placeholder="What's happening? Include steps to reproduce." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required /></Field>
        <div className="two-col">
          <Field label="Category"><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <Field label="Priority"><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select></Field>
        </div>
        <div className="form-actions"><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Creating…' : 'Create ticket'}</Button></div>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Ticket detail
// ---------------------------------------------------------------------------
function TicketDetail({ id, user, toast, onBack }) {
  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    api.getTicket(id).then((r) => setTicket(r.data)).catch((e) => toast.error(e.message)).finally(() => setLoading(false));
    api.listComments(id).then((r) => setComments(r.data)).catch(() => {});
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  async function addComment(e) {
    e.preventDefault();
    try { await api.addComment(id, body); setBody(''); toast.success('Comment added'); load(); }
    catch (err) { toast.error(err.message); }
  }
  async function remove() {
    if (!window.confirm('Delete this ticket?')) return;
    try { await api.deleteTicket(id); toast.success('Ticket deleted'); onBack(); }
    catch (err) { toast.error(err.message); }
  }

  if (loading) return <Spinner />;
  if (!ticket) return <EmptyState title="Ticket not found" />;
  const canManage = ticket.createdBy === user.id || user.role === 'admin';

  return (
    <section className="page">
      <button className="btn btn-ghost btn-sm" onClick={onBack}><Icon.Back size={16} /> Back</button>
      <Card className="detail-card">
        <div className="detail-head">
          <div>
            <div className="row gap-sm wrap"><Badge kind={ticket.priority}>{ticket.priority}</Badge><Badge kind={ticket.status}>{STATUS_LABEL[ticket.status]}</Badge><span className="tag">{ticket.category}</span></div>
            <h1>{ticket.title}</h1>
            <p className="muted">Opened by {ticket.createdByName ?? ticket.createdBy} · {new Date(ticket.createdAt).toLocaleString()}</p>
          </div>
          {canManage && <Button variant="danger" size="sm" icon={<Icon.Trash size={15} />} onClick={remove}>Delete</Button>}
        </div>
        <p className="detail-body">{ticket.description}</p>
      </Card>

      <Card className="comments-card">
        <h3>Conversation <span className="count-pill">{comments.length}</span></h3>
        <div className="comments">
          {comments.length ? comments.map((c) => (
            <div key={c.id} className={`comment ${c.authorRole === 'admin' ? 'comment-admin' : ''}`}>
              <Avatar name={c.authorName ?? c.authorRole} />
              <div className="comment-body">
                <div className="comment-head"><strong>{c.authorName ?? c.authorId}</strong>{c.authorRole === 'admin' && <span className="role-pill">admin</span>}<span className="muted">{new Date(c.createdAt).toLocaleString()}</span></div>
                <p>{c.body}</p>
              </div>
            </div>
          )) : <p className="muted">No comments yet. Start the conversation.</p>}
        </div>
        <form onSubmit={addComment} className="comment-form">
          <div className="input-wrap grow"><input placeholder="Write a comment…" value={body} onChange={(e) => setBody(e.target.value)} required /></div>
          <Button type="submit" variant="primary" icon={<Icon.Send size={15} />}>Comment</Button>
        </form>
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
const SORT_FIELDS = ['createdAt', 'updatedAt', 'priority', 'status', 'title'];
const DEFAULT_FILTERS = { status: '', priority: '', search: '', category: '', sortBy: 'createdAt', sortOrder: 'desc' };

function AdminView({ toast, onChange }) {
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const load = useCallback(() => {
    setLoading(true);
    const q = { limit: 100, sortBy: filters.sortBy, sortOrder: filters.sortOrder };
    if (filters.status) q.status = filters.status;
    if (filters.priority) q.priority = filters.priority;
    if (filters.category) q.category = filters.category;
    if (filters.search) q.search = filters.search;
    api.adminListTickets(q).then((r) => { setTickets(r.data); setTotal(r.pagination?.total ?? r.data.length); })
      .catch((e) => toast.error(e.message)).finally(() => setLoading(false));
    api.adminStats().then((r) => setStats(r.data)).catch(() => {});
  }, [filters, toast]);

  useEffect(() => { load(); }, [load]);

  async function update(id, data) {
    try { await api.adminUpdateTicket(id, data); toast.success('Ticket updated'); load(); onChange(); }
    catch (err) { toast.error(err.message); }
  }

  const set = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const hasFilters = filters.status || filters.priority || filters.category || filters.search;
  const clearFilters = () => setFilters({ ...DEFAULT_FILTERS });

  return (
    <section className="page">
      <div className="page-head"><div><h1>Admin dashboard</h1><p className="muted">Manage every ticket across all users.</p></div></div>

      {stats && (
        <div className="stats-grid">
          <StatCard label="Total" value={stats.total} />
          <StatCard label="Open" value={stats.open} tone="open" />
          <StatCard label="In progress" value={stats.inProgress} tone="in_progress" />
          <StatCard label="Resolved" value={stats.resolved} tone="resolved" />
          <StatCard label="Closed" value={stats.closed} tone="closed" />
          <StatCard label="Unresolved" value={stats.unresolved} tone="high" />
        </div>
      )}

      <Card className="toolbar-card">
        <div className="input-wrap grow"><Icon.Search size={16} className="input-icon" /><input placeholder="Search…" value={filters.search} onChange={(e) => set('search', e.target.value)} /></div>
        <select className="select" value={filters.status} onChange={(e) => set('status', e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select className="select" value={filters.priority} onChange={(e) => set('priority', e.target.value)} aria-label="Filter by priority">
          <option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select className="select" value={filters.category} onChange={(e) => set('category', e.target.value)} aria-label="Filter by category">
          <option value="">All categories</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="select" value={filters.sortBy} onChange={(e) => set('sortBy', e.target.value)} aria-label="Sort by">
          {SORT_FIELDS.map((s) => <option key={s} value={s}>sort: {s}</option>)}
        </select>
        <select className="select" value={filters.sortOrder} onChange={(e) => set('sortOrder', e.target.value)} aria-label="Sort order">
          <option value="desc">desc</option><option value="asc">asc</option>
        </select>
        {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
      </Card>

      <p className="muted small results-count">{total} {total === 1 ? 'ticket' : 'tickets'}{hasFilters ? ' matching current filters' : ''}</p>

      {loading ? <Spinner /> : tickets.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Title</th><th>Owner</th><th>Category</th><th>Priority</th><th>Status</th></tr></thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td><div className="cell-title"><strong>{t.title}</strong><span className="muted">{t.commentCount ?? 0} comments</span></div></td>
                  <td>{t.createdByName ?? t.createdBy}</td>
                  <td><span className="tag">{t.category}</span></td>
                  <td><select className="select select-sm" value={t.priority} onChange={(e) => update(t.id, { priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select></td>
                  <td><select className={`select select-sm status-select status-${t.status}`} value={t.status} onChange={(e) => update(t.id, { status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState icon={<Icon.Filter size={28} />} title="No matching tickets" message="Adjust filters or wait for new tickets." />}
    </section>
  );
}

function StatCard({ label, value, tone }) {
  return <Card className="stat-card"><span className="muted">{label}</span><strong className={`stat-value tone-${tone || ''}`}>{value ?? 0}</strong></Card>;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
function NotificationsView({ toast, onChange }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api.notifications({ limit: 100 }).then((r) => setItems(r.data)).catch((e) => toast.error(e.message)).finally(() => setLoading(false));
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  async function read(id) { await api.markRead(id); load(); onChange(); }
  async function readAll() { await api.markAllRead(); toast.success('All marked read'); load(); onChange(); }

  return (
    <section className="page">
      <div className="page-head"><div><h1>Notifications</h1><p className="muted">Updates on your tickets and replies.</p></div><Button variant="ghost" size="sm" onClick={readAll}>Mark all read</Button></div>
      {loading ? <Spinner /> : items.length ? (
        <div className="notif-list">
          {items.map((n) => (
            <div key={n.id} className={`notif ${n.read ? '' : 'unread'}`}>
              <span className="notif-icon"><Icon.Bell size={16} /></span>
              <div className="notif-body"><strong>{n.title}</strong><p className="muted">{n.body}</p><span className="muted small">{new Date(n.createdAt).toLocaleString()}</span></div>
              {!n.read && <Button variant="ghost" size="sm" onClick={() => read(n.id)}><Icon.Check size={15} /> Read</Button>}
            </div>
          ))}
        </div>
      ) : <EmptyState icon={<Icon.Bell size={28} />} title="You're all caught up" message="No notifications yet." />}
    </section>
  );
}
