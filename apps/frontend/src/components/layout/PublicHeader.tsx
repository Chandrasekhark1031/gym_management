import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ArrowUpRight } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';

const navigation = [
  { to: '/#features', label: 'Features' },
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/#portals', label: 'For your gym' },
];
export default function PublicHeader() {
  const user = useAuthStore(s => s.user);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setMobileOpen(false); }, [location.pathname, location.hash]);
  useEffect(() => {
    if (!mobileOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [mobileOpen]);
  const close = () => { setMobileOpen(false); };
  return <header className="public-header">
    <div className="public-nav">
      <Link to="/" className="public-brand" aria-label="FitBro home" onClick={close}><span><img src="/fitbro-brand.png" alt="" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', borderRadius: 'inherit', background: '#fff' }} /></span><strong>FITBRO<sup>®</sup></strong></Link>
      <nav className="public-nav-links" aria-label="Website navigation">{navigation.map(item => <Link key={item.to} to={item.to} onClick={close}>{item.label}</Link>)}</nav>
      <div className="public-nav-actions">
        {user ? <Link className="public-login-button" to={user.role === 'owner' ? '/dashboard' : '/customer/dashboard'}>Dashboard <ArrowUpRight size={16} /></Link> :
          <Link className="public-login-button" to="/login" onClick={close}>Login</Link>}
        <button className="public-mobile-toggle" type="button" aria-expanded={mobileOpen} aria-controls="public-mobile-navigation" aria-label={mobileOpen ? 'Close website menu' : 'Open website menu'} onClick={() => { setMobileOpen(!mobileOpen); }}>{mobileOpen ? <X size={22} /> : <Menu size={22} />}</button>
      </div>
    </div>
    {mobileOpen && <nav id="public-mobile-navigation" className="public-mobile-navigation" aria-label="Mobile website navigation">{navigation.map(item => <Link key={item.to} to={item.to} onClick={close}>{item.label}<ArrowUpRight size={16} /></Link>)}</nav>}
  </header>;
}
