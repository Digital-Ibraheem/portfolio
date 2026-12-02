import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Starfield } from './components/Starfield';
import { Terminal } from './terminal/Terminal';
import { trackPageView } from './lib/analytics';

export default function App() {
  const location = useLocation();

  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  // The terminal is the whole site; old links (/classic, /archive, /experience) land here.
  if (location.pathname !== '/') return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen bg-background text-primary">
      <Starfield />
      <Terminal />
    </div>
  );
}
