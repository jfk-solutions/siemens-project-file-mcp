// Orthographic rack with individually addressable modules and cable paths.
const rack = document.querySelector('#rack')
const repeat = (n, make) => Array.from({length:n}, (_,i)=>make(i)).join('')
const rect = (x,y,w,h,fill,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
const label = (x,y,t,size=9,color='#dae1dd')=>`<text x="${x}" y="${y}" fill="${color}" font-family="Mono, monospace" font-size="${size}">${t}</text>`
const led = (x,y,i)=>`<circle class="lamp" style="animation-delay:-${i*.73}s" cx="${x}" cy="${y}" r="2.4" fill="${i%5?'#8fcaff':'#9ac8fc'}"/>`
function moduleFace(index,x,w){
 const cpu=index===0
 const height=298
 const tilt=0.235
 const y=114+(x-80)*tilt
 const depth=94, rise=55+depth*tilt
 const top=`<path d="M0 0l${depth} -${rise}h${w}L${w} 0Z" fill="url(#lid)" stroke="#858987" stroke-width=".7"/>
 <g transform="matrix(1 0 -1.222 .999 0 0)">${repeat(10,n=>rect(7,-69+n*6.3,w-14,3.8,'#353c3e',1)+rect(7,-68+n*6.3,w-14,1,'#111719'))}</g>`
 const side=`<path d="M${w} 0l${depth} -${rise}v${height}l-${depth} ${rise}Z" fill="url(#side)" stroke="#182123"/>
 <g transform="matrix(1 -.82 0 1 ${w} 0)">
 ${repeat(13,n=>rect(11+n*5.6,15,3,51,'#191f21',1)+rect(11+n*5.6,236,3,48,'#191f21',1))}
 ${rect(19,100,54,94,'#757d7d',1)}${repeat(11,n=>rect(24,107+n*4,25+(n*11)%19,2,'#303836'))}
 ${repeat(20,n=>rect(24+n*2.1,164,1+(n%2)*.7,20,'#202829'))}</g>`
 const base=rect(0,0,w,height,'url(#case)',2)+rect(2,2,w-5,44,'#293033',2)+rect(5,5,w-11,13,'#161c1d')+
 label(10,15,cpu?'CPU   1516':index<4?'DI  16':'DQ  16',cpu?10:8)+rect(4,48,w-9,1,'#131a1c')+
 repeat(3,n=>led(11+11*n,30,index*4+n))+rect(3,height-23,w-7,18,'#181e20')+label(10,288,cpu?'01    /   PN':'0'+(index+1),8)
 const front=cpu?
 rect(7,54,w-15,185,'url(#face)',3)+rect(18,68,w-37,91,'#101415',5)+rect(24,74,w-49,78,'#cddbf0',2)+
 label(30,89,'RUN',10,'#152333')+label(30,112,'MCP',22,'#1b293e')+label(30,141,'192.0.2.15',8,'#142335')+
 rect(29,120,w-60,1,'#2d3747')+rect(47,174,34,40,'#151c1c',5)+rect(34,184,60,20,'#151c1c',4)+rect(53,184,22,20,'#626d6c',4)+label(58,197,'OK',9)+
 rect(10,246,w-21,23,'#1c2224',1)+rect(16,250,27,15,'#070d0e')+rect(49,250,27,15,'#070d0e')+rect(92,250,16,15,'#4780fb'):
 rect(4,54,w-9,216,'#192022',2)+rect(9,58,w-20,202,'url(#paper)',1)+
 repeat(16,n=>rect(12,65+n*12,w-26,.7,'#878e8c')+label(12,64+n*12,String(n).padStart(2,'0'),6,'#303a3b')+
 rect(24,61+n*12,6+(index*n*3)%15,1.3,'#77807e')+led(w-17,62+n*12,n*index))+
 rect(6,263,w-14,4,index===3?'#2570fd':'#555e61')
 return `<g transform="matrix(1 ${tilt} 0 1 ${x} ${y})"><g class="slice" data-index="${index}">${top+side+base+front}
 <path d="M0 297V0H${w}" stroke="#c7cbca" fill="none" stroke-width="1"/><path d="M${w-2} 1v296" stroke="#15191b"/></g></g>`
}
rack.innerHTML=`<defs>
<pattern id="dots" width="21" height="21" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="#adb2ac"/></pattern>
${[['case','#697578','#373f44'],['side','#30383b','#515b5e'],['lid','#798486','#b3bab8'],['face','#535d60','#2c3336'],['paper','#efede3','#c1c5bf'],['wire','#58a8ff','#114af5']].map(([id,a,b])=>`<linearGradient id="${id}" x2=".28" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('')}
<filter id="soft" x="-60%" y="-90%" width="240%" height="300%"><feGaussianBlur stdDeviation="20"/></filter>
</defs>
<rect x="14" y="12" width="730" height="644" fill="url(#dots)" opacity=".66"/>
<g stroke="#858d8b" fill="none" stroke-width="1">${[[24,24],[736,24],[24,645],[736,645]].map(([x,y])=>`<path d="M${x-7} ${y}h14m-7 -7v14"/>`).join('')}</g>
<path d="M55 402l537 117 100-53-531-129Z" fill="#222b2c" opacity=".39" filter="url(#soft)"/>
<g transform="matrix(1 .235 0 1 36 228)">${rect(0,0,690,68,'url(#lid)')+rect(0,4,690,4,'#d0d5d4')+rect(0,56,690,6,'#464d4c')+repeat(22,i=>rect(7+31*i,21,21,13,'#747c7c',6))}</g>
${repeat(9,n=>`<path d="M${290+32*n} ${425+7.5*n}v${42+2*n}q0 25 28 32l${310-n*32} 73q35 8 85 -26" fill="none" stroke="${n%3===0?'#4384fa':'#545c5c'}" stroke-width="5"/>`)}
${[80,211,274,337,400,463,526].map((x,i)=>moduleFace(i,x,i?128/2-3:129)).join('')}
<g fill="none" stroke-linecap="round">
${repeat(2,n=>`<path d="M${109+n*33} ${380+n*8}v${59+n*10}c0 65 ${126+n*6} 42 129 114S144 670 63 607" stroke="#103793" stroke-width="12"/><path d="M${109+n*33} ${378+n*8}v${59+n*10}c0 65 ${126+n*6} 42 129 114S144 668 63 605" stroke="url(#wire)" stroke-width="10"/>`)}
<path d="M142 386v69c0 65 132 42 129 114S144 668 63 605" stroke="#eef6ff" stroke-width="2" stroke-dasharray="14 185" class="flow"/>
</g>
<g stroke="#1468ff" stroke-width="1" fill="none"><path d="M437 121l65-64h189M370 469l-29 89v40h-49"/><circle cx="437" cy="121" r="4" fill="#1468ff"/><circle cx="370" cy="469" r="4" fill="#1468ff"/></g>
${label(515,48,'16 × DIGITAL INPUT',12,'#1057bc')+label(357,596,'PROFINET',12,'#1057bc')}`
