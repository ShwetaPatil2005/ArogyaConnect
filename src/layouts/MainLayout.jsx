import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Activity, Menu, X, Siren } from 'lucide-react';
import { useState } from 'react';
import AIChatWidget from '../components/AIChatWidget';

export default function MainLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  // Read on every render; the layout re-renders on each route change.
  const isAuthenticated = !!localStorage.getItem('arogya_auth_token');

  const handleLogout = () => {
    localStorage.removeItem('arogya_auth_token');
    navigate('/');
  };

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'Symptom Checker', path: '/symptom-checker' },
    { name: 'Hospitals', path: '/hospitals' },
    { name: 'Compare', path: '/compare-hospitals' },
    { name: 'AI Assistant', path: '/ai-assistant' },
    { name: 'Dashboard', path: '/dashboard' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800 font-sans">
      <header className="print:hidden sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 lg:px-8">
          <div className="flex justify-between items-center h-20">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2 text-blue-700">
              <Activity className="w-8 h-8" />
              <span className="text-2xl font-bold tracking-tight">ArogyaConnect</span>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex gap-6 items-center font-medium">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`transition-colors hover:text-blue-600 ${
                    location.pathname === link.path ? 'text-blue-700 font-semibold' : 'text-slate-600'
                  }`}
                >
                  {link.name}
                </Link>
              ))}
            </nav>

            {/* Auth Buttons */}
            <div className="hidden lg:flex gap-3 items-center">
              <Link to="/emergency" className="bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-1.5 shadow-sm">
                <Siren className="w-4 h-4" /> Emergency
              </Link>
              {isAuthenticated ? (
                <button
                  onClick={handleLogout}
                  className="bg-red-50 hover:bg-red-100 text-red-600 px-5 py-2.5 rounded-xl font-medium transition-all shadow-sm"
                >
                  Log Out
                </button>
              ) : (
                <>
                  <Link to="/login" className="text-blue-700 font-medium hover:text-blue-800 transition-colors">
                    Login
                  </Link>
                  <Link
                    to="/signup"
                    className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-medium transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5"
                  >
                    Sign Up
                  </Link>
                </>
              )}
            </div>

            {/* Mobile Menu Button */}
            <div className="lg:hidden flex items-center gap-3">
              <Link to="/emergency" className="bg-red-600 text-white px-3 py-2 rounded-xl font-bold flex items-center gap-1 text-sm">
                <Siren className="w-4 h-4" /> SOS
              </Link>
              <button
                className="text-slate-600"
                aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              >
                {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden bg-white border-b border-slate-200"
            >
              <div className="flex flex-col px-6 py-4 gap-4 pb-8">
                {navLinks.map((link) => (
                  <Link
                    key={link.path}
                    to={link.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="text-lg font-medium text-slate-700 hover:text-blue-600"
                  >
                    {link.name}
                  </Link>
                ))}
                <hr className="border-slate-100 my-2" />
                {isAuthenticated ? (
                  <button onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }} className="text-lg font-medium text-red-600 text-left">Log Out</button>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setIsMobileMenuOpen(false)} className="text-lg font-medium text-slate-700">Login</Link>
                    <Link to="/signup" onClick={() => setIsMobileMenuOpen(false)} className="text-lg font-medium text-blue-600">Sign Up</Link>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col w-full">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="flex-1 w-full"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="print:hidden bg-slate-900 text-slate-400 py-12 px-6 lg:px-12 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2 text-white">
            <Activity className="w-6 h-6" />
            <span className="text-xl font-bold tracking-tight">ArogyaConnect</span>
          </div>
          <div className="text-sm text-center md:text-right space-y-1">
            <p>Guidance, not a diagnosis. In an emergency call 108 or 112.</p>
            <p>Hospital data: OpenStreetMap contributors, CGHS, National Hospital Directory, NABH, PM-JAY. © 2026 ArogyaConnect.</p>
          </div>
        </div>
      </footer>

      {/* Global AI Chatbot Widget */}
      <div className="print:hidden"><AIChatWidget /></div>
    </div>
  );
}
