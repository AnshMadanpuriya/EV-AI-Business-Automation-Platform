import { calculateEmi } from '../utils/loanMath';
import Hero from '../components/Landing/Hero';
import { VOICE_AGENT_ID } from '../utils/config';
import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  useInView,
  AnimatePresence,
} from 'framer-motion';
import API from '../utils/api';
import { EVExplorer, EVComparator } from '../components/Landing/EvFeatures';
import ChargingStations from '../components/Charging/ChargingStations';
// ============================================================
// CONSTANTS
// ============================================================


// ============================================================
// REUSABLE ANIMATION VARIANTS
// ============================================================
const fadeUp = {
  hidden: { opacity: 0, y: 58, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,

    transition: { duration: 0.85, ease: [0.22, 1, 0.36, 1] },
  },
};

const fadeLeft = {
  hidden: { opacity: 0, x: -72, rotateY: -5 },
  visible: { opacity: 1, x: 0, rotateY: 0, transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] } },
};

const fadeRight = {
  hidden: { opacity: 0, x: 72, rotateY: 5 },
  visible: { opacity: 1, x: 0, rotateY: 0, transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] } },
};

const fadeIn = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.6, ease: 'easeOut' } },
};

const staggerContainer = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};

const staggerItem = {
  hidden: { opacity: 0, y: 42, scale: 0.96 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } },
};

