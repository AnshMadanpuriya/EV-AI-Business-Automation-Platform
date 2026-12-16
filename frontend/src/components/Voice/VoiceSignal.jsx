import React, { useEffect, useRef, useState } from 'react';
import './VoiceSignal.css';

const heights = [30, 55, 80, 60, 90, 45, 70, 85, 40, 65, 50, 75, 35, 90, 60];
export default function VoiceSignal() {
  const root = useRef(null);
  const [visible, setVisible] = useState(true);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const pageChanged = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', pageChanged);
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => setVisible(entries[0].isIntersecting));
    observer?.observe(root.current);
    return () => { observer?.disconnect(); document.removeEventListener('visibilitychange', pageChanged); };
  }, []);
  return <div ref={root} className="voice-signal" data-animate="true" data-running={visible && pageVisible}>
    <div className="voice-signal__bars" aria-hidden="true">{heights.map((height, index) => <i key={index} style={{ '--signal-height': `${height * 0.5}px`, '--signal-duration': `${1.2 + index % 4 * 0.17}s`, '--signal-delay': `${-index * 0.19}s` }}/>)}</div>
    <div className="voice-signal__caption">Voice preview</div>
  </div>;
}
