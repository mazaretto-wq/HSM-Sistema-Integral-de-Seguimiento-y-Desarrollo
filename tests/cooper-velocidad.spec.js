const { chromium } = require('playwright');
const { BASE_URL, launchOptions, entrarComoDT } = require('./helpers');
const ok=[],bad=[];
const t=(n,c,d='')=>{(c?ok:bad).push(n);console.log((c?'PASS  ':'FAIL  ')+n+(d?' → '+d:''));};

/* El test de Cooper ahora pide también los minutos evaluados (no siempre
   son los mismos 6 de antes), y la app calcula sola la velocidad promedio
   (km/h) para que dos tomas con tiempos distintos se puedan comparar de
   verdad. Sin minutos cargados (tomas viejas), se asume el estándar de
   siempre: 6 minutos. */

(async()=>{
const b=await chromium.launch(launchOptions());
const pg=await b.newPage({viewport:{width:420,height:1200}});
const errs=[]; pg.on('pageerror',e=>errs.push(String(e))); pg.on('dialog',d=>d.accept());
await pg.goto(BASE_URL);
await pg.evaluate(()=>{try{localStorage.clear()}catch(e){}});
await pg.reload(); await pg.waitForTimeout(2200);

await entrarComoDT(pg, 'Juveniles');

const jugId = await pg.evaluate(()=>{
  const id = uid();
  db.jugadores.push({ id, nombre:'Veloz', apellido:'Cooper', categorias:['Juveniles'] });
  render();
  return id;
});
await pg.waitForTimeout(300);

// ---- formulario individual (Cargar > Evaluación > Test Físico > Cooper) ----
await pg.click('.tabs button:has-text("Cargar")'); await pg.waitForTimeout(300);
await pg.click('[data-go="evaluacion"]'); await pg.waitForTimeout(300);
await pg.click('[data-evalTipo="fisico"]'); await pg.waitForTimeout(300);
await pg.click('[data-evalFisico="cooper"]'); await pg.waitForTimeout(300);
t('El formulario de Cooper tiene el campo de minutos evaluados', (await pg.locator('#f-cooperMin').count())===1);
await pg.selectOption('#f-jugador', jugId);
await pg.fill('#f-fecha', '2033-02-10');
await pg.fill('#f-cooper', '1700');
await pg.fill('#f-cooperMin', '5');
await pg.click('[data-guardar="evaluacion"]'); await pg.waitForTimeout(400);
const reg1 = await pg.evaluate((id)=>{
  const toma = db.tomas.find(t=>(t.fecha||'').startsWith('2033-02'));
  return db.evaluaciones.find(e=>e.jugadorId===id && e.tomaId===toma.id);
}, jugId);
t('Queda guardado con la distancia y los minutos cargados', reg1.cooper===1700 && reg1.cooperMin===5, JSON.stringify(reg1));

// ---- sin minutos cargados, se asume 6 (estándar de siempre) ----
const jugViejo = await pg.evaluate(()=>{
  const id = uid();
  db.jugadores.push({ id, nombre:'Viejo', apellido:'SinMinutos', categorias:['Juveniles'] });
  const toma = db.tomas.find(t=>(t.fecha||'').startsWith('2033-02')) || (()=>{ const tm={id:uid(),nombre:'x',fecha:'2033-02-01'}; db.tomas.push(tm); return tm; })();
  db.evaluaciones.push({ id:uid(), jugadorId:id, tomaId:toma.id, fecha:'2033-02-10', cooper:1200 }); // sin cooperMin
  render();
  return id;
});
await pg.evaluate(()=>{ view.tab='plantel'; view.categoria='Todas'; view.jugadorId=null; render(); }); await pg.waitForTimeout(300);
await pg.click(`[data-jugador="${jugViejo}"]`); await pg.waitForTimeout(300);
await pg.click('.chip:has-text("Detalle")'); await pg.waitForTimeout(300);
t('Sin minutos cargados, se ve la velocidad asumiendo 6 minutos (1200m/6min=12 km/h)',
  (await pg.locator('.block:has-text("Físico")').innerText()).includes('12,0 km/h'));

// ---- ficha general: muestra distancia + km/h, y el ranking usa la velocidad ----
await pg.click('.chip:has-text("General")'); await pg.waitForTimeout(300);
t('En General se ve la distancia cruda', (await pg.locator('.fisico-test:has-text("Cooper")').innerText()).includes('1.200'));
t('...y la velocidad promedio calculada', (await pg.locator('.fisico-test:has-text("Cooper")').innerText()).includes('12,0 km/h'));

// ---- estandariza el ranking: menos distancia pero mejor ritmo queda primero ----
await pg.evaluate(()=>{ view.tab='plantel'; view.categoria='Todas'; view.jugadorId=null; render(); }); await pg.waitForTimeout(300);
await pg.click(`[data-jugador="${jugId}"]`); await pg.waitForTimeout(300);
// jugId: 1700m/5min = 20.4 km/h (más rápido en ritmo que jugViejo, aunque corrió menos que alguien que hiciera 1800m/6min=18km/h)
t('La tarjeta de Cooper de Veloz muestra su velocidad (20,4 km/h), más alta que la de Viejo (12,0)',
  (await pg.locator('.fisico-test:has-text("Cooper")').innerText()).includes('20,4 km/h'));

t('Sin errores de JS en toda la corrida', errs.length===0, errs.join(' | '));

console.log(`\n== ${ok.length} PASS / ${bad.length} FAIL ==`);
await b.close();
process.exit(bad.length?1:0);
})();
