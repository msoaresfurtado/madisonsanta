'use strict';
const FEED='https://docs.google.com/spreadsheets/d/e/2PACX-1vRdG78w6csiqzQtWUCGQGTCCaOSB_WDrVk2yGeITPcoXWi98jtQZmcU6WcIU_cQ5uxA0xCEcgUwdY5i/pub?output=csv';
const $=id=>document.getElementById(id);
// Preserve the form's local date and time for visitors in every time zone.
const submissionFormat=new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeStyle:'short',timeZone:'UTC'});
let allSightings=[],map,markerLayer,filter='all',feedAvailable=false;
function setupMap(){
 if(!window.L){$('map').textContent='The map could not load. You can still browse the sightings list below or add a sighting.';return;}
 map=L.map('map',{scrollWheelZoom:false}).setView([43.0625,-89.418],11);
 map.createPane('santaMarkers').style.zIndex='610';
 markerLayer=L.layerGroup().addTo(map);
 const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',className:'vintage-tiles'}).addTo(map);
 let errors=0;
 tiles.on('tileerror',()=>{if(++errors>=2){$('tile-status').hidden=false;$('tile-status').textContent='Some map tiles could not load. The sightings list below is still available.';}});
 tiles.on('tileload',()=>{errors=0;$('tile-status').hidden=true;});
}
function showMarkers(){
 const season=2026;
 const data=allSightings.filter(s=>s.season===season&&(filter==='all'||s.type===filter));
 if(markerLayer)markerLayer.clearLayers();
 const list=document.createElement('ul');
 for(const s of data){
  const emoji=s.type==='santa'?'🎅':'⛄';
  const title=s.type==='santa'?'Giant inflatable Santa':'Giant inflatable snowman';
  const directions=`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`;
  if(map){
   const box=document.createElement('div');
   const heading=document.createElement('strong');heading.textContent=`${emoji} ${title}`;
   const address=document.createElement('p');address.textContent=s.address;
   const name=document.createElement('p');
   if(s.source==='monroe'){const src=document.createElement('a');src.href='https://monroestreettattler.com/santa-map.html';src.target='_blank';src.rel='noopener';src.textContent='Monroe Street Tattler';name.append('From the ',src,' map');}
   else name.textContent=`Spotted by ${s.name} · ${s.season}`;
   const link=document.createElement('a');link.href=directions;link.target='_blank';link.rel='noopener';link.textContent='Get directions ↗';
   box.append(heading,address,name,link);
   L.marker([s.lat,s.lng],{pane:s.type==='santa'?'santaMarkers':'markerPane',title:`${title}: ${s.address}`,icon:L.divIcon({className:`sighting-marker ${s.type}`,html:emoji,iconSize:[36,42],iconAnchor:[18,36]})}).bindPopup(box).addTo(markerLayer);
  }
  const li=document.createElement('li'),link=document.createElement('a');link.href=directions;link.target='_blank';link.rel='noopener';link.textContent=`${emoji} ${s.address}`;li.append(link);list.append(li);
 }
 $('sightings-list').replaceChildren(list);
 const unavailable=season===2026&&!feedAvailable;
 $('map-count').textContent=unavailable?'Current season unavailable':`${data.length} ${data.length===1?'display':'displays'} · ${season}${season===2025?' archive':''}`;
 if(data.length===0){const p=document.createElement('p');p.textContent=unavailable?'The current feed is unavailable. Please try Refresh sightings.':season===2025?'No snowmen were tracked in the 2025 archive.':'Nothing here yet. Add one!';$('sightings-list').append(p);}
}
// Add Santas from the Monroe Street Tattler map that aren't already in our sheet.
// Same house number nearby counts as already reported. Distance alone only matches
// our entries with no house number (e.g. a business name), since their map stacks
// some neighboring houses on one point.
function monroeStreetExtras(ours){
 if(typeof MONROE_STREET_SANTAS==='undefined')return [];
 const houseNumber=a=>(String(a).match(/^\s*(\d+)/)||[])[1];
 const near=(a,b,m)=>Math.hypot((a.lat-b.lat)*111000,(a.lng-b.lng)*81000)<m;
 const santas=ours.filter(s=>s.type==='santa');
 return MONROE_STREET_SANTAS.map(([address,lat,lng])=>({season:2026,type:'santa',lat,lng,address,source:'monroe'}))
  .filter(m=>!santas.some(s=>houseNumber(s.address)?near(s,m,150)&&houseNumber(s.address)===houseNumber(m.address):near(s,m,15)));
}
async function fetchWithTimeout(url,timeout=16000){const c=new AbortController(),id=setTimeout(()=>c.abort(),timeout);try{const r=await fetch(url,{signal:c.signal});if(!r.ok)throw new Error(`HTTP ${r.status}`);return await r.text();}finally{clearTimeout(id);}}
async function loadSightings(){
 $('refresh').disabled=true;$('feed-status').textContent='Loading sightings…';
 try{
  if(!window.Papa)throw new Error('CSV parser unavailable');
  const text=await fetchWithTimeout(FEED);const parsed=Papa.parse(text,{header:true,skipEmptyLines:true});
  if(!parsed.meta.fields?.includes('Timestamp')||!parsed.meta.fields?.includes('Latitude')||!parsed.meta.fields?.includes('Longitude'))throw new Error('Unexpected feed format');
  const result=Sightings.normalize(parsed.data);feedAvailable=true;
  // Only fresh reports for this season appear on the map.
  allSightings=result.items.filter(s=>s.season===2026);
  allSightings.push(...monroeStreetExtras(allSightings));
  const current=allSightings.filter(s=>s.season===2026),santas=current.filter(s=>s.type==='santa').length,snowmen=current.filter(s=>s.type==='snowman').length;
  $('santa-count').textContent=santas;$('snowman-count').textContent=snowmen;
  const submitted=$('latest-submission');
  if(result.latestSubmission){
   const time=document.createElement('time');
   time.dateTime=result.latestSubmission;
   time.textContent=submissionFormat.format(new Date(result.latestSubmission+'Z'))+' Central';
   submitted.replaceChildren('Last sighting submitted ',time);
  }
  submitted.hidden=!result.latestSubmission;
  const comparison=Sightings.compare(santas);$('comparison-title').textContent=comparison.title;$('comparison-copy').textContent=comparison.copy;$('season-progress').value=Math.min(santas,115);
  $('feed-status').textContent=`${result.pending?`${result.pending} new report(s) still being mapped. `:''}${current.length?'Filter by type above.':'No sightings yet this year. Add the first one!'}`;
  $('trend-copy').textContent=santas>115?`${santas} Santas so far in 2026, past last year's 115.`:"Last year ended at 115 Santas. It's early, so this year's count will keep going up.";
 }catch(e){
  console.warn('Sightings feed unavailable:',e.message);
  if(!feedAvailable){allSightings=[];$('santa-count').textContent='…';$('snowman-count').textContent='…';$('comparison-copy').textContent='Couldn’t load this year’s sightings. Last year ended at 115.';}
  $('feed-status').textContent=feedAvailable?'Couldn’t refresh. These are the counts from when you opened the page.':'Couldn’t load the sightings. You can still add one, or try Refresh.';
 }finally{$('refresh').disabled=false;showMarkers();}
}
function setupMotion(){
 for(let i=0;i<32;i++){const snow=document.createElement('img');snow.src='watercolor-snowflake.png';snow.alt='';snow.className='snowflake';snow.style.left=`${(i*3.125+2)%100}%`;snow.style.width=`${18+i%4*7}px`;snow.style.animationDuration=`${22+i%7*3}s`;snow.style.animationDelay=`-${(i*.61803398875%1)*(22+i%7*3)}s`;$('snowfall').append(snow);}
}
function setupMusic(){
 const audio=$('holiday-audio'),button=$('music-toggle'),status=$('music-status');
 let waitingForGesture=true;
 audio.volume=.20;
 button.addEventListener('click',async()=>{waitingForGesture=false;if(!audio.paused){audio.pause();return;}try{await audio.play();}catch(e){status.textContent='Tap the player to start the music.';}});
 audio.addEventListener('playing',()=>{waitingForGesture=false;button.textContent='Ⅱ Pause music';button.setAttribute('aria-pressed','true');status.textContent='Playing quietly. Pause any time.';});
 audio.addEventListener('pause',()=>{waitingForGesture=false;button.textContent='♪ Play holiday music';button.setAttribute('aria-pressed','false');status.textContent='Music paused.';});
 audio.addEventListener('ended',()=>{waitingForGesture=false;button.textContent='↻ Play again';button.setAttribute('aria-pressed','false');status.textContent='Song finished.';});
 audio.addEventListener('error',()=>{waitingForGesture=false;status.textContent='The music didn’t load. Try refreshing the page.';});
 $('volume').addEventListener('input',()=>{audio.volume=Number($('volume').value)/100;});
 audio.addEventListener('volumechange',()=>{$('volume').value=Math.round(audio.volume*100);});
 const tryStart=()=>{if(!waitingForGesture)return;audio.play().catch(()=>{if(waitingForGesture)status.textContent='Music starts after you tap the page, or press Play.';});};
 document.addEventListener('pointerdown',event=>{if(!event.target.closest('.music-section'))tryStart();});
 document.addEventListener('keydown',event=>{if(!event.target.closest('.music-section'))tryStart();});
 tryStart();
}
async function start(){
 const mobileLayout=window.matchMedia('(max-width:700px)');
 const syncExtras=()=>{$('community-extras').open=!mobileLayout.matches;};syncExtras();mobileLayout.addEventListener('change',syncExtras);
 setupMap();setupMotion();setupMusic();
 $('refresh').addEventListener('click',loadSightings);
 document.querySelectorAll('.filter').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.type;document.querySelectorAll('.filter').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});showMarkers();}));
 await loadSightings();
}
start();
