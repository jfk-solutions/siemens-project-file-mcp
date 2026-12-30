const $ = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = n => Math.min(1, Math.max(0, n))
const pad = n => String(n).padStart(2, '0')
const demos = [
  {
    title: 'Claude Code',
    start: '$ claude',
    prompt: 'Ich will BodyShop_WeldingPoint2 umbenennen. Wo muss ich im HMI nacharbeiten?',
    tools: ['siemens.search_objects  ·  BodyShop_WeldingPoint2  →  31 Treffer', 'siemens.read_object  ·  02_ECar_BodyShop_Details'],
    answer: 'Prüfe 17 Bildobjekte und 14 Bibliothekseinträge. Allein in der PC-Detailansicht steuert die Variable zwei Anzeigen.',
    proof: 'Circle_2  →  Hintergrundfarbe\nText_13   →  Anzeigetext',
    mode: 'Claude Code im Terminal',
    setup: 'Registriere den lokalen Server einmal mit claude mcp add. Danach kannst du Fragen direkt im Terminal stellen.',
    guide: 'https://code.claude.com/docs/en/mcp'
  },
  {
    title: 'Codex CLI',
    start: '$ codex',
    prompt: 'Kann Roboter 2 das Band sperren, obwohl Roboter 1 störungsfrei ist?',
    tools: ['siemens.search_objects  ·  PlcBlock / 01_BodyShop', 'siemens.read_object  ·  01_BodyShop → Automation XML'],
    answer: 'Ja. In Netzwerk 2 verhindert robot2.Error die Freigabe statConveyor. Beide Roboter müssen fehlerfrei sein, statAuto und statStart müssen anliegen.',
    proof: '01_BodyShop · NW 2 · Start Conveyor\n813 ms beim ersten MCP-Abruf · 2,22 ms mit Cache',
    mode: 'Codex CLI im Projektordner',
    setup: 'Codex findet den Baustein und ordnet seine Netzwerke ein. Die lokale Konfiguration bestimmt, welche Projekte sichtbar sind.',
    guide: 'https://developers.openai.com/codex/mcp/'
  },
  {
    title: 'ChatGPT Desktop',
    start: 'ChatGPT    /    Lokale MCP-App · Siemens',
    prompt: 'Welche HMI-Bilder sollte ich vor einem Umbau der Roboter vergleichen?',
    tools: ['siemens.search_objects  ·  HmiScreen', 'siemens.read_object  ·  Bildvariablen vergleichen'],
    answer: 'Vergleiche Robot_Left und Robot_Right. Beide referenzieren die Schweißpunkte 1, 2 und 3. Prüfe bei einer Umbenennung alle drei Zuordnungen auf beiden Seiten.',
    proof: '02_ECar_BodyShop_Application_Robot_Left\n02_ECar_BodyShop_Application_Robot_Right',
    mode: 'ChatGPT Desktop mit lokalem Plugin',
    setup: 'Dieser Ablauf setzt ein eingerichtetes Plugin mit lokaler MCP-App voraus. Ein fertiges ChatGPT-Plugin ist nicht enthalten. Die lokale Verbindung gilt nur für Desktop.',
    guide: 'https://help.openai.com/en/articles/20001256-plugins-in-chatgpt'
  },
  {
    title: 'Claude Desktop',
    start: 'Claude    /    Lokaler Server · siemens',
    prompt: 'Wie groß ist die HMI-Seite des ECar-Projekts im Vergleich zum SPS-Programm?',
    tools: ['siemens.list_sources  ·  ECar', 'siemens.describe_source  ·  4.798 Objekte'],
    answer: 'Ich finde 308 HMI-Bilder, 270 WinCC-Skripte und 139 HMI-Variablentabellen. Dem stehen 212 SPS-Bausteine gegenüber. Die Anzahl allein sagt wenig über die Komplexität aus.',
    proof: 'ECar · V20    /    Projektarchiv · 306,6 MB',
    mode: 'Claude Desktop mit lokaler Konfiguration',
    setup: 'Trage SiemensMcp.dll und den Pfad zu settings.json in die MCP-Konfiguration von Claude Desktop ein. Starte die App danach neu.',
    guide: 'https://modelcontextprotocol.io/docs/2026-07-28/develop/connect-local-servers'
  }
]

