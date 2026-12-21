import { useEffect, useState } from 'react'
const slides = [
  { image: 'shopping-aisle', title: 'Level Up Your Shopping Experience', text: 'A smarter cart. A happier grocery trip.', alt: 'Smiling shopper pushing a cart down a grocery aisle' },
  { image: 'shopping-budget', title: 'Take Full Control of Your Shopping Budget', text: 'Track every peso as you shop.', alt: 'Happy shopper checking his phone beside a grocery cart' },
  { image: 'shopping-checkout', title: 'Know Your Total Before You Pay', text: 'Walk up to the checkout with confidence.', alt: 'Smiling shopper with her phone at the checkout counter' }
]
export default function ShoppingHero({ onRegister, onLogin }) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setPlaying(!media.matches)
    const change = () => setPlaying(!media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setIndex(i => (i + 1) % slides.length), 6500)
    return () => clearInterval(timer)
  }, [playing])
  return <section className="shopping-hero" aria-label="Shopping inspiration" aria-roledescription="carousel">
    {slides.map((slide, i) => <div key={slide.image} className={`shopping-slide ${i === index ? 'is-current' : ''}`} aria-hidden={i !== index}>
      <img src={`/shopping/${slide.image}.webp`} alt={slide.alt} width="1152" height="1440" fetchPriority={i === 0 ? 'high' : 'low'} />
      <div className="shopping-shade" />
      <div className="shopping-copy"><span className="shopping-eyebrow">SHOP SMART. STAY IN CONTROL.</span><h1>{slide.title}</h1><p>{slide.text}</p></div>
    </div>)}
    <div className="shopping-actions"><button className="bg-primary-action" onClick={onRegister}>Create Account <span aria-hidden="true">↗</span></button><button className="bg-glass-action" onClick={onLogin}>Login</button></div>
    <div className="shopping-controls"><div className="shopping-dots">{slides.map((s, i) => <button key={s.image} aria-label={`Show shopping image ${i + 1}`} aria-current={index === i ? 'true' : undefined} onClick={() => { setIndex(i); setPlaying(false) }}><span className={index === i ? 'active' : ''} /></button>)}</div><button className="shopping-play" onClick={() => setPlaying(p => !p)}>{playing ? 'Pause slideshow' : 'Play slideshow'}</button></div>
  </section>
}
