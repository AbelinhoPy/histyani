import { useState } from 'react';
import { BookOpen, Check, ChevronDown, CircleHelp, Dices, Mic } from 'lucide-react';
import { bolillas, questions } from '../data/anatomyData.json';
import { completions } from '../data/anatomyCompletions';
import examBank from '../data/anatomyExamBank.json';
import bolillaQuestions from '../data/anatomyBolillaQuiz.json';

const storageKey = 'histyani_anatomia_oral_v1';
const levels = [['repasar', 'Repasar'], ['parcial', 'Me faltó algo'], ['dominado', 'Lo expliqué']];
const maps = [
  { title:'Colon · recorrido proximal a distal', bolilla:1, steps:['Ciego', 'Ascendente', 'Flexura hepática', 'Transverso', 'Flexura esplénica', 'Descendente', 'Sigmoide'] },
  { title:'Faringe · de superior a inferior', bolilla:3, steps:['Nasofaringe', 'Orofaringe', 'Laringofaringe', 'Esófago'] },
  { title:'Meninges · desde el hueso hacia el encéfalo', bolilla:4, steps:['Duramadre', 'Aracnoides', 'Espacio subaracnoideo · LCR', 'Piamadre'] },
  { title:'Rama radial · trayecto simplificado', bolilla:5, steps:['Bifurcación braquial', 'Antebrazo lateral', 'Tabaquera anatómica', 'Arco palmar profundo'] },
  { title:'Corteza cerebelosa · superficie a profundidad', bolilla:6, steps:['Molecular', 'Purkinje', 'Granulosa'] },
  { title:'Árbol bronquial · de proximal a distal', bolilla:8, steps:['Tráquea', 'Bronquios principales', 'Lobares', 'Segmentarios', 'Bronquiolos'] },
  { title:'Corazón · válvulas en el sentido de la sangre', bolilla:9, steps:['Tricúspide', 'Pulmonar', 'Pulmones', 'Mitral', 'Aórtica'] },
  { title:'Intestino grueso · referencias distales', bolilla:13, steps:['Descendente', 'Sigmoide', 'Recto', 'Conducto anal'] },
  { title:'Uréter · puntos de estrechamiento', bolilla:14, steps:['Unión pieloureteral', 'Cruce del borde pélvico', 'Unión ureterovesical'] },
  { title:'Parótida · conducto excretor', bolilla:15, steps:['Parótida', 'Cruza masetero', 'Perfora buccinador', 'Vestíbulo · segundo molar superior'] },
  { title:'Órbita · tres pasos hacia la cavidad', bolilla:16, steps:['Conducto óptico · II', 'Fisura superior · III, IV, V1 y VI', 'Fisura inferior · ramos de V2'] },
  { title:'Esófago · referencias vertebrales', bolilla:17, steps:['Comienzo · C6', 'Hiato · T10', 'Cardias · alrededor de T11'] },
  { title:'Pericardio · de externo a interno', bolilla:18, steps:['Fibroso', 'Seroso parietal', 'Cavidad pericárdica', 'Seroso visceral'] },
  { title:'Cápsula interna · relaciones en corte', bolilla:19, steps:['Brazo anterior · caudado / lentiforme', 'Rodilla', 'Brazo posterior · tálamo / lentiforme'] },
  { title:'Muñeca · dos pasos palmares', bolilla:20, steps:['Túnel carpiano · mediano y nueve tendones', 'Guyon · nervio y arteria cubitales'] },
  { title:'Intercostal · orden de superior a inferior', bolilla:21, steps:['Vena', 'Arteria', 'Nervio'] },
  { title:'Escaleno anterior · relaciones vasculares', bolilla:22, steps:['Vena subclavia por delante', 'Escaleno anterior', 'Arteria subclavia y plexo entre escalenos'] },
  { title:'Vía espermática · salida del testículo', bolilla:23, steps:['Túbulos seminíferos', 'Túbulos rectos', 'Rete testis', 'Conductillos eferentes', 'Epidídimo'] },
  { title:'Celda parotídea · superficial a profundo', bolilla:24, steps:['Nervio facial', 'Vena retromandibular', 'Carótida externa'] },
  { title:'Hilios y vía urinaria', bolilla:2, steps:['Papila renal', 'Cáliz menor', 'Cáliz mayor', 'Pelvis renal', 'Uréter'] },
  { title:'Plexo braquial', bolilla:7, steps:['Raíces C5–T1', 'Troncos', 'Divisiones', 'Fascículos', 'Ramas terminales'] },
  { title:'Arteria femoral', bolilla:10, steps:['Ilíaca externa', 'Ligamento inguinal', 'Triángulo femoral', 'Conducto aductor', 'Hiato → poplítea'] },
  { title:'Vías biliares', bolilla:11, steps:['Hepáticos derecho e izquierdo', 'Hepático común', 'Unión con cístico', 'Colédoco', 'Duodeno'] },
  { title:'Fosa poplítea · profundidad', bolilla:12, steps:['Nervio tibial', 'Vena poplítea', 'Arteria poplítea'] },
  { title:'Trompa uterina · desde el útero', bolilla:25, steps:['Porción uterina', 'Istmo', 'Ampolla', 'Infundíbulo y fimbrias'] },
];
const quiet = 'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50';
const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800';