let index = 0, position = 0, playing = false, inView = false, previous = 0, frame
const duration = 10500
function show(selector, text, part = 1) {
  const node = $(selector)
  const value = text.slice(0, Math.round(text.length * clamp(part)))
  if (node.textContent !== value) node.textContent = value
}
function draw(){
  const d = demos[index]
  show('#prompt', (index < 2 ? '› ' : '') + d.prompt, (position-250)/1900)
  $('#prompt').classList.toggle('typing', position < 2150)
  show('#tools',d.tools.slice(0,position < 2350 ? 0 : position < 3000 ? 1 : 2).map(t=>'✓  '+t).join('\n'))
  show('#answer',d.answer,(position-3700)/2750)
  show('#proof',d.proof,(position-6600)/450)
  $('#progress').style.width = position/duration*100+'%'
  $('#pause').textContent = playing ? 'Ⅱ' : '▶'
  $('#pause').setAttribute('aria-label',playing ? 'Pause' : 'Abspielen')
}
function tick(time){
  if (!playing || !inView) return
  position = Math.min(duration,position + (previous ? time-previous : 0))
  previous = time
  if (position === duration) playing = false
  draw()
  if (playing) frame = requestAnimationFrame(tick)
}
function update(){
  cancelAnimationFrame(frame)
  previous = 0
  draw()
  if (playing && inView) frame = requestAnimationFrame(tick)
}
function selectDemo(n){
  index = n
  const d = demos[n]
  all('[data-client]').forEach((el,i)=>el.setAttribute('aria-pressed',String(n===i)))
  for(const name of ['client','start','setup','mode']) show('#'+name,name==='client'?d.title:d[name])
  $('#guide').href = d.guide
  $('#window').className = n===3 ? 'app claude' : n===2 ? 'app' : ''
  position = reduced ? duration : 0
  playing = !reduced
  update()
}
all('[data-client]').forEach((el,i)=>el.onclick=()=>selectDemo(i))
$('#pause').onclick=()=>{ if (position===duration) position=0; playing=!playing; update() }
$('#replay').onclick=()=>{position=0;playing=true;update()}
selectDemo(0)
new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;update()}, {threshold:.28}).observe($('.stage'))

// Selected findings from one MCP session. Do not reuse these IDs for another project.
const references = [
  {
    id: 3793, path: 'HMI_RT_PC / 09_Details', name: '02_ECar_BodyShop_Details',
    uses: [['Circle_2','BackgroundColor'],['Text_13','Text']],
    meaning: 'Die Variable kommt sowohl in der Hintergrundfarbe des Kreises als auch im Anzeigetext vor.'
  },
  {
    id: 3814, path: 'HMI_RT_PC / 01_Settings', name: '10_Settings',
    uses: [['Faceplate container_3','InterfaceValues'],['Faceplate container_4','InterfaceValues']],
    meaning: 'Prüfe die Schnittstellen beider Faceplate-Instanzen. Der Variablenname kommt in beiden Zuordnungen vor.'
  },
  {
    id: 3784, path: 'HMI_RT_11 / 01 - Overview PopUps', name: '01_Overview_BodyShop',
    uses: [['txtRecipeFlavouring_unit_1','Text'],['Circle_2','BackgroundColor']],
    meaning: 'Auch das Übersichtsbild auf dem Panel nutzt die Variable für einen Text und die Kreisfarbe.'
  }
]
function openResult(index) {
  const ref = references[index]
  all('[data-result]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)))
  show('#result-path',ref.path+' / Layer_0')
  show('#result-name',ref.name)
  const rows = ref.uses.map(([name,property])=>{
    const row = document.createElement('div')
    const field = document.createElement('code')
    field.textContent = property
    row.append(name,field)
    return row
  })
  $('#properties').replaceChildren(...rows)
  show('#meaning',ref.meaning)
  show('#payload',JSON.stringify({name:'read_object',arguments:{source:'test',id:ref.id,offset:0,limit:32000}},null,2))
}
all('[data-result]').forEach((el,i)=>el.onclick=()=>openResult(i))
openResult(0)

$('.copy').onclick = async function(){
  const target = document.getElementById(this.dataset.copy)
  try {
    await navigator.clipboard.writeText(target.textContent)
    this.textContent='Kopiert ✓'
  } catch {
    const range=document.createRange()
    range.selectNodeContents(target)
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(range)
    this.textContent='Text markiert'
  }
  setTimeout(()=>{this.textContent='Frage kopieren'},2200)
}

let started=0, timer
function displayTime(){
  const elapsed=performance.now()-started
  $('#elapsed').textContent=pad(Math.floor(elapsed/60000))+':'+pad(Math.floor(elapsed/1000)%60)+','+Math.floor(elapsed/100)%10
  return elapsed
}
$('#clock').onclick=()=>{
  if(timer){
    clearInterval(timer);timer=null
    const elapsed=displayTime()
    show('#clock','Neu messen')
    show('#compare','Eigene TIA-Zeit im Verhältnis zu 930 ms MCP-Abruf: '+(elapsed/930).toLocaleString('de-DE',{maximumFractionDigits:1})+' ×')
  }else{
    started=performance.now()
    show('#compare','Stoppen, sobald die drei Namen verglichen sind.')
    show('#clock','Stoppen')
    timer=setInterval(displayTime,100)
  }
}
$('#reset').onclick=()=>{
  clearInterval(timer);timer=null
  show('#elapsed','00:00,0');show('#clock','Eigene Zeit messen')
  show('#compare','Keine Vergleichsmessung in TIA Portal verfügbar.')
}
const hits=[3,8,19,21,35,44]
const cells=Array.from({length:48},(_,i)=>{
  const cell=document.createElement('span')
  cell.textContent=pad(i+1)
  $('#cells').append(cell)
  return cell
})
$('#scan').onclick=()=>{
  $('#scan').disabled=true
  cells.forEach(cell=>cell.className='')
  let i=0
  const next=()=>{
    show('#scan-call','search_objects({ source: "Linie_'+pad(i+1)+'", kind: "FB", query: "FB41" })')
    cells[i].className=hits.includes(i+1)?'hit':'done'
    i++
    if(i===48){
      show('#scan-call','48 × search_objects  →  6 Projekte mit Treffern')
      show('#summary','Treffer in Linie '+hits.map(pad).join(', '))
      show('#scan','Erneut prüfen')
      $('#scan').disabled=false
    }else{
      show('#summary',i+' von 48 geprüft')
      if(reduced)next();else setTimeout(next,63)
    }
  }
  next()
}
if(!reduced){
  document.body.classList.add('motion')
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting){
      entry.target.classList.add('visible')
      observer.unobserve(entry.target)
    }
  }),{threshold:.08})
  all('.reveal').forEach(el=>observer.observe(el))
}

