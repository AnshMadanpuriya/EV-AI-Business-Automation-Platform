import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import useCarousel from '../../utils/useCarousel';

export default function Hero() {
  const slides = [
    {
      image: '/images/ev-city-drive.webp',
      navLabel: 'Intelligence',
      eyebrow: 'Built for the EV revolution',
      title: 'Intelligence that moves with you.',
      description: 'Compare electric vehicles, understand real-world range and turn every customer question into a confident next step.',
      metric: '24/7', metricLabel: 'AI EV guidance', accent: '#27D8FF',
    },
    {
      image: '/images/ev-mountain-drive.webp',
      navLabel: 'Freedom',
      eyebrow: 'Range without the guesswork',
      title: 'Go farther. Choose smarter.',
      description: 'Personalised range, charging and ownership insights help every driver find an EV that fits their life.',
      metric: 'EV', metricLabel: 'Ownership guidance', accent: '#74F0C2',
    },
    {
      image: '/images/ev-tunnel-drive.webp',
      navLabel: 'Automation',
      eyebrow: 'One connected experience',
      title: 'Turn interest into a booked drive.',
      description: 'EVA, WhatsApp, and n8n coordinate every lead—from the first question to a confirmed test drive and timely team follow-up.',
      metric: 'One flow', metricLabel: 'Lead to test drive', accent: '#A78BFA',
    },
  ];
  const heroRef = useRef(null);
  const reduceMotion = useReducedMotion();
  const carousel = useCarousel(slides.length, heroRef);
  const activeSlide = carousel.active;
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const visualY = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : 105]);
  const contentY = useTransform(scrollYProgress, [0, 1], [0, reduceMotion ? 0 : -72]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.72, 1], [1, 0.92, 0.12]);

  useEffect(() => {
    // All three local WebP images total about 210kB; preload to avoid blank swipe frames.
    slides.forEach(item => { const image = new Image(); image.decoding = 'async'; image.src = item.image; });
  }, []);

  const scrollTo = (id) => {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: 'smooth' });
  };

  const slide = slides[activeSlide];
  return (
    <section ref={heroRef} className="premium-hero" aria-label="Electric vehicle showcase" aria-roledescription="carousel" data-paused={carousel.suspended} {...carousel.gestureHandlers} onKeyDown={event => { if (event.target !== event.currentTarget) return; if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); carousel.select(activeSlide + (event.key === 'ArrowRight' ? 1 : -1)); } }} tabIndex={0}>
      <motion.div className="premium-hero__visual" style={{ y: visualY }}>
        <AnimatePresence mode="sync">
          <motion.div
            key={slide.image}
            className="premium-hero__image"
            style={{ backgroundImage: `url(${slide.image})` }}
            initial={{
              opacity: 0,
              scale: reduceMotion ? 1 : 1.035,
              x: reduceMotion ? 0 : activeSlide % 2 === 0 ? '.5%' : '-.5%',
            }}
            animate={{ opacity: 1, scale: reduceMotion ? 1 : 1.01, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: 1.05, ease: 'easeInOut' },
              scale: { duration: reduceMotion ? 0 : 3, ease: 'linear' },
              x: { duration: reduceMotion ? 0 : 3, ease: 'linear' },
            }}
          />
        </AnimatePresence>
      </motion.div>
      <div className="premium-hero__shade" />
      <div className="premium-hero__road-glow" style={{ '--slide-accent': slide.accent }} />

      <motion.div className="premium-hero__content" style={{ y: contentY, opacity: contentOpacity }}>
        <div className="premium-hero__copy">
          <div className="premium-hero__text-stack">
            {slides.map((item,index) => <div key={item.image} className={`premium-hero__text-slide ${index === activeSlide ? 'is-active' : ''}`} aria-hidden={index !== activeSlide}>
              <div className="premium-hero__eyebrow"><span />{item.eyebrow}</div>
              <h1>{item.title}</h1>
              <p>{item.description}</p>
            </div>)}
          </div>
          <div className="premium-hero__actions">
            <button type="button" onClick={() => scrollTo('ev-explorer')} className="premium-hero__primary">Explore EVs <span>↗</span></button>
            <button type="button" onClick={() => window.dispatchEvent(new Event('ev:open-voice'))} className="premium-hero__secondary">Talk to EVA <span className="premium-hero__pulse" /></button>
          </div>
        </div>

        <div className="premium-hero__footer">
          <motion.div
              key={`${slide.metric}-${slide.metricLabel}`}
              className="premium-hero__metric"
              initial={{ opacity: 0, x: reduceMotion ? 0 : -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 1.1, ease: 'easeInOut' }}
            >
              <strong>{slide.metric}</strong><span>{slide.metricLabel}</span>
            </motion.div>
          <div className="premium-hero__nav" aria-label="Hero slides">
            {slides.map((item, index) => (
              <button key={item.image} type="button" onClick={() => carousel.select(index)} className={index === activeSlide ? 'is-active' : ''} aria-label={`Show slide ${index + 1}: ${item.navLabel}`} aria-current={index === activeSlide ? 'true' : undefined}>
                <span>{String(index + 1).padStart(2, '0')} <b>{item.navLabel}</b></span><i />
              </button>
            ))}
          </div>
          <div className="premium-hero__scroll">Scroll to discover <span>↓</span></div>
        </div>
      </motion.div>
    </section>
  );
}

