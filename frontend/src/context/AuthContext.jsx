import { createContext, useContext, useState } from 'react';
const AuthContext = createContext(null);
export function AuthProvider({ children }) { const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('taskflow_user') || 'null')); const login = data => { localStorage.setItem('taskflow_token', data.token); localStorage.setItem('taskflow_user', JSON.stringify(data.user)); setUser(data.user); }; const logout = () => { localStorage.removeItem('taskflow_token'); localStorage.removeItem('taskflow_user'); setUser(null); }; return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>; }
export const useAuth = () => useContext(AuthContext);
