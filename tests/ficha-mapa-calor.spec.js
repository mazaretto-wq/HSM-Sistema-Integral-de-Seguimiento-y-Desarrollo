const { chromium } = require('playwright');
const { BASE_URL, launchOptions } = require('./helpers');
const ok=[],bad=[];
const t=(n,c,d='')=>{(c?ok:bad).push(n);console.log((c?'PASS  ':'FAIL  ')+n+(d?' → '+d:''));};

/* En la ficha (solapa General), un mapa de calor sobre una cancha: una
   mancha por cada posición en la que jugó, más grande/intensa cuantos
   más partidos jugó ahí (mismo conteo que "Dónde jugó" en Detalle,
   pjPorPosicion, pero dibujado en vez de en barras). Los partidos sin
   puesto cargado ("Sin registrar") quedan afuera del mapa. */

(async()=>{
const b=await chromium.launch(launchOptions());
const pg=await b.newPage({viewport:{width:420,height:1200}});
const errs=[]; pg.on('pageerror',e=>errs.push(String(e))); pg.on('dialog',d=>d.accept());
await pg.goto(BASE_URL);
await pg.evaluate(()=>{try{localStorage.clear()}catch(e){}});
await pg.reload(); await pg.waitForTimeout(2000);

await pg.click('#ac-coord'); await pg.waitForTimeout(300);
await pg.fill('#ac-clave','hsm-sin-conexion'); await pg.click('#ac-entrar'); await pg.waitForTimeout(900);

// ---- jugador sin ningún partido con puesto cargado ----
const jSinDatos = await pg.evaluate(()=>{
  const id = uid();
  db.jugadores.push({ id, apellido:'SINMAPA', nombre:'Jugador', categorias:['Juveniles'], posiciones:[] });
  return id;
});
await pg.evaluate(()=>{ view.tab='plantel'; view.categoria='Todas'; view.jugadorId=null; render(); }); await pg.waitForTimeout(300);
await pg.click(`[data-jugador="${jSinDatos}"]`); await pg.waitForTimeout(300);
t('Sin partidos con puesto cargado, avisa que todavía no hay mapa', (await pg.locator('.block:has-text("Mapa de calor") .empty').count())===1);
await pg.click('[data-back]'); await pg.waitForTimeout(300);

// ---- jugador con varios partidos, en distintas posiciones, y algunos sin puesto ----
const jId = await pg.evaluate(()=>{
  const id = uid();
  db.jugadores.push({ id, apellido:'MAPATEST', nombre:'Jugador', categorias:['Juveniles'], posiciones:[] });
  const base = { jugadorId:id, categoria:'Juveniles', jugo:true, minutos:60, goles:0, asistencias:0, amarillas:0, rojas:0 };
  // 5 partidos de Delantero Centro, 2 de Lateral Derecho, 1 sin puesto cargado
  for (let i=0;i<5;i++) db.partidos.push({ id:uid(), ...base, fecha:`2026-0${i+1}-01`, rival:'Rival'+i, posicion:'Delantero Centro' });
  for (let i=0;i<2;i++) db.partidos.push({ id:uid(), ...base, fecha:`2026-0${i+6}-01`, rival:'Rival'+(i+5), posicion:'Lateral Derecho' });
  db.partidos.push({ id:uid(), ...base, fecha:'2026-08-01', rival:'RivalSinPuesto', posicion:'' });
  return id;
});
await pg.evaluate(()=>{ view.tab='plantel'; view.categoria='Todas'; view.jugadorId=null; render(); }); await pg.waitForTimeout(300);
await pg.click(`[data-jugador="${jId}"]`); await pg.waitForTimeout(300);

t('Aparece el bloque "Mapa de calor por posición"', (await pg.locator('.block:has-text("Mapa de calor por posición")').count())===1);
t('Se dibuja sobre una cancha (misma clase .pitch que Cancha/Pizarra)', (await pg.locator('.block:has-text("Mapa de calor") .pitch').count())===1);

const manchas = await pg.evaluate(()=>{
  const bloque = [...document.querySelectorAll('.block .block-title')].find(b=>b.textContent.includes('Mapa de calor')).closest('.block');
  return [...bloque.querySelectorAll('svg.lines circle[fill]')].map(c=>({r:Number(c.getAttribute('r')), op:Number(c.getAttribute('opacity'))}));
});
t('Hay una mancha por cada posición jugada (2: Delantero Centro y Lateral Derecho)', manchas.length===2, JSON.stringify(manchas));
const [manchaGrande, manchaChica] = [...manchas].sort((a,b)=>b.r-a.r);
t('La posición con más partidos (5, Delantero) tiene una mancha más grande que la de menos (2, Lateral)', manchaGrande.r>manchaChica.r, JSON.stringify([manchaGrande,manchaChica]));
t('...y también más opaca/intensa', manchaGrande.op>manchaChica.op, JSON.stringify([manchaGrande,manchaChica]));

const numeros = await pg.evaluate(()=>{
  const bloque = [...document.querySelectorAll('.block .block-title')].find(b=>b.textContent.includes('Mapa de calor')).closest('.block');
  return [...bloque.querySelectorAll('svg.lines text')].map(t=>t.textContent.trim()).sort();
});
t('Se ve la cantidad de partidos en cada mancha (5 y 2)', JSON.stringify(numeros)===JSON.stringify(['2','5']), JSON.stringify(numeros));

t('Avisa aparte que hay 1 partido sin puesto cargado, que no entra en el mapa',
  (await pg.locator('.block:has-text("Mapa de calor") >> text=/1 más sin puesto/').count())===1);

t('Sin errores de JS en toda la corrida', errs.length===0, errs.join(' | '));

console.log(`\n== ${ok.length} PASS / ${bad.length} FAIL ==`);
await b.close();
process.exit(bad.length?1:0);
})();
