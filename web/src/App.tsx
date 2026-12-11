import { useEffect, useState } from 'react';
import { Landing } from './components/Landing.tsx';
import { Review } from './components/Review.tsx';
import { Connect } from './components/Connect.tsx';

function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const on = () => setPath(location.pathname);
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  return path;
}

export default function App() {
  const path = usePath();
  if (path.startsWith('/review')) return <Review />;
  if (path.startsWith('/connect')) return <Connect />;
  return <Landing />;
}