const contacts = all('[data-input]')
function simulate() {
  let power = true
  const blocked = []
  contacts.forEach(button => {
    const active = button.getAttribute('aria-pressed') === 'true'
    const closed = button.hasAttribute('data-invert') ? !active : active
    button.querySelector('b').textContent = active ? 'TRUE' : 'FALSE'
    if (!closed) blocked.push(button.dataset.input)
    power = power && closed
    button.classList.toggle('conducting', power)
    button.classList.toggle('blocking', !closed)
  })
  $('#coil').classList.toggle('conducting', power)
  show('#coil b',power ? 'TRUE' : 'FALSE')
  show('#verdict',power ? 'Alle vier Bedingungen sind erfüllt. Das Förderband hat Freigabe.'
    : 'Keine Freigabe. Prüfe '+blocked.join(', ')+'.')
}
contacts.forEach(button => button.onclick = () => {
  button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed') !== 'true'))
  simulate()
})
simulate()

const quantity = $('#quantity')
function updateQuote() {
  const count = quantity.valueAsNumber
  const valid = Number.isSafeInteger(count) && count >= 1
  const label = count === 1 ? '1 Gerät' : count.toLocaleString('de-DE')+' Geräte'
  $('#minus').disabled = !valid || count === 1
  $('#plus').disabled = !valid || count === Number.MAX_SAFE_INTEGER
  show('#quote strong', valid ? 'Preis auf Anfrage' : 'Anzahl prüfen')
  show('#quote p', valid ? label+' · 12 Monate' : 'Bitte eine ganze Zahl ab 1 eingeben.')
  const inquiry = $('#inquiry')
  if (!valid) {
    inquiry.removeAttribute('href')
    inquiry.setAttribute('aria-disabled','true')
    return
  }
  inquiry.removeAttribute('aria-disabled')
  const subject = 'Siemens Project File MCP · Jahreslizenz für '+label
  const body = 'Hallo JFK Solutions,\r\n\r\nbitte sendet mir ein Angebot für Siemens Project File MCP für '+label+' und eine Laufzeit von 12 Monaten.\r\n\r\nFirma (optional)\r\nVorhandene Lizenzen (optional)\r\n\r\nVielen Dank!'
  inquiry.href = 'mailto:licence@jfk-solutions.de?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)
}
quantity.oninput = updateQuote
$('#minus').onclick = () => { quantity.stepDown(); updateQuote() }
$('#plus').onclick = () => { quantity.stepUp(); updateQuote() }
updateQuote()
