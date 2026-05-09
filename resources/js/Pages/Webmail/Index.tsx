import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState, FormEvent } from 'react';

type Folder = {
    name: string;
    path: string;
    delimiter: string;
    no_select: boolean;
    has_children: boolean;
};

type MessagePreview = {
    uid: number;
    subject: string;
    from: string;
    date: string | null;
    snippet: string;
    seen: boolean;
    flagged: boolean;
    has_attachments: boolean;
};

type Attachment = {
    index: number;
    filename: string;
    mime: string;
    size: number;
};

type MessageDetail = {
    uid: number;
    subject: string;
    from: string;
    to: string[];
    cc: string[];
    date: string | null;
    text: string;
    html: string;
    attachments: Attachment[];
};

type Props = {
    mailConfigured: boolean;
};

const FOLDER_PRIORITY = ['INBOX', 'Sent', 'Drafts', 'Trash', 'Junk', 'Spam', 'Archive', 'Starred'];

function sortFolders(folders: Folder[]): Folder[] {
    return [...folders].sort((a, b) => {
        const ai = FOLDER_PRIORITY.indexOf(a.name);
        const bi = FOLDER_PRIORITY.indexOf(b.name);
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.name.localeCompare(b.name);
    });
}

function formatDate(s: string | null): string {
    if (!s) return '';
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return '';
    const today = new Date();
    if (d.toDateString() === today.toDateString()) {
        return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    }
    if (d.getFullYear() === today.getFullYear()) {
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';
    const res = await fetch(url, {
        ...init,
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-TOKEN': csrf,
            ...(init?.headers ?? {}),
        },
        credentials: 'same-origin',
    });
    if (!res.ok) {
        const text = await res.text();
        try {
            const j = JSON.parse(text);
            throw new Error(j.message ?? text);
        } catch {
            throw new Error(text || `HTTP ${res.status}`);
        }
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
}

export default function WebmailIndex({ mailConfigured }: Props) {
    const [folders, setFolders] = useState<Folder[]>([]);
    const [activeFolder, setActiveFolder] = useState<string>('INBOX');
    const [messages, setMessages] = useState<MessagePreview[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [searchInput, setSearchInput] = useState('');
    const [activeUid, setActiveUid] = useState<number | null>(null);
    const [activeMessage, setActiveMessage] = useState<MessageDetail | null>(null);
    const [loadingFolders, setLoadingFolders] = useState(false);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [composeOpen, setComposeOpen] = useState(false);
    const [composeInitial, setComposeInitial] = useState<{
        to?: string;
        subject?: string;
        body?: string;
    } | null>(null);

    const sortedFolders = useMemo(() => sortFolders(folders), [folders]);

    useEffect(() => {
        if (!mailConfigured) return;
        loadFolders();
    }, [mailConfigured]);

    useEffect(() => {
        if (!mailConfigured) return;
        loadMessages();
        setActiveUid(null);
        setActiveMessage(null);
    }, [activeFolder, page, search, mailConfigured]);

    useEffect(() => {
        if (activeUid === null) {
            setActiveMessage(null);
            return;
        }
        loadMessage(activeUid);
    }, [activeUid]);

    async function loadFolders() {
        setLoadingFolders(true);
        setError(null);
        try {
            const data = await api<{ folders: Folder[] }>('/api/mail/folders');
            setFolders(data.folders);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setLoadingFolders(false);
        }
    }

    async function loadMessages() {
        setLoadingMessages(true);
        setError(null);
        try {
            const params = new URLSearchParams({
                folder: activeFolder,
                page: String(page),
                per_page: '25',
            });
            if (search) params.set('search', search);
            const data = await api<{
                messages: MessagePreview[];
                total: number;
                page: number;
                per_page: number;
            }>(`/api/mail/messages?${params.toString()}`);
            setMessages(data.messages);
            setTotal(data.total);
        } catch (e) {
            setError((e as Error).message);
            setMessages([]);
            setTotal(0);
        } finally {
            setLoadingMessages(false);
        }
    }

    async function loadMessage(uid: number) {
        setLoadingMessage(true);
        setError(null);
        try {
            const params = new URLSearchParams({ folder: activeFolder });
            const data = await api<MessageDetail>(`/api/mail/messages/${uid}?${params.toString()}`);
            setActiveMessage(data);
            setMessages((prev) => prev.map((m) => (m.uid === uid ? { ...m, seen: true } : m)));
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setLoadingMessage(false);
        }
    }

    async function toggleFlag(uid: number, flagged: boolean) {
        try {
            const params = new URLSearchParams({ folder: activeFolder });
            await api(`/api/mail/messages/${uid}?${params.toString()}`, {
                method: 'PATCH',
                body: JSON.stringify({ flagged }),
            });
            setMessages((prev) => prev.map((m) => (m.uid === uid ? { ...m, flagged } : m)));
            if (activeMessage && activeMessage.uid === uid) {
                // no-op, no flagged on detail directly
            }
        } catch (e) {
            setError((e as Error).message);
        }
    }

    async function deleteMessage(uid: number) {
        if (!confirm('Hapus email ini?')) return;
        try {
            const params = new URLSearchParams({ folder: activeFolder });
            await api(`/api/mail/messages/${uid}?${params.toString()}`, {
                method: 'DELETE',
            });
            setMessages((prev) => prev.filter((m) => m.uid !== uid));
            if (activeUid === uid) {
                setActiveUid(null);
                setActiveMessage(null);
            }
        } catch (e) {
            setError((e as Error).message);
        }
    }

    const onSubmitSearch = (e: FormEvent) => {
        e.preventDefault();
        setSearch(searchInput.trim());
        setPage(1);
    };

    const onCompose = () => {
        setComposeInitial(null);
        setComposeOpen(true);
    };

    const onReply = () => {
        if (!activeMessage) return;
        const subj = activeMessage.subject.startsWith('Re:') ? activeMessage.subject : `Re: ${activeMessage.subject}`;
        const quoted = activeMessage.text
            ? `\n\nOn ${activeMessage.date ?? ''}, ${activeMessage.from} wrote:\n${activeMessage.text
                  .split('\n')
                  .map((l) => `> ${l}`)
                  .join('\n')}`
            : '';
        setComposeInitial({
            to: activeMessage.from,
            subject: subj,
            body: quoted,
        });
        setComposeOpen(true);
    };

    const onForward = () => {
        if (!activeMessage) return;
        const subj = activeMessage.subject.startsWith('Fwd:') ? activeMessage.subject : `Fwd: ${activeMessage.subject}`;
        const fwd = `\n\n---------- Forwarded message ----------\nFrom: ${activeMessage.from}\nDate: ${activeMessage.date ?? ''}\nSubject: ${activeMessage.subject}\n\n${activeMessage.text}`;
        setComposeInitial({
            to: '',
            subject: subj,
            body: fwd,
        });
        setComposeOpen(true);
    };

    if (!mailConfigured) {
        return (
            <AuthenticatedLayout
                header={
                    <h2 className="text-xl font-semibold leading-tight text-gray-800">Webmail</h2>
                }
            >
                <Head title="Webmail" />
                <div className="py-12">
                    <div className="mx-auto max-w-3xl sm:px-6 lg:px-8">
                        <div className="overflow-hidden bg-white shadow-sm sm:rounded-lg">
                            <div className="p-6 text-gray-900">
                                <h3 className="text-lg font-semibold">IMAP/SMTP belum diatur</h3>
                                <p className="mt-2 text-sm text-gray-600">
                                    Buka <a href={route('profile.edit')} className="text-indigo-600 underline">Profile</a> dan
                                    isi credential IMAP/SMTP akun email kamu (Gmail App Password / Mailcow / lainnya).
                                </p>
                                <p className="mt-2 text-xs text-gray-500">
                                    Atau ulang pendaftaran via halaman register dengan field IMAP/SMTP terisi.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </AuthenticatedLayout>
        );
    }

    return (
        <AuthenticatedLayout
            header={
                <h2 className="text-xl font-semibold leading-tight text-gray-800">Webmail</h2>
            }
        >
            <Head title="Webmail" />

            <div className="flex h-[calc(100vh-72px)] overflow-hidden bg-white">
                {/* Sidebar */}
                <aside className="flex w-56 flex-col border-r border-gray-200 bg-gray-50">
                    <button
                        type="button"
                        onClick={onCompose}
                        className="m-3 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
                    >
                        + Compose
                    </button>

                    <div className="flex-1 overflow-y-auto px-2 pb-3">
                        {loadingFolders && (
                            <p className="px-3 py-2 text-xs text-gray-500">Loading folders…</p>
                        )}
                        {sortedFolders.map((f) => (
                            <button
                                key={f.path}
                                type="button"
                                onClick={() => {
                                    setActiveFolder(f.path);
                                    setPage(1);
                                }}
                                className={
                                    'flex w-full items-center justify-between rounded px-3 py-1.5 text-left text-sm ' +
                                    (activeFolder === f.path
                                        ? 'bg-indigo-100 text-indigo-700'
                                        : 'text-gray-700 hover:bg-gray-100')
                                }
                            >
                                <span className="truncate">{f.name}</span>
                            </button>
                        ))}
                        {!loadingFolders && sortedFolders.length === 0 && (
                            <p className="px-3 py-2 text-xs text-gray-500">No folders.</p>
                        )}
                    </div>

                    <div className="border-t border-gray-200 px-3 py-2">
                        <button
                            type="button"
                            onClick={() => router.post(route('logout'))}
                            className="text-xs text-gray-500 hover:text-gray-800"
                        >
                            Logout
                        </button>
                    </div>
                </aside>

                {/* Message list */}
                <section className="flex w-96 flex-col border-r border-gray-200">
                    <div className="border-b border-gray-200 p-2">
                        <form onSubmit={onSubmitSearch} className="flex gap-1">
                            <input
                                type="text"
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search…"
                                className="flex-1 rounded-md border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                            />
                            <button
                                type="button"
                                onClick={() => loadMessages()}
                                className="rounded-md border border-gray-300 px-2 text-xs text-gray-700 hover:bg-gray-50"
                                title="Refresh"
                            >
                                ↻
                            </button>
                        </form>
                        <div className="mt-1 px-1 text-xs text-gray-500">
                            {activeFolder} · {total} message{total === 1 ? '' : 's'}
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                        {loadingMessages && (
                            <p className="p-3 text-xs text-gray-500">Loading…</p>
                        )}
                        {!loadingMessages && messages.length === 0 && (
                            <p className="p-3 text-xs text-gray-500">No messages.</p>
                        )}
                        {messages.map((m) => (
                            <button
                                key={m.uid}
                                type="button"
                                onClick={() => setActiveUid(m.uid)}
                                className={
                                    'block w-full border-b border-gray-100 px-3 py-2 text-left text-sm hover:bg-gray-50 ' +
                                    (activeUid === m.uid ? 'bg-indigo-50' : '') +
                                    (m.seen ? '' : ' bg-white')
                                }
                            >
                                <div className="flex items-baseline justify-between gap-2">
                                    <span
                                        className={
                                            'truncate ' +
                                            (m.seen ? 'text-gray-700' : 'font-semibold text-gray-900')
                                        }
                                    >
                                        {m.from}
                                    </span>
                                    <span className="shrink-0 text-xs text-gray-500">
                                        {formatDate(m.date)}
                                    </span>
                                </div>
                                <div
                                    className={
                                        'mt-0.5 truncate ' +
                                        (m.seen ? 'text-gray-700' : 'font-semibold text-gray-900')
                                    }
                                >
                                    {m.subject || '(no subject)'}
                                </div>
                                <div className="mt-0.5 truncate text-xs text-gray-500">{m.snippet}</div>
                                <div className="mt-1 flex items-center gap-2 text-xs">
                                    {m.flagged && <span title="Starred" className="text-amber-500">★</span>}
                                    {m.has_attachments && <span title="Has attachments" className="text-gray-400">📎</span>}
                                </div>
                            </button>
                        ))}
                    </div>
                    {total > 25 && (
                        <div className="flex items-center justify-between border-t border-gray-200 px-2 py-1.5 text-xs">
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page === 1}
                                className="rounded px-2 py-1 disabled:opacity-30 hover:bg-gray-100"
                            >
                                ←
                            </button>
                            <span>Page {page} / {Math.max(1, Math.ceil(total / 25))}</span>
                            <button
                                type="button"
                                onClick={() => setPage((p) => p + 1)}
                                disabled={page * 25 >= total}
                                className="rounded px-2 py-1 disabled:opacity-30 hover:bg-gray-100"
                            >
                                →
                            </button>
                        </div>
                    )}
                </section>

                {/* Detail */}
                <section className="flex flex-1 flex-col">
                    {error && (
                        <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
                            {error}
                            <button
                                type="button"
                                onClick={() => setError(null)}
                                className="ml-2 underline"
                            >
                                dismiss
                            </button>
                        </div>
                    )}
                    {!activeMessage && !loadingMessage && (
                        <div className="flex flex-1 items-center justify-center text-sm text-gray-400">
                            Pilih email di kiri untuk membaca.
                        </div>
                    )}
                    {loadingMessage && (
                        <div className="flex flex-1 items-center justify-center text-sm text-gray-400">
                            Loading…
                        </div>
                    )}
                    {activeMessage && (
                        <>
                            <div className="border-b border-gray-200 px-5 py-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h1 className="truncate text-lg font-semibold text-gray-900">
                                            {activeMessage.subject || '(no subject)'}
                                        </h1>
                                        <p className="mt-1 truncate text-xs text-gray-600">
                                            <span className="font-medium text-gray-800">{activeMessage.from}</span>
                                            {activeMessage.to.length > 0 && (
                                                <> · ke <span className="text-gray-700">{activeMessage.to.join(', ')}</span></>
                                            )}
                                            {activeMessage.cc.length > 0 && (
                                                <> · cc <span className="text-gray-700">{activeMessage.cc.join(', ')}</span></>
                                            )}
                                        </p>
                                        <p className="mt-0.5 text-xs text-gray-400">
                                            {activeMessage.date ? new Date(activeMessage.date).toLocaleString() : ''}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 gap-1">
                                        <button
                                            type="button"
                                            onClick={onReply}
                                            className="rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50"
                                        >
                                            Reply
                                        </button>
                                        <button
                                            type="button"
                                            onClick={onForward}
                                            className="rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50"
                                        >
                                            Forward
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const cur = messages.find((m) => m.uid === activeMessage.uid);
                                                toggleFlag(activeMessage.uid, !(cur?.flagged ?? false));
                                            }}
                                            className="rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50"
                                        >
                                            {messages.find((m) => m.uid === activeMessage.uid)?.flagged ? '★ Unstar' : '☆ Star'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => deleteMessage(activeMessage.uid)}
                                            className="rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            </div>
                            {activeMessage.attachments.length > 0 && (
                                <div className="border-b border-gray-200 bg-gray-50 px-5 py-2">
                                    <div className="text-xs font-medium text-gray-600">
                                        Attachments ({activeMessage.attachments.length})
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-2">
                                        {activeMessage.attachments.map((a) => (
                                            <a
                                                key={a.index}
                                                href={`/api/mail/messages/${activeMessage.uid}/attachments/${a.index}?folder=${encodeURIComponent(activeFolder)}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-100"
                                            >
                                                📎 {a.filename} <span className="text-gray-400">({formatBytes(a.size)})</span>
                                            </a>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <MessageBody html={activeMessage.html} text={activeMessage.text} uid={activeMessage.uid} />
                        </>
                    )}
                </section>
            </div>

            {composeOpen && (
                <ComposeDialog
                    initial={composeInitial}
                    onClose={() => setComposeOpen(false)}
                    onSent={() => {
                        setComposeOpen(false);
                        if (activeFolder.toLowerCase().includes('sent')) {
                            loadMessages();
                        }
                    }}
                />
            )}
        </AuthenticatedLayout>
    );
}

function MessageBody({ html, text, uid }: { html: string; text: string; uid: number }) {
    const [view, setView] = useState<'html' | 'text'>(html ? 'html' : 'text');
    const iframeRef = useRef<HTMLIFrameElement>(null);

    const iframeSrc = useMemo(() => {
        if (!html) return 'about:blank';
        const doc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>
            body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1f2937;margin:16px;line-height:1.5;font-size:14px;}
            a{color:#4f46e5;}
            img{max-width:100%;height:auto;}
            blockquote{border-left:3px solid #d1d5db;padding-left:12px;color:#4b5563;margin-left:0;}
            pre{white-space:pre-wrap;word-wrap:break-word;}
        </style></head><body>${html}</body></html>`;
        return `data:text/html;charset=utf-8,${encodeURIComponent(doc)}`;
    }, [html]);

    return (
        <>
            {html && text && (
                <div className="flex gap-1 border-b border-gray-200 bg-gray-50 px-5 py-1">
                    {(['html', 'text'] as const).map((v) => (
                        <button
                            key={v}
                            type="button"
                            onClick={() => setView(v)}
                            className={
                                'rounded px-2 py-0.5 text-xs ' +
                                (view === v
                                    ? 'bg-white text-gray-900 shadow-sm ring-1 ring-gray-200'
                                    : 'text-gray-500 hover:text-gray-700')
                            }
                        >
                            {v === 'html' ? 'HTML' : 'Plain text'}
                        </button>
                    ))}
                </div>
            )}
            <div className="flex-1 overflow-y-auto">
                {view === 'html' && html ? (
                    <iframe
                        key={uid}
                        ref={iframeRef}
                        title={`message-${uid}`}
                        src={iframeSrc}
                        sandbox="allow-popups allow-popups-to-escape-sandbox"
                        className="h-full w-full border-0"
                    />
                ) : (
                    <pre className="whitespace-pre-wrap break-words px-5 py-4 text-sm text-gray-800">
                        {text || '(empty)'}
                    </pre>
                )}
            </div>
        </>
    );
}

function ComposeDialog({
    initial,
    onClose,
    onSent,
}: {
    initial: { to?: string; subject?: string; body?: string } | null;
    onClose: () => void;
    onSent: () => void;
}) {
    const [to, setTo] = useState(initial?.to ?? '');
    const [cc, setCc] = useState('');
    const [bcc, setBcc] = useState('');
    const [showCcBcc, setShowCcBcc] = useState(false);
    const [subject, setSubject] = useState(initial?.subject ?? '');
    const [body, setBody] = useState(initial?.body ?? '');
    const [sending, setSending] = useState(false);
    const [err, setErr] = useState<string | null>(null);

    const parseAddresses = (s: string): string[] =>
        s
            .split(/[,;\n]/)
            .map((x) => x.trim())
            .filter(Boolean);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setSending(true);
        setErr(null);
        try {
            await api('/api/mail/send', {
                method: 'POST',
                body: JSON.stringify({
                    to: parseAddresses(to),
                    cc: parseAddresses(cc),
                    bcc: parseAddresses(bcc),
                    subject,
                    body,
                }),
            });
            onSent();
        } catch (e) {
            setErr((e as Error).message);
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-end bg-black/30 p-4">
            <div className="flex w-full max-w-2xl flex-col rounded-lg bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-gray-200 px-4 py-2">
                    <h3 className="text-sm font-semibold text-gray-800">Compose email</h3>
                    <button type="button" onClick={onClose} className="text-gray-500 hover:text-gray-800">
                        ×
                    </button>
                </div>
                <form onSubmit={submit} className="flex flex-1 flex-col">
                    <div className="space-y-1 border-b border-gray-200 p-3 text-sm">
                        <div className="flex items-center gap-2">
                            <label className="w-12 shrink-0 text-xs text-gray-500">To</label>
                            <input
                                value={to}
                                onChange={(e) => setTo(e.target.value)}
                                placeholder="comma,separated@example.com"
                                className="flex-1 rounded border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                                required
                            />
                            {!showCcBcc && (
                                <button
                                    type="button"
                                    onClick={() => setShowCcBcc(true)}
                                    className="text-xs text-indigo-600 hover:underline"
                                >
                                    Cc/Bcc
                                </button>
                            )}
                        </div>
                        {showCcBcc && (
                            <>
                                <div className="flex items-center gap-2">
                                    <label className="w-12 shrink-0 text-xs text-gray-500">Cc</label>
                                    <input
                                        value={cc}
                                        onChange={(e) => setCc(e.target.value)}
                                        className="flex-1 rounded border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                                    />
                                </div>
                                <div className="flex items-center gap-2">
                                    <label className="w-12 shrink-0 text-xs text-gray-500">Bcc</label>
                                    <input
                                        value={bcc}
                                        onChange={(e) => setBcc(e.target.value)}
                                        className="flex-1 rounded border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                                    />
                                </div>
                            </>
                        )}
                        <div className="flex items-center gap-2">
                            <label className="w-12 shrink-0 text-xs text-gray-500">Subject</label>
                            <input
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                className="flex-1 rounded border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                                required
                            />
                        </div>
                    </div>
                    <textarea
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        rows={12}
                        placeholder="Tulis email kamu di sini…"
                        className="flex-1 w-full resize-none rounded-none border-0 px-3 py-2 text-sm focus:ring-0"
                    />
                    {err && (
                        <div className="border-t border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
                            {err}
                        </div>
                    )}
                    <div className="flex items-center justify-end gap-2 border-t border-gray-200 px-3 py-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={sending}
                            className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                            {sending ? 'Sending…' : 'Send'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