function remembered() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved;
  } catch { /* Disabled storage still allows practice during this visit. */ }
  return {};
}

function shuffled(values) {
  const copy = [...values];
  for (let i=copy.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]] = [copy[j],copy[i]];
  }
  return copy;
}

function Quiz({initialBolilla}) {
  const [unit, setUnit] = useState(String(initialBolilla));
  const [size, setSize] = useState('25');
  const [seenByUnit, setSeenByUnit] = useState({});
  const [round, setRound] = useState([]);
  const [picks, setPicks] = useState([]);
  const [position, setPosition] = useState(0);
  function start(pool) {
    setRound(shuffled(pool).map(q => ({...q, choices: shuffled(q.a.map((label,i)=>({label, correct:i===q.c})))})));
    setPicks([]);
    setPosition(0);
  }
  const current=round[position];
  const mistakes=round.filter((q,i)=>!picks[i]);
  const eligible = unit === 'mezcladas' ? bolillaQuestions
    : Number(unit) ? bolillaQuestions.filter(q => q.bolilla === Number(unit))
    : questions.filter(q => q.unit === unit);
  const seen = seenByUnit[unit] ?? [];
  const remaining = eligible.filter(q => !seen.includes(q.q));
  function startNewRound() {
    if (size === 'all') {
      start(eligible);
      return;
    }
    if (!remaining.length) setSeenByUnit(prev => ({...prev, [unit]:[]}));
    start(shuffled(remaining.length ? remaining : eligible).slice(0, Number(size)));
  }
  if (!current) return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold">Selección múltiple</h2>
      <p className="mt-1 text-sm text-slate-600">Cada bolilla tiene 50 o 51 preguntas. Practicá toda la bolilla o por tandas sin repetir hasta recorrer el banco elegido.</p>
      <label className="mt-4 block text-sm font-semibold" htmlFor="anat-unit">Banco de práctica</label>
      <select className={quiet+' mt-2 mr-2'} id="anat-unit" value={unit} onChange={e=>{setUnit(e.target.value);if(!Number(e.target.value)&&size==='all')setSize('25');}}>
        {bolillas.map(b=><option key={b.id} value={b.id}>Bolilla {String(b.id).padStart(2,'0')}</option>)}
        <option value="mezcladas">Mezclar las 25 bolillas</option>
        <optgroup label="Bancos complementarios">
          {['Mesa de examen','Miembro superior'].map(name=><option key={name}>{name}</option>)}
        </optgroup>
      </select>
      <label className="mt-3 block text-sm font-semibold" htmlFor="anat-round-size">Preguntas por ronda</label>
      <select className={quiet+' mt-2 mr-2'} id="anat-round-size" value={size==='all'&&!Number(unit)?'25':size} onChange={e=>setSize(e.target.value)}>
        <option value="15">15 preguntas</option>
        <option value="25">25 preguntas</option>
        {Number(unit)>0 && <option value="all">Toda la bolilla</option>}
      </select>
      <button type="button" className={primary+' mt-2'} onClick={startNewRound}>Empezar ronda</button>
      <p className="mt-2 text-sm text-slate-600" aria-live="polite">
        {eligible.length} preguntas disponibles · {remaining.length} pendientes en este recorrido
      </p>
      {round.length>0 && <div className="mt-5 rounded-xl bg-indigo-50 p-4" role="status">
        <strong>{round.length-mistakes.length} de {round.length} correctas</strong>
        {mistakes.length>0 && <button className={quiet+' ml-3'} onClick={()=>start(mistakes)}>Reintentar falladas</button>}
        {mistakes.length>0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{mistakes.map(q=><li key={q.q}>{q.q}</li>)}</ul>}
      </div>}
    </section>
  );
  const answered=picks.length>position;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">{current.bolilla ? `Bolilla ${current.bolilla} · ${current.topic}` : current.unit} · Pregunta {position+1} de {round.length}</p>
        <button className={quiet} onClick={()=>{setRound([]);setPicks([]);setPosition(0);}}>Cambiar selección</button>
      </div>
      <h2 className="my-3 text-lg font-bold">{current.q}</h2>
      <div className="grid gap-2">
        {current.choices.map(option=><button key={option.label} disabled={answered}
          onClick={()=>{
            setPicks([...picks,option.correct]);
            if (!seen.includes(current.q)) setSeenByUnit(prev => ({...prev,[unit]:[...seen,current.q]}));
          }}
          className={quiet+' text-left '+(answered&&option.correct?'border-emerald-600 bg-emerald-50':'')}>
          {answered&&option.correct&&'✓ '}{option.label}
        </button>)}
      </div>
      {answered && <div className="mt-4 rounded-xl bg-indigo-50 p-4" role="status">
        <p className="font-bold">{picks[position]?'Correcto':'Para repasar'}</p>
        <p className="mt-1"><strong>Respuesta:</strong> {current.a[current.c]}</p><p className="mt-1">{current.bolilla && <strong>Repaso del tema. </strong>}{current.e}</p>
        <button className={primary+' mt-3'} onClick={()=>setPosition(position+1)}>{position+1===round.length?'Ver resultado':'Siguiente'}</button>
      </div>}
    </section>
  );
}

