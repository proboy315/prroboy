import { socials } from '../../lib/data';
import { onLink } from '../../lib/router';
import { useContent } from '../../lib/studioStore';
import Icon from '../Icon';

function Atom() {
  return <svg viewBox="-12 -11 24 22" fill="none" stroke="currentColor" aria-hidden="true">
    {[0,60,120].map(angle => <ellipse key={angle} rx="11" ry="4.3" transform={`rotate(${angle})`} />)}
    <circle r="2" fill="currentColor" stroke="none" />
  </svg>;
}

function Avatar({name}: {name:string}) {
  return <figure className="studio-avatar" onPointerMove={event=>{
    const box=event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--yaw',`${((event.clientX-box.left)/box.width-.5)*24}deg`);
    event.currentTarget.style.setProperty('--tilt',`${(.5-(event.clientY-box.top)/box.height)*20}deg`);
  }} onPointerLeave={event=>event.currentTarget.removeAttribute('style')}>
    <div className="studio-model">
      <img src="/images/proboy-studio.webp" width="1024" height="1024" alt={`Illustrated avatar of ${name} (ProBoy) with a developer laptop`} fetchPriority="high" />
      <div className="float-tile code-tile" aria-hidden="true"><svg viewBox="0 0 54 44" stroke="currentColor" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M13 12 3 22l10 10m28-20 10 10-10 10M32 5 22 39"/></svg></div>
      <div className="float-tile react-tile" aria-hidden="true"><Atom/></div>
      <div className="float-tile brace-tile" aria-hidden="true">{'{ }'}</div>
      <svg className="studio-rays" viewBox="0 0 70 62" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="5" aria-hidden="true"><path d="m6 33 8-25m9 34L51 9M36 54l28-9"/></svg>
      <span className="twinkle" aria-hidden="true">✦</span><span className="twinkle tiny" aria-hidden="true">✦</span>
    </div>
  </figure>;
}

const tools = ['React','Next.js','TypeScript','Node.js','Tailwind CSS','MongoDB','Shopify','JavaScript'];
function Stack() {
  return <div className="studio-stack" aria-hidden="true"><div>{[0,1].map(copy=><div key={copy}>{tools.map((tool,i)=><span key={tool}>
    {i===0?<Atom/>:i===4?<svg viewBox="0 0 54 32" fill="currentColor"><path d="M27 0Q16 0 13.5 11q4-6 10-4c4 1 7 9 17 9q11 0 13.5-11-4 6-10 4C40 8 37 0 27 0M13.5 16Q2.5 16 0 27q4-6 10-4c4 1 7 9 17 9q11 0 13.5-11-4 6-10 4-4-1-7-9-16.5-9"/></svg>:i===5?<svg viewBox="0 0 32 32" fill="currentColor"><path d="M16 0Q0 20 16 31Q32 20 16 0"/></svg>:<b>{['','N','TS','JS','','','S','JS'][i]}</b>}{tool}<i>✳</i>
  </span>)}</div>)}</div></div>;
}

export function HomeHero({onPlay}:{onPlay:()=>void}) {
  const c=useContent();
  return <section className="studio-cover" id="hero" data-edit-section="hero" aria-labelledby="studio-name">
    <div className="studio-stage">
      <div className="studio-copy">
        <p className="studio-status"><i/><span data-edit="hero-availability">{c.availability}</span></p>
        <h1 id="studio-name"><span data-edit="hero-name">{c.name}</span><em>.</em><span className="sr-only"> ({c.brand}) — Full-Stack Developer &amp; Frontend Engineer</span></h1>
        <p className="studio-role"><span aria-hidden="true">&lt;/&gt;</span> {c.role}</p>
        <p className="studio-lead" data-edit="hero-description">{c.heroDescription}</p>
        <div className="studio-actions">
          <a href="/#projects" onClick={onLink}>View My Work <Icon name="arrow" /></a>
          <button onClick={onPlay}><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" fill="none" strokeWidth="1.8"/><path fill="currentColor" d="M10 7.8 16.5 12 10 16.2Z"/></svg> Watch Intro</button>
        </div>
        <div className="studio-links"><span>Connect</span>{socials.filter(s=>['github','instagram','whatsapp','mail'].includes(s.id)).map(s=><a key={s.id} href={s.url} aria-label={s.label} title={s.label}><Icon name={s.id}/></a>)}</div>
      </div>
      <Avatar name={c.name}/>
    </div>
    <Stack/>
  </section>;
}
