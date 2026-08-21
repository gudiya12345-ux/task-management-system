import { useAuth } from '../context/AuthContext';
export default function Navbar() { const { user, logout } = useAuth(); return <header><b>✓ Taskflow</b><span>{user?.name} <button onClick={logout}>Sign out</button></span></header>; }
