
import React, { useState, useEffect } from 'react';
import { Folder, File, Download, LogOut, ArrowLeft, Loader2, KeyRound } from 'lucide-react';

interface FileItem {
    name: string;
    type: number; // 1 = dir, 0 = file
    size: number;
    date: string;
    isDirectory: boolean;
}

interface ClientPortalProps {
    onLogout: () => void;
}

export const ClientPortal: React.FC<ClientPortalProps> = ({ onLogout }) => {
    const [sessionId, setSessionId] = useState<string | null>(localStorage.getItem('ftp_session_id'));
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const [path, setPath] = useState('/');
    const [files, setFiles] = useState<FileItem[]>([]);
    const [loadingFiles, setLoadingFiles] = useState(false);

    // Initial load check
    useEffect(() => {
        if (sessionId) {
            fetchFiles(path);
        }
    }, [sessionId]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await res.json();

            if (data.success) {
                setSessionId(data.sessionId);
                localStorage.setItem('ftp_session_id', data.sessionId);
                fetchFiles('/');
            } else {
                setError(data.error || 'Login failed');
            }
        } catch (err) {
            setError('Connection error');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        if (sessionId) {
            try {
                await fetch('/api/logout', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sessionId })
                });
            } catch (e) { console.error(e); }
        }
        setSessionId(null);
        localStorage.removeItem('ftp_session_id');
        setFiles([]);
        setPath('/');
        onLogout();
    };

    const fetchFiles = async (dirPath: string) => {
        setLoadingFiles(true);
        try {
            const res = await fetch(`/api/files?path=${encodeURIComponent(dirPath)}`, {
                headers: { 'Authorization': sessionId || '' }
            });
            if (res.status === 401) {
                handleLogout();
                return;
            }
            const data = await res.json();
            if (data.files) {
                // Sort folders first
                const sorted = data.files.sort((a: FileItem, b: FileItem) => {
                    if (a.isDirectory === b.isDirectory) return a.name.localeCompare(b.name);
                    return a.isDirectory ? -1 : 1;
                });
                setFiles(sorted);
                setPath(dirPath);
            } else {
                setError('Failed to load files');
            }
        } catch (err) {
            setError('Error fetching file list');
        } finally {
            setLoadingFiles(false);
        }
    };

    const handleDownload = (file: FileItem) => {
        const filePath = path === '/' ? `/${file.name}` : `${path}/${file.name}`;
        // Trigger download via window location or hidden iframe
        const url = `/api/download?path=${encodeURIComponent(filePath)}&sessionId=${sessionId}`;
        window.location.href = url;
    };

    const navigateUp = () => {
        const parts = path.split('/').filter(p => p);
        parts.pop();
        const newPath = parts.length === 0 ? '/' : '/' + parts.join('/');
        fetchFiles(newPath);
    };

    const navigateTo = (folderName: string) => {
        const newPath = path === '/' ? `/${folderName}` : `${path}/${folderName}`;
        fetchFiles(newPath);
    };

    // --- Login View ---
    if (!sessionId) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[500px] animate-in fade-in zoom-in-95 duration-300">
                <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-xl border border-slate-200">
                    <div className="text-center mb-8">
                        <div className="w-16 h-16 bg-brand-blue/10 rounded-full flex items-center justify-center mx-auto mb-4">
                            <KeyRound className="text-brand-blue" size={32} />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-800">Client Portal Login</h2>
                        <p className="text-slate-500 text-sm mt-2">Access your project deliverables securely.</p>
                    </div>

                    {error && (
                        <div className="mb-4 p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-100 flex items-center">
                            <span className="font-bold mr-2">Error:</span> {error}
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label htmlFor="ftp-username" className="block text-xs font-bold uppercase text-slate-500 mb-1">FTP Username</label>
                            <input
                                id="ftp-username"
                                type="text"
                                required
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue outline-none transition-all"
                                value={username}
                                onChange={e => setUsername(e.target.value)}
                            />
                        </div>
                        <div>
                            <label htmlFor="ftp-password" className="block text-xs font-bold uppercase text-slate-500 mb-1">FTP Password</label>
                            <input
                                id="ftp-password"
                                type="password"
                                required
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue outline-none transition-all"
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3 bg-brand-blue text-white font-bold rounded-lg hover:bg-blue-700 transition-colors flex justify-center items-center"
                        >
                            {loading ? <Loader2 className="animate-spin" /> : 'Connect & Login'}
                        </button>
                    </form>

                    <div className="mt-6 text-center">
                        <button onClick={onLogout} className="text-sm text-slate-400 hover:text-slate-600">
                            ← Back to Report Builder
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // --- File Browser View ---
    return (
        <div className="min-h-[600px] flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            {/* Toolbar */}
            <div className="bg-slate-50 border-b border-slate-200 p-4 flex justify-between items-center">
                <div className="flex items-center space-x-2">
                    <button
                        onClick={navigateUp}
                        disabled={path === '/'}
                        className="p-2 hover:bg-slate-200 rounded-lg text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div className="px-3 py-1.5 bg-white border border-slate-200 rounded text-sm font-mono text-slate-600 flex items-center">
                        <span className="text-slate-400 mr-2">Path:</span>
                        {path}
                    </div>
                </div>
                <button
                    onClick={handleLogout}
                    className="flex items-center px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-100 transition-colors"
                >
                    <LogOut size={16} className="mr-2" /> Logout
                </button>
            </div>

            {/* File List */}
            <div className="flex-1 overflow-y-auto p-4">
                {loadingFiles ? (
                    <div className="flex justify-center items-center h-40">
                        <Loader2 className="animate-spin text-brand-blue" size={32} />
                    </div>
                ) : files.length === 0 ? (
                    <div className="text-center py-12 text-slate-400">
                        <Folder size={48} className="mx-auto mb-2 opacity-20" />
                        <p>This folder is empty.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {files.map((file, idx) => (
                            <div
                                key={idx}
                                onClick={() => file.isDirectory ? navigateTo(file.name) : null}
                                className={`
                                    group relative p-4 rounded-xl border border-slate-100 hover:border-brand-blue/30 hover:shadow-md transition-all cursor-pointer bg-slate-50/50 hover:bg-white
                                    ${file.isDirectory ? '' : 'cursor-default'}
                                `}
                            >
                                <div className="flex items-start space-x-3">
                                    <div className={`
                                        w-10 h-10 rounded-lg flex items-center justify-center shrink-0
                                        ${file.isDirectory ? 'bg-orange-100 text-orange-500' : 'bg-blue-100 text-brand-blue'}
                                    `}>
                                        {file.isDirectory ? <Folder size={20} /> : <File size={20} />}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <h3 className="text-sm font-medium text-slate-700 truncate group-hover:text-brand-blue transition-colors">{file.name}</h3>
                                        <p className="text-xs text-slate-400 mt-1">
                                            {file.isDirectory ? 'Folder' : `${(file.size / 1024).toFixed(1)} KB • ${new Date(file.date).toLocaleDateString()}`}
                                        </p>
                                    </div>
                                    {!file.isDirectory && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleDownload(file); }}
                                            className="p-1.5 text-slate-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg transition-colors"
                                            title="Download"
                                        >
                                            <Download size={18} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};