const featureCardVariants = {
  hidden: { opacity: 0, y: 56, scale: 0.94, rotateX: 8 },
  visible: (index) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    rotateX: 0,
    transition: {
      delay: index * 0.075,
      duration: 0.65,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

const processCardVariants = {
  hidden: { opacity: 0, y: 76, scale: 0.9, rotateX: 12 },
  visible: (index) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    rotateX: 0,

    transition: {
      delay: index * 0.16,
      duration: 0.82,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

// ============================================================
// REUSABLE ANIMATED SECTION WRAPPER
// ============================================================
function AnimatedSection({ children, variants = fadeUp, className, style, once = true }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once, margin: '-10% 0px -10% 0px' });
  return (
    <motion.div
      ref={ref}
      variants={variants}
      initial="hidden"
      animate={inView ? 'visible' : 'hidden'}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

// Stagger wrapper — animates children with stagger
function StaggerSection({ children, style, className }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-8% 0px -8% 0px' });
  return (
    <motion.div
      ref={ref}
      variants={staggerContainer}
      initial="hidden"
      animate={inView ? 'visible' : 'hidden'}
      style={style}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ============================================================
// NAVBAR
// ============================================================
function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', fn);
    return () => window.removeEventListener('scroll', fn);
  }, []);
  const scrollTo = (id) => { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); setMenuOpen(false); };

  return (
    <motion.nav
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.7, ease: [0.25, 0.46, 0.45, 0.94] }}
      style={{
        position: 'fixed', top: 0, width: '100%', zIndex: 100,
        background: scrolled ? 'rgba(8,12,20,0.97)' : 'transparent',
        backdropFilter: scrolled ? 'blur(20px)' : 'none',
        borderBottom: scrolled ? '1px solid #1A2540' : 'none',
        transition: 'background 0.3s, border 0.3s',
      }}
    >
      <div className="landing-nav-shell" style={{ maxWidth: 1200, margin: '0 auto', padding: '0 24px', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 32, height: 32, background: '#0066FF', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--showroom-text-16, 16px)' }}>⚡</div>
          <span style={{ fontWeight: 800, fontSize: 18, color: 'white' }}>Tata<span style={{ color: '#00D4FF' }}>EV</span></span>
        </div>
        <div className="landing-nav-links" style={{ display: 'flex', gap: 28, alignItems: 'center' }}>
          {['features', 'voice-agent', 'calculator', 'charging-stations', 'contact'].map(id => (
            <button key={id} onClick={() => scrollTo(id)} style={{
              background: 'none', border: 'none', color: '#9CA3AF', fontSize: 'var(--showroom-text-13, 13px)',
              fontWeight: 500, cursor: 'pointer', textTransform: 'capitalize'
            }}>{id.replace('-', ' ')}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="landing-menu-toggle" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
          <Link to="/login" style={{
            background: '#0066FF', color: 'white', border: 'none',
            borderRadius: 8, padding: '8px 18px', fontSize: 'var(--showroom-text-13, 13px)',
            fontWeight: 700, cursor: 'pointer', textDecoration: 'none',
            display: 'inline-flex', alignItems: 'center'
          }}>Get Started</Link>
        </div>
      </div>
      {menuOpen && <div className="landing-mobile-menu">{['features', 'voice-agent', 'calculator', 'charging-stations', 'contact'].map(id => <button key={id} onClick={() => scrollTo(id)}>{id.replace('-', ' ')}</button>)}</div>}
    </motion.nav>
  );
}

// ============================================================
// HERO — Fade + Slide Up
// ============================================================
// ============================================================
// FEATURES — Staggered cards from bottom
// ============================================================
function Features() {
  const items = [
    { icon: '🎙️', title: 'Talk to EVA', desc: 'Ask EV questions by voice when calling is available.', color: '#3B82F6' },
    { icon: '💬', title: 'EV chat assistance', desc: 'Ask about models, range, battery care and ownership.', color: '#22D3EE' },
    { icon: '📅', title: 'Test-drive requests', desc: 'Choose an EV and request a test drive. The showroom confirms your slot.', color: '#34D399' },
    { icon: '⚡', title: 'Compare your options', desc: 'Compare vehicle specifications before making your shortlist.', color: '#FBBF24' },
    { icon: '🔋', title: 'Charging Support', desc: 'Resolve everyday battery, charging, and station questions around the clock.', color: '#A78BFA' },
    { icon: '📊', title: 'Plan your budget', desc: 'Estimate your monthly EMI using your own quotation and loan terms.', color: '#F472B6' },
    { icon: '🔗', title: 'Showroom assistance', desc: 'Send a question to the showroom team for personal assistance.', color: '#FB923C' },
    { icon: '🕐', title: 'Charging locations', desc: 'Find nearby charging stations and check reported connector details.', color: '#2DD4BF' },
  ];

  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });

  return (
    <section id="features" className="feature-showcase">
      <motion.div className="feature-showcase__orb feature-showcase__orb--one" animate={{ x: [0, 70, 0], y: [0, -35, 0] }} transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div className="feature-showcase__orb feature-showcase__orb--two" animate={{ x: [0, -60, 0], y: [0, 45, 0] }} transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }} />
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>

        {/* Header */}
        <AnimatedSection className="feature-showcase__header">
          <div className="feature-showcase__label"><span />Explore EV ownership<span /></div>
          <h2>Your next electric journey.<br /><em>Made easier.</em></h2>
          <p>Explore vehicles, plan charging and financing, and connect with the showroom when you are ready.</p>
        </AnimatedSection>

        {/* Staggered grid */}
        <motion.div
          ref={ref}
          initial="hidden"
          animate={inView ? 'visible' : 'hidden'}
          className="feature-showcase__grid"
        >
          {items.map(({ icon, title, desc, color }, index) => (
            <motion.div
              key={title}
              custom={index}
              variants={featureCardVariants}
              whileHover={{ y: -10, scale: 1.015, transition: { duration: 0.25 } }}
              className="feature-showcase__card"
              style={{ '--feature-color': color }}
            >
              <div className="feature-showcase__number">{String(index + 1).padStart(2, '0')}</div>
              <motion.div className="feature-showcase__icon" whileHover={{ rotate: [0, -7, 7, 0], scale: 1.08 }}>{icon}</motion.div>
              <h3>{title}</h3>
              <p>{desc}</p>
              <div className="feature-showcase__line" />
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// ============================================================
// HOW IT WORKS — Cards slide up with stagger
// ============================================================
function HowItWorks() {
  const steps = [
    { num: '01', icon: '💬', title: 'Explore and ask', desc: 'Browse models and ask about the features that matter to you.', color: '#32B7FF' },
    { num: '02', icon: '🧠', title: 'Compare and plan', desc: 'Compare specifications, estimate your EMI and check charging options.', color: '#A78BFA' },
    { num: '03', icon: '✅', title: 'Request a test drive', desc: 'Submit your preferred time. The showroom team confirms the next step.', color: '#35E6A7' },
  ];

  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-12% 0px -12% 0px' });

  return (
    <section id="how-it-works" className="how-showcase">
      <motion.div
        className="how-showcase__orb how-showcase__orb--one"
        animate={{ x: [0, 70, 0], y: [0, -34, 0], scale: [1, 1.12, 1] }}
        transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="how-showcase__orb how-showcase__orb--two"
        animate={{ x: [0, -55, 0], y: [0, 42, 0], scale: [1.08, 0.92, 1.08] }}
        transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div ref={ref} className="how-showcase__inner">

        <AnimatedSection className="how-showcase__header">
          <div className="how-showcase__label"><span />How It Works<span /></div>
          <h2>
            From exploring to a test drive in{' '}
            <span>3 steps</span>
          </h2>
          <p>Take the next step at your own pace.</p>
        </AnimatedSection>

        <motion.div
          className="how-showcase__grid"
          initial="hidden"
          animate={inView ? 'visible' : 'hidden'}
        >
          <motion.div
            className="how-showcase__connector"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={inView ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0 }}
            transition={{ duration: 1.15, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
          />
          {steps.map(({ num, icon, title, desc, color }, index) => (
            <motion.div
              key={num}
              custom={index}
              variants={processCardVariants}
              whileHover={{ y: -12, scale: 1.018, rotateX: -1.5, transition: { duration: 0.28 } }}
              className="how-showcase__card"
              style={{ '--step-color': color }}
            >
              <div className="how-showcase__topline"><span>STEP</span><strong>{num}</strong></div>
              <motion.div
                className="how-showcase__icon"
                animate={inView ? { y: [0, -7, 0], rotate: [0, -3, 3, 0] } : {}}
                transition={{ duration: 3.6 + index * 0.35, repeat: Infinity, ease: 'easeInOut', delay: index * 0.4 }}
              >
                {icon}
              </motion.div>
              <h3>{title}</h3>
              <p>{desc}</p>
              <div className="how-showcase__signal"><i /><i /><i /></div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// ============================================================
// VOICE AGENT SECTION — Left slides in, right slides in
// ============================================================
function VoiceAgentSection() {
  const capabilities = [
    'Ask how to request a test drive',
    'Understand model range and reference prices',
    'Understand charging and battery basics',
    'Ask the showroom about service support',
    'Plan the next step in your EV journey',
    'Contact the showroom for personal assistance',
  ];

  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-12% 0px -12% 0px' });

  return (
    <section id="voice-agent" className="voice-showcase">
      <motion.div
        className="voice-showcase__halo"
        style={{ x: '-50%', y: '-50%' }}
        animate={{ scale: [0.94, 1.08, 0.94], opacity: [0.34, 0.58, 0.34], rotate: [0, 8, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="voice-showcase__rings"><i /><i /><i /></div>

      <div className="voice-showcase__inner" ref={ref}>

        {/* Header */}
        <AnimatedSection className="voice-showcase__header">
          <div className="voice-showcase__badge">
            <span />
            {VOICE_AGENT_ID ? 'Voice assistance' : 'Voice assistant'}
          </div>
          <h2>
            Talk to our AI Agent —{' '}
            <span>Right Now</span>
          </h2>
          <p>
            Ask EV questions naturally. Microphone access starts only when you choose to call.
          </p>
        </AnimatedSection>

        <div className="voice-showcase__layout">

          {/* Widget — slides from left */}
          <motion.div
            variants={fadeLeft}
            initial="hidden"
            animate={inView ? 'visible' : 'hidden'}
            whileHover={{ y: -7, rotateY: 1.2, transition: { duration: 0.3 } }}
            className="voice-showcase__widget"
          >
            <div style={{ padding: '16px 20px', background: 'rgba(0,102,255,0.06)', borderBottom: '1px solid rgba(255,107,0,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 40, height: 40, background: 'rgba(0,102,255,0.15)', border: '1px solid rgba(255,107,0,0.3)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🎙️</div>
                <div>
                  <div style={{ fontWeight: 700, color: 'white', fontSize: 'var(--showroom-text-14, 14px)' }}>TataEV Voice Agent</div>
                  <div style={{ fontSize: 'var(--showroom-text-10, 10px)', color: '#87B9FF' }}>EV voice assistance</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 7, height: 7, background: '#00FF88', borderRadius: '50%', animation: 'pulse 2s infinite', display: 'inline-block' }} />
                <span style={{ fontSize: 'var(--showroom-text-10, 10px)', color: '#00FF88' }}>{VOICE_AGENT_ID ? 'Voice enabled' : 'Use chat for assistance'}</span>
              </div>
            </div>
            <div style={{ padding: 20, background: '#080C14', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 3, height: 48 }}>
                {[30,55,80,60,90,45,70,85,40,65,50,75,35,90,60].map((h, i) => (
                  <div key={i} style={{ width: 3, borderRadius: 2, background: `rgba(0,102,255,${0.35 + (h/100)*0.65})`, height: h * 0.48, animation: `barwave ${0.9+(i%3)*0.2}s ease-in-out infinite`, animationDelay: `${i*0.08}s`, transformOrigin: 'center' }} />
                ))}
              </div>
              <p style={{ fontSize: 'var(--showroom-text-12, 12px)', color: '#6B7280', margin: 0 }}>{VOICE_AGENT_ID ? 'Open the microphone button, then choose “Start call”' : 'Voice calls are not available yet. Use the chat assistant for EV questions.'}</p>
            </div>
          </motion.div>

          {/* Capabilities — slides from right */}
          <motion.div
            variants={fadeRight}
            initial="hidden"
            animate={inView ? 'visible' : 'hidden'}
            className="voice-showcase__copy"
          >
            <h3 style={{ fontSize: 'clamp(22px,3vw,32px)', fontWeight: 800, color: 'white', marginBottom: 24 }}>
              Just speak naturally —<br /><span style={{ color: '#9CA3AF' }}>explore EV ownership together</span>
            </h3>
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              animate={inView ? 'visible' : 'hidden'}
              style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 28 }}
            >
              {capabilities.map((cap, i) => (
                <motion.div key={i} variants={staggerItem} whileHover={{ x: 7 }} className="voice-showcase__capability">
                  <span>✓</span>
                  <span style={{ fontSize: 'var(--showroom-text-14, 14px)', color: '#D1D5DB' }}>{cap}</span>
                </motion.div>
              ))}
            </motion.div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
              {[['Voice','Optional service'],['Chat','EV guidance'],['Team','Human follow-up']].map(([v,l]) => (
                <div key={l} style={{ background: '#0D1422', border: '1px solid #1A2540', borderRadius: 12, padding: 14, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: '#87B9FF' }}>{v}</div>
                  <div style={{ fontSize: 'var(--showroom-text-10, 10px)', color: '#6B7280', marginTop: 3 }}>{l}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// EV LOAN EMI CALCULATOR — Scale + Fade
// ============================================================
function CostCalculator() {
  const defaults = { vehiclePrice: 1499000, downPayment: 299800, interestRate: 9.25, tenureYears: 5 };

  const [form, setForm] = useState(defaults);
  const [result, setResult] = useState(() => calculateEmi(defaults));
  const [calculationError, setCalculationError] = useState('');
  const [calculationKey, setCalculationKey] = useState(0);
  const set = key => event => setForm(previous => ({ ...previous, [key]: event.target.value }));
  const fmt = value => Math.round(Number(value) || 0).toLocaleString('en-IN');

  const calculate = () => {
    const next = calculateEmi(form);
    if (!next) { setCalculationError('Enter a valid vehicle price, a down payment within that price, and an annual rate from 0 to 100%. The previous estimate remains below.'); return; }
    setCalculationError('');
    setResult(next);
    setCalculationKey(key => key + 1);
  };

  const setDownPaymentPercent = (percent) => {
    const vehiclePrice = Math.max(Number(form.vehiclePrice) || 0, 0);
    setForm(previous => ({ ...previous, downPayment: Math.round(vehiclePrice * percent / 100) }));
  };

  const inputStyle = {
    width: '100%', background: '#080C14', border: '1px solid #24324D', borderRadius: 10,
    padding: '12px 42px 12px 34px', color: 'white', fontSize: 'var(--showroom-text-14, 14px)', outline: 'none', boxSizing: 'border-box',
  };

  const numberInput = (label, key, prefix, suffix, step = 1) => (
    <div style={{ marginBottom: 17 }}>
      <label htmlFor={`emi-${key}`} style={{ display: 'block', fontSize: 'var(--showroom-text-12, 12px)', color: '#CBD5E1', marginBottom: 7, fontWeight: 600 }}>{label}</label>
      <div style={{ position: 'relative' }}>
        {prefix && <span style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#00D4FF', fontSize: 'var(--showroom-text-14, 14px)', fontWeight: 800 }}>{prefix}</span>}
        <input id={`emi-${key}`} type="number" value={form[key]} onChange={set(key)} min={0} step={step} style={inputStyle} />
        {suffix && <span style={{ position: 'absolute', right: 13, top: '50%', transform: 'translateY(-50%)', color: '#7C8AA5', fontSize: 'var(--showroom-text-11, 11px)' }}>{suffix}</span>}
      </div>
    </div>
  );

  return (
    <section id="calculator" style={{ padding: '96px 24px', background: '#050810' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>

        <AnimatedSection style={{ textAlign: 'center', marginBottom: 48 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, background: 'rgba(0,102,255,0.1)', border: '1px solid rgba(0,102,255,0.25)', borderRadius: 20, padding: '5px 14px', marginBottom: 14 }}>
            <span>🧮</span>
            <span style={{ fontSize: 'var(--showroom-text-11, 11px)', fontWeight: 700, color: '#60A5FA', letterSpacing: '0.1em', textTransform: 'uppercase' }}>EV EMI Calculator</span>
          </div>
          <h2 style={{ fontSize: 'clamp(28px,4vw,44px)', fontWeight: 800, color: 'white', marginBottom: 12 }}>
            Plan your EV with a{' '}
            <span style={{ background: 'linear-gradient(135deg,#0066FF,#00D4FF)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>clear monthly EMI</span>
          </h2>
          <p style={{ fontSize: 'var(--showroom-text-15, 15px)', color: '#9CA3AF' }}>Enter your dealer quotation and loan details to get an instant, transparent estimate.</p>
        </AnimatedSection>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 22, alignItems: 'stretch' }}>
          <AnimatedSection variants={fadeLeft} style={{ background: '#0D1422', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 18, padding: 'clamp(20px,3vw,30px)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
              <span style={{ fontSize: 24 }}>🚙</span>
              <div><div style={{ fontWeight: 700, color: 'white', fontSize: 'var(--showroom-text-15, 15px)' }}>Loan details</div><div style={{ fontSize: 'var(--showroom-text-11, 11px)', color: '#7C8AA5' }}>Example values shown. Enter your actual dealer quote and lender terms.</div></div>
            </div>
            {numberInput('EV on-road price', 'vehiclePrice', '₹', null, 1000)}
            {numberInput('Down payment', 'downPayment', '₹', null, 1000)}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '-7px 0 18px' }}>
              {[10, 20, 30].map(percent => (
                <button key={percent} type="button" onClick={() => setDownPaymentPercent(percent)} style={{
                  background: 'rgba(0,102,255,0.1)', border: '1px solid rgba(96,165,250,0.25)', color: '#93C5FD',
                  padding: '6px 12px', borderRadius: 999, fontSize: 'var(--showroom-text-11, 11px)', fontWeight: 700, cursor: 'pointer',
                }}>{percent}% down</button>
              ))}
            </div>
            {numberInput('Annual interest rate', 'interestRate', null, '% p.a.', 0.05)}
            <div style={{ marginBottom: 20 }}>
              <label htmlFor="emi-tenure" style={{ display: 'block', fontSize: 'var(--showroom-text-12, 12px)', color: '#CBD5E1', marginBottom: 7, fontWeight: 600 }}>Loan tenure</label>
              <select id="emi-tenure" value={form.tenureYears} onChange={set('tenureYears')} style={{ ...inputStyle, paddingLeft: 13, cursor: 'pointer' }}>
                {[1, 2, 3, 4, 5, 6, 7].map(year => <option key={year} value={year}>{year} year{year > 1 ? 's' : ''} ({year * 12} months)</option>)}
              </select>
            </div>
            {calculationError && <p role="alert" style={{color:'#ffc28e',fontSize:14,marginBottom:12}}>{calculationError}</p>}
            <motion.button
              type="button" onClick={calculate}
              whileHover={{ scale: 1.02, boxShadow: '0 0 38px rgba(0,102,255,0.5)' }} whileTap={{ scale: 0.98 }}
              style={{ width: '100%', background: 'linear-gradient(135deg,#0066FF,#0044CC)', color: 'white', border: 'none', borderRadius: 11, padding: '14px 20px', fontSize: 'var(--showroom-text-15, 15px)', fontWeight: 800, cursor: 'pointer', boxShadow: '0 0 24px rgba(0,102,255,0.3)' }}
            >Calculate my EMI</motion.button>
          </AnimatedSection>

          <AnimatedSection variants={fadeRight} style={{ background: 'linear-gradient(145deg,#0E1829,#0A101C)', border: '1px solid rgba(0,102,255,0.28)', borderRadius: 18, padding: 'clamp(20px,3vw,30px)', boxShadow: '0 24px 70px rgba(0,0,0,0.28)' }}>
            <motion.div key={calculationKey} initial={{ opacity: 0.55, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
              <div style={{ color: '#7C8AA5', fontSize: 'var(--showroom-text-11, 11px)', fontWeight: 800, letterSpacing: '0.12em', marginBottom: 8 }}>ESTIMATED MONTHLY EMI</div>
              <div style={{ fontSize: 'clamp(34px,5vw,54px)', fontWeight: 900, color: 'white', lineHeight: 1.1 }}>₹{fmt(result.monthlyEmi)}</div>
              <div style={{ color: '#8EA0BE', fontSize: 'var(--showroom-text-12, 12px)', marginTop: 8 }}>for {result.months} months at {result.annualRate}% p.a.</div>

              <div style={{ height: 10, display: 'flex', borderRadius: 999, overflow: 'hidden', background: '#1A2540', margin: '26px 0 10px' }}>
                <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(result.downPaymentPercent, 100)}%` }} transition={{ duration: 0.7 }} style={{ background: '#00D4FF' }} />
                <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(100 - result.downPaymentPercent, 0)}%` }} transition={{ duration: 0.7 }} style={{ background: '#0066FF' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#7C8AA5', fontSize: 'var(--showroom-text-10, 10px)', marginBottom: 24 }}>
                <span><b style={{ color: '#00D4FF' }}>●</b> Down payment {result.downPaymentPercent.toFixed(0)}%</span>
                <span><b style={{ color: '#0066FF' }}>●</b> Financed {(100 - result.downPaymentPercent).toFixed(0)}%</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
                {[
                  ['Loan amount', `₹${fmt(result.loanAmount)}`],
                  ['Total interest', `₹${fmt(result.totalInterest)}`],
                  ['Loan repayment', `₹${fmt(result.totalLoanPayment)}`],
                  ['Total outflow', `₹${fmt(result.totalOutflow)}`],
                ].map(([label, value]) => (
                  <div key={label} style={{ background: 'rgba(5,8,16,0.62)', border: '1px solid #1A2943', borderRadius: 11, padding: '13px 14px' }}>
                    <div style={{ color: '#75839C', fontSize: 'var(--showroom-text-10, 10px)', marginBottom: 5 }}>{label}</div>
                    <div style={{ color: 'white', fontSize: 'var(--showroom-text-15, 15px)', fontWeight: 800 }}>{value}</div>
                  </div>
                ))}
              </div>

              <p style={{ color: '#5F6D84', fontSize: 'var(--showroom-text-10, 10px)', lineHeight: 1.6, margin: '16px 0 0' }}>Indicative estimate only. Final EMI, fees and eligibility depend on the lender, credit profile and dealer quotation.</p>
            </motion.div>
          </AnimatedSection>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// TESTIMONIALS — Cards slide up with stagger
// ============================================================
function OwnershipGuide() {
  const data = [
    { name: 'Choose your EV', title: 'Before you decide', init: 'EV', text: 'Compare range, charging options and warranty terms against your daily driving needs.', metric: 'EV guidance' },
    { name: 'Speak to the showroom', title: 'Personal assistance', init: 'SA', text: 'Send your questions and preferred contact details so the showroom can review your enquiry.', metric: 'Showroom support' },
    { name: 'Experience the vehicle', title: 'Your next step', init: 'TD', text: 'Request a test drive and wait for the showroom to confirm your preferred time.', metric: 'Test-drive request' },
  ];

  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });

  return (
    <section style={{ padding: '96px 24px', background: '#050810' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <AnimatedSection style={{ textAlign: 'center', marginBottom: 48 }}>
          <div style={{ fontSize: 'var(--showroom-text-11, 11px)', fontWeight: 700, color: '#00D4FF', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 12 }}>Ownership guide</div>
          <h2 style={{ fontSize: 'clamp(28px,4vw,44px)', fontWeight: 800, color: 'white' }}>Make your next EV decision with confidence</h2>
        </AnimatedSection>

        <motion.div
          ref={ref}
          variants={staggerContainer}
          initial="hidden"
          animate={inView ? 'visible' : 'hidden'}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 20 }}
        >
          {data.map(({ name, title, init, text, metric }) => (
            <motion.div
              key={name}
              variants={staggerItem}
              whileHover={{ y: -5, transition: { duration: 0.2 } }}
              style={{ background: '#0D1422', border: '1px solid #1A2540', borderRadius: 16, padding: 24 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 40, height: 40, background: 'linear-gradient(135deg,#0066FF,#00D4FF)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: 'white', fontSize: 'var(--showroom-text-13, 13px)' }}>{init}</div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'white', fontSize: 'var(--showroom-text-13, 13px)' }}>{name}</div>
                    <div style={{ fontSize: 'var(--showroom-text-11, 11px)', color: '#6B7280' }}>{title}</div>
                  </div>
                </div>
                <div style={{ background: 'rgba(0,255,136,0.1)', border: '1px solid rgba(0,255,136,0.2)', borderRadius: 20, padding: '3px 10px', fontSize: 'var(--showroom-text-10, 10px)', color: '#00FF88', alignSelf: 'flex-start', whiteSpace: 'nowrap' }}>{metric}</div>
              </div>

              <p style={{ fontSize: 'var(--showroom-text-13, 13px)', color: '#D1D5DB', lineHeight: 1.7, marginTop: 8 }}>{text}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// ============================================================
// CHARGING — station directory and trip planning
// ============================================================

// ============================================================
// CONTACT — Fade Up
// ============================================================
function Contact() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', message: '' });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [savedData, setSavedData] = useState(null);
  const [error, setError] = useState('');

  const set = k => e => setForm(p => ({ ...p, [k]: e.target.value }));

  const handleSubmit = async (e) => {
  e.preventDefault();
  setLoading(true);
  setError('');

  try {
    const { data } = await API.post('/enquiry', form);
    if (!data.success) throw new Error('Enquiry was not saved');

    setSavedData({ ...form });
    setSent(true);
    setForm({
      name: '',
      email: '',
      phone: '',
      company: '',
      message: '',
    });
  } catch (err) {
    console.error(err);
    setError(err.response?.data?.message || 'Message could not be saved. Please try again.');
  } finally {
    setLoading(false);
  }
};

  const iStyle = {
    width: '100%', background: '#080C14', border: '1px solid #1A2540',
    borderRadius: 8, padding: '11px 13px', color: 'white', fontSize: 'var(--showroom-text-13, 13px)',
    outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit',
  };

  return (
    <section id="contact" style={{ padding: '96px 24px', background: '#050810' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <AnimatedSection style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{ fontSize: 'var(--showroom-text-11, 11px)', fontWeight: 700, color: '#00D4FF', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 12 }}>Contact</div>
          <h2 style={{ fontSize: 'clamp(26px,4vw,40px)', fontWeight: 800, color: 'white', marginBottom: 10 }}>Ready to get started?</h2>
          <p style={{ fontSize: 'var(--showroom-text-15, 15px)', color: '#9CA3AF' }}>Ask our showroom team about an EV, a quotation or your next visit.</p>
        </AnimatedSection>

        <AnimatePresence mode="wait">
          {sent && savedData ? (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.4 }}
              style={{ background: 'rgba(0,255,136,0.05)', border: '1px solid rgba(0,255,136,0.2)', borderRadius: 16, padding: 32, textAlign: 'center' }}
            >
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 200, delay: 0.1 }} style={{ fontSize: 52, marginBottom: 12 }}>✅</motion.div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'white', marginBottom: 8 }}>Message Sent Successfully!</div>
              <div style={{ fontSize: 'var(--showroom-text-13, 13px)', color: '#9CA3AF', marginBottom: 20 }}>Thank you for contacting TataEV. Our team will reach out to you soon.</div>
              <button onClick={() => { setSent(false); setSavedData(null); }} style={{
                background: '#0066FF', color: 'white', border: 'none', borderRadius: 8,
                padding: '10px 24px', fontSize: 'var(--showroom-text-14, 14px)', fontWeight: 700, cursor: 'pointer',
              }}>Send Another Message</button>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              onSubmit={handleSubmit}
              style={{ background: '#0D1422', border: '1px solid #1A2540', borderRadius: 16, padding: 28 }}
            >
              <div className="contact-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--showroom-text-12, 12px)', color: '#9CA3AF', marginBottom: 5 }}>Full Name *</label>
                  <input required aria-label="Full name" placeholder="Your full name" value={form.name} onChange={set('name')} style={iStyle}
                    onFocus={e => e.target.style.borderColor='#0066FF'} onBlur={e => e.target.style.borderColor='#1A2540'} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--showroom-text-12, 12px)', color: '#9CA3AF', marginBottom: 5 }}>Phone Number</label>
                  <input aria-label="Phone number" type="tel" placeholder="+91 98765 43210" value={form.phone} onChange={set('phone')} style={iStyle}
                    onFocus={e => e.target.style.borderColor='#0066FF'} onBlur={e => e.target.style.borderColor='#1A2540'} />
                </div>
              </div>
              <div className="contact-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--showroom-text-12, 12px)', color: '#9CA3AF', marginBottom: 5 }}>Email Address *</label>
                  <input aria-label="Email address" required type="email" placeholder="arjun@gmail.com" value={form.email} onChange={set('email')} style={iStyle}
                    onFocus={e => e.target.style.borderColor='#0066FF'} onBlur={e => e.target.style.borderColor='#1A2540'} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--showroom-text-12, 12px)', color: '#9CA3AF', marginBottom: 5 }}>Company Name</label>
                  <input aria-label="Company name" placeholder="EV Dealership Pvt Ltd" value={form.company} onChange={set('company')} style={iStyle}
                    onFocus={e => e.target.style.borderColor='#0066FF'} onBlur={e => e.target.style.borderColor='#1A2540'} />
                </div>
              </div>
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: 'block', fontSize: 'var(--showroom-text-12, 12px)', color: '#9CA3AF', marginBottom: 5 }}>Message *</label>
                <textarea aria-label="Message" required rows={4} placeholder="Which EV are you interested in? Tell us how we can help."
                  value={form.message} onChange={set('message')}
                  style={{ ...iStyle, resize: 'none' }}
                  onFocus={e => e.target.style.borderColor='#0066FF'}
                  onBlur={e => e.target.style.borderColor='#1A2540'} />
              </div>
              {error && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 'var(--showroom-text-12, 12px)', color: '#F87171' }}>
                  ⚠️ {error}
                </motion.div>
              )}
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={!loading ? { scale: 1.02, boxShadow: '0 0 32px rgba(0,102,255,0.5)' } : {}}
                whileTap={!loading ? { scale: 0.98 } : {}}
                style={{
                  width: '100%', background: loading ? '#1A2540' : '#0066FF',
                  color: 'white', border: 'none', borderRadius: 10, padding: '13px',
                  fontSize: 'var(--showroom-text-15, 15px)', fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  boxShadow: loading ? 'none' : '0 0 24px rgba(0,102,255,0.3)',
                }}
              >
                {loading
                  ? <><div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /> Saving...</>
                  : '📨 Send Message'
                }
              </motion.button>
              <p style={{ textAlign: 'center', fontSize: 'var(--showroom-text-11, 11px)', color: '#374151', marginTop: 10 }}>
                 Your details are sent to the dealership team.
              </p>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

// ============================================================
// FOOTER — Fade Up
// ============================================================
function Footer() {
  return (
    <AnimatedSection>
      <footer style={{ background: '#050810', borderTop: '1px solid #1A2540', padding: '40px 24px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 18 }}>⚡</span>
            <span style={{ fontWeight: 800, color: 'white' }}>Tata<span style={{ color: '#00D4FF' }}>EV</span></span>
            <span style={{ color: '#374151', marginLeft: 8, fontSize: 'var(--showroom-text-12, 12px)' }}>Your EV showroom companion</span>
          </div>
          <div style={{ fontSize: 'var(--showroom-text-11, 11px)', color: '#374151', fontFamily: 'monospace' }}>
            © {new Date().getFullYear()} TataEV · EV guidance and showroom assistance
          </div>
        </div>
      </footer>
    </AnimatedSection>
  );
}

// ============================================================
// MAIN EXPORT
// ============================================================
export default function LandingPage() {
  useEffect(() => {
    if (window.location.hash === '#charging-stations') document.getElementById('charging-stations')?.scrollIntoView({ behavior: 'auto' });
  }, []);
  return (
    <div className="showroom-page" style={{ background: '#080C14', minHeight: '100vh' }}>
      <style>{`
        @keyframes spin    { to { transform: rotate(360deg); } }
        @keyframes pulse   { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes barwave { 0%,100%{transform:scaleY(0.3)} 50%{transform:scaleY(1)} }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #080C14; color: #E8EDF5; }
        input:focus, textarea:focus { outline: none; border-color: #0066FF !important; }
        input[type=number]::-webkit-outer-spin-button,
        input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; }
        @media (max-width: 768px) {
          .voice-layout, .calc-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>

      <Navbar />
      <Hero />
      <Features />
      <HowItWorks />
      <VoiceAgentSection />
      <CostCalculator />
      <OwnershipGuide />
      <ChargingStations />
      <EVExplorer />
      <EVComparator />
      <Contact />
      <Footer />
    </div>
  );
}
