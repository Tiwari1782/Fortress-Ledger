import React, { createContext, useContext, useEffect, useState } from 'react';
import { AuthContext } from './AuthContext';
import api from '../api/axios';
import toast from 'react-hot-toast';

export const SocketContext = createContext();

const getWsUrl = () => {
    const base = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
    return `${base.replace(/^http/i, 'ws')}/ws`;
};

export const SocketProvider = ({ children }) => {
    const [socket, setSocket] = useState(null);
    const [isDefconActive, setIsDefconActive] = useState(false);
    const { user } = useContext(AuthContext);

    useEffect(() => {
        if (!user) {
            setSocket(null);
            setIsDefconActive(false);
            return undefined;
        }

        let active = true;
        let ws = null;
        let reconnectTimer = null;
        let attempt = 0;

        const connect = () => {
            if (!active) return;
            ws = new WebSocket(getWsUrl());
            setSocket(ws);

            ws.onopen = () => {
                attempt = 0;
                // Join the authenticated user's account room once connected
                api.get('/banking/balance').then((res) => {
                    if (res.data?.account_no && ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ action: 'join_account', account_no: res.data.account_no }));
                    }
                }).catch(() => {});
            };

            ws.onmessage = (evt) => {
                let payload;
                try {
                    payload = JSON.parse(evt.data);
                } catch {
                    return;
                }
                const { event, data } = payload || {};
                if (event === 'DEFCON_ACTIVATED') {
                    setIsDefconActive(Boolean(data?.locked));
                    if (data?.locked) {
                        toast.error('DEFCON 1 ACTIVATED. SYSTEM LOCKED.', { duration: 10000 });
                    } else {
                        toast.success('DEFCON LIFTED. SYSTEM ONLINE.');
                    }
                } else if (event === 'transfer_received') {
                    toast.success(`INCOMING TRANSFER: $${data?.amount} received from ${data?.sender}!`, {
                        icon: '💸',
                        style: { border: '2px solid emerald', padding: '16px', color: '#10b981', fontWeight: 'bold' }
                    });
                }
            };

            ws.onclose = () => {
                if (!active) return;
                const delay = Math.min(1000 * (2 ** attempt), 10000);
                attempt += 1;
                reconnectTimer = setTimeout(connect, delay);
            };
        };

        connect();

        return () => {
            active = false;
            if (reconnectTimer) clearTimeout(reconnectTimer);
            if (ws) {
                try {
                    ws.onmessage = null;
                    ws.onclose = null;
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ action: 'logout' }));
                        ws.close();
                    } else if (ws.readyState === WebSocket.CONNECTING) {
                        ws.onopen = () => ws.close();
                    }
                } catch {
                    // ignore close errors during unmount
                }
            }
            setSocket(null);
        };
    }, [user]);

    return (
        <SocketContext.Provider value={{ socket, isDefconActive }}>
            {children}
            {isDefconActive && user?.role !== 'ADMIN' && (
                <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-rose-950/90 backdrop-blur-3xl overflow-hidden pointer-events-auto">
                    <style>{`
                        @keyframes defcon-strobe {
                            0% { opacity: 0.1; }
                            50% { opacity: 0.8; }
                            100% { opacity: 0.1; }
                        }
                    `}</style>
                    <div className="absolute inset-0 bg-rose-600 mix-blend-overlay animate-[defcon-strobe_1s_infinite]"></div>
                    <div className="relative text-rose-500 font-mono text-[10vw] font-black tracking-tighter mix-blend-hard-light leading-none z-10 text-center drop-shadow-[0_0_25px_rgba(225,29,72,0.8)]">
                        LOCKED
                    </div>
                    <div className="relative z-10 mt-8 px-8 py-4 border-2 border-rose-500/50 bg-rose-900/50 rounded-2xl flex flex-col items-center">
                        <span className="text-rose-400 font-bold tracking-widest text-sm mb-2">SYSTEM HALTED</span>
                        <span className="text-white font-mono text-center max-w-md text-xs opacity-80 leading-relaxed">
                            FortressLedger Administrator has issued a Global Network Lockdown. All financial routing engines have been severed from external gateways pending security resolution.
                        </span>
                    </div>
                </div>
            )}
        </SocketContext.Provider>
    );
};