function CompletionRound() {
  const [round,setRound]=useState(()=>shuffled(completions).slice(0,10));
  const [position,setPosition]=useState(0);
  const [typed,setTyped]=useState('');
  const [marks,setMarks]=useState([]);
  const current=round[position];
  const answered=marks.length>position;
  const normalize=(value)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[.!]$/,'').trim().replace(/\s+/g,' ');
  if (!current) return <section className="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 className="text-lg font-bold">Resultado de completar</h2>
    <p role="status" className="mt-2">{marks.filter(Boolean).length} de {round.length} reconocidas automáticamente.</p>
    <button className={primary+' mt-3'} onClick={()=>{setRound(shuffled(completions).slice(0,10));setPosition(0);setMarks([]);}}>Nueva ronda</button>
  </section>;
  return <section className="rounded-2xl border border-slate-200 bg-white p-5">
    <p className="text-sm text-slate-600">Bolilla {current.bolilla} · {position+1} de {round.length}</p>
    <form onSubmit={e=>{e.preventDefault();if(!answered&&typed.trim())setMarks([...marks,current.variants.includes(normalize(typed))]);}}>
      <label className="my-3 block text-lg font-bold" htmlFor="anatomy-fill">{current.prompt}</label>
      <input id="anatomy-fill" className={quiet+' w-full sm:w-auto'} value={typed} readOnly={answered}
        onChange={e=>setTyped(e.target.value)} autoComplete="off" />
      {!answered&&<button className={primary+' mt-2 sm:ml-2'} disabled={!typed.trim()}>Comprobar</button>}
    </form>
    {answered&&<div className="mt-3 rounded-xl bg-indigo-50 p-3" role="status">
      <p><strong>{marks[position]?'Correcto':'Compará tu respuesta'}.</strong> {current.variants.join(' / ')}.</p>
      {!marks[position]&&<button className={quiet+' mt-2 mr-2'} onClick={()=>setMarks(marks.map((mark,index)=>index===position?true:mark))}>Mi respuesta es equivalente</button>}
      <button className={primary+' mt-2'} onClick={()=>{setPosition(position+1);setTyped('');}}>{position+1===round.length?'Ver resultado':'Siguiente'}</button>
    </div>}
  </section>;
}
function WrittenExam({initialBolilla}) {
  const [selected,setSelected]=useState(String(initialBolilla));
  const [topic,setTopic]=useState('');
  const [kind,setKind]=useState('todas');
  const [round,setRound]=useState([]);
  const [position,setPosition]=useState(0);
  const [typed,setTyped]=useState('');
  const [revealed,setRevealed]=useState(false);
  const [review,setReview]=useState([]);
  const inBolilla=examBank.filter(q=>!selected||q.bolilla===Number(selected));
  const topics=[...new Set(inBolilla.map(q=>q.topic))];
  const eligible=inBolilla.filter(q=>(!topic||topic===q.topic)&&(kind==='todas'||kind===q.kind));
  const current=round[position];

  function start(pool) {
    setRound(shuffled(pool).slice(0,10));
    setPosition(0);
    setTyped('');
    setRevealed(false);
    setReview([]);
  }
  function next(shouldReview) {
    if (shouldReview) setReview([...review,current]);
    setTyped('');
    setRevealed(false);
    setPosition(position+1);
  }
  if (current) return <section className="rounded-2xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-slate-600">Bolilla {current.bolilla} · {current.topic} · {position+1} de {round.length}</p>
      <button className={quiet} onClick={()=>{setRound([]);setReview([]);}}>Cambiar filtros</button>
    </div>
    <label className="my-3 block text-lg font-bold" htmlFor="anat-response">{current.prompt}</label>
    <textarea id="anat-response" rows={4} className="w-full rounded-xl border border-slate-300 p-3 text-slate-900"
      value={typed} onChange={e=>setTyped(e.target.value)} readOnly={revealed} placeholder="Escribí tu respuesta o contestá en voz alta"/>
    {!revealed&&<button className={primary+' mt-3'} onClick={()=>setRevealed(true)}>Ver respuesta modelo</button>}
    {revealed&&<div className="mt-3 rounded-xl bg-indigo-50 p-4" role="status">
      <h3 className="font-bold text-indigo-950">Respuesta modelo</h3>
      <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-800">{current.answer}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={quiet} onClick={()=>next(true)}>Necesito repasarla</button>
        <button className={primary} onClick={()=>next(false)}>La pude explicar</button>
      </div>
    </div>}
  </section>;

  return <section className="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 className="text-lg font-bold">Banco por bolilla</h2>
    <p className="mt-1 text-sm text-slate-600">Elegí qué practicar. Cada ronda sortea hasta diez preguntas para contestar antes de ver el modelo.</p>
    {round.length>0&&<div className="my-4 rounded-xl bg-indigo-50 p-4" role="status">
      <p className="font-bold">{round.length-review.length} de {round.length} explicadas</p>
      {review.length>0&&<>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{review.map(q=><li key={q.id}>{q.prompt}</li>)}</ul>
        <button className={quiet+' mt-3'} onClick={()=>start(review)}>Reintentar para repasar</button>
      </>}
    </div>}
    <div className="my-4 grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm font-semibold">Bolilla
        <select className={quiet+' min-w-0'} value={selected} onChange={e=>{setSelected(e.target.value);setTopic('');}}>
          <option value="">Todas las bolillas</option>
          {bolillas.map(b=><option key={b.id} value={b.id}>Bolilla {b.id}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Tema
        <select className={quiet+' min-w-0'} value={topic} onChange={e=>setTopic(e.target.value)}>
          <option value="">Todos los temas</option>
          {topics.map(name=><option key={name}>{name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Formato
        <select className={quiet+' min-w-0'} value={kind} onChange={e=>setKind(e.target.value)}>
          <option value="todas">Respuesta corta y oral</option>
          <option value="corta">Respuesta corta</option>
          <option value="oral">Desarrollo oral</option>
        </select>
      </label>
    </div>
    <button className={primary} disabled={!eligible.length} onClick={()=>start(eligible)}>Empezar práctica</button>
    <span className="ml-3 text-sm text-slate-600" aria-live="polite">{eligible.length} disponibles</span>
  </section>;
}
function OralTopic({topic, level, onRate, oral}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-2 text-xs font-bold uppercase tracking-wide text-indigo-700">{topic.category}</div>
      <h3 className="text-lg font-bold text-slate-950">{topic.title}</h3>
      <p className="mt-1 text-sm text-slate-600">{topic.prompt}</p>
      {!oral && <p className="mt-4 rounded-xl bg-indigo-50 p-3 leading-relaxed text-indigo-950">{topic.summary}</p>}
      <details className="mt-4 rounded-xl border border-slate-200">
        <summary className="cursor-pointer px-3 py-3 text-sm font-bold text-indigo-800">{oral?'Revelar respuesta y cotejar':'Abrir desarrollo para el oral'}</summary>
        <div className="space-y-2 px-3 pb-4 text-sm leading-relaxed text-slate-800">
          <p>{topic.summary}</p>
          <p>{topic.text}</p>
        </div>
      </details>
      <div className="mt-4 flex flex-wrap gap-2" aria-label="Autoevaluación">
        {levels.map(([id,label])=><button type="button" key={id} className={quiet+' px-3 py-1.5 '+(level===id?'border-indigo-700 bg-indigo-50 text-indigo-900':'')}
          aria-pressed={level===id} onClick={()=>onRate(topic.id,id)}>{level===id&&'✓ '}{label}</button>)}
      </div>
    </article>
  );
}

export default function AnatomyView() {
  const [mode,setMode]=useState('study');
  const [id,setId]=useState(1);
  const [cycle,setCycle]=useState(0);
  const [drawn,setDrawn]=useState([]);
  const [progress,setProgress]=useState(remembered);
  const bolilla=bolillas[id-1];
  const topicCount=bolillas.reduce((sum,b)=>sum+b.topics.length,0);
  const mastered=Object.values(progress).filter(v=>v==='dominado').length;
  const due=Object.values(progress).filter(v=>v==='repasar'||v==='parcial').length;
  const oral=mode==='oral';
  function rate(topic,value) {
    const next={...progress,[topic]:value};
    setProgress(next);
    try { localStorage.setItem(storageKey,JSON.stringify(next)); } catch { /* Session-only progress. */ }
  }
  function draw() {
    const pool=bolillas.filter(b=>!drawn.includes(b.id));
    const eligible=(pool.length?pool:bolillas).filter(b=>b.id!==id);
    const choices=eligible.length?eligible:pool;
    const next=choices[Math.floor(Math.random()*choices.length)].id;
    setDrawn(pool.length?[...drawn,next]:[next]);
    setId(next);
    setMode('oral');
    setCycle(cycle+1);
  }
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:py-9">
      <section className="rounded-3xl bg-indigo-950 p-5 text-white sm:p-8">
        <p className="text-sm font-medium text-indigo-200">UPE Presidente Franco · Final 2026</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Anatomía</h1>
        <p className="mt-2 max-w-2xl text-indigo-100">Estudiá por bolilla, explicá de memoria y abrí el desarrollo para comprobar lo que recordaste.</p>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Progreso de Anatomía">
          <span><strong>{bolillas.length}</strong> bolillas</span><span><strong>{examBank.length+bolillaQuestions.length+questions.length+completions.length}</strong> consignas</span>
          <span><strong>{mastered}/{topicCount}</strong> temas explicados</span>
          <span><strong>{due}</strong> para repasar</span>
        </div>
      </section>
      <div className="flex flex-wrap gap-2" aria-label="Modo de estudio">
        {[['study','Fichas',BookOpen],['oral','Oral al azar',Mic],['written','Banco por bolilla',CircleHelp],['quiz','Selección múltiple',CircleHelp],['fill','Completar',Check]].map(([value,label,Icon])=>
          <button key={value} aria-pressed={mode===value} className={mode===value?primary:quiet+' inline-flex items-center gap-2'}
            onClick={()=>{setMode(value);setCycle(cycle+1);}}><Icon size={16} aria-hidden="true"/>{label}</button>)}
      </div>
      {mode==='written'?<WrittenExam initialBolilla={id}/>:mode==='quiz'?<Quiz initialBolilla={id}/>:mode==='fill'?<CompletionRound/>:<>
        <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-slate-200 bg-white p-4">
          <div>
            <label htmlFor="anatomy-ball" className="mb-1 block text-sm font-semibold">Bolilla</label>
            <div className="relative">
              <select id="anatomy-ball" className={quiet+' appearance-none pr-10'} value={id}
                onChange={e=>{setId(Number(e.target.value));setCycle(cycle+1);}}>
                {bolillas.map(b=><option key={b.id} value={b.id}>Bolilla {String(b.id).padStart(2,'0')}</option>)}
              </select><ChevronDown size={15} className="pointer-events-none absolute right-3 top-3.5" aria-hidden="true"/>
            </div>
          </div>
          <button className={primary} onClick={draw}><Dices size={17} aria-hidden="true"/> Sortear bolilla</button>
          <p className="w-full text-sm text-slate-600 sm:w-auto sm:py-2" aria-live="polite">{bolilla.topics.length} temas en la bolilla {id}.</p>
        </div>
        {!oral && maps.filter(m=>m.bolilla===id).map(m=><section key={m.title} className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4">
          <h2 className="mb-3 font-bold text-indigo-950">{m.title}</h2>
          <ol className="flex flex-wrap items-center gap-2 text-sm">{m.steps.map((step,index)=><li key={step} className="flex items-center gap-2">
            {index>0&&<span aria-hidden="true">→</span>}<span className="rounded-lg bg-white px-2 py-1.5">{step}</span>
          </li>)}</ol>
        </section>)}
        {oral && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">Explicá todos los temas de la bolilla. Después abrí cada respuesta y marcá cómo te fue.</p>}
        <div key={cycle} className="grid gap-4 lg:grid-cols-2">
          {bolilla.topics.map(topic=><OralTopic key={topic.id} topic={topic} level={progress[topic.id]} onRate={rate} oral={oral}/>)}
        </div>
        <aside className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4 text-indigo-950">
          <h2 className="flex items-center gap-2 font-bold"><Check size={17} aria-hidden="true"/>Repaso sin mirar</h2>
          <p className="mt-1">{bolilla.exercise}</p>
        </aside>
        <details className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
          <summary className="cursor-pointer font-semibold">Material de la cátedra y del Escritorio</summary>
          <p className="mt-2">Orden y alcance del Bolillero Examen Final UPE 2026 actualizado. Desarrollo a partir de las fichas y del Bolillero de Anatomía 2026 del Escritorio. Consultá los dos tomos desarrollados para ampliar relaciones y variantes.</p>
          <p className="mt-2">El banco de práctica combina el quiz de mesa de examen y el quiz de miembro superior del Escritorio. El progreso se guarda en este navegador.</p>
        </details>
      </>}
    </div>
  );
}
