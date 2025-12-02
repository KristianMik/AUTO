import {CARS} from './data.js';


(function(){
// Проста аналітика: топ-моделі та середня ціна
const byModel = new Map();
CARS.forEach(c=>{
const k = `${c.make} ${c.model}`;
const arr = byModel.get(k)||[]; arr.push(c.price_usd); byModel.set(k, arr);
});
const labels=[]; const values=[];
for(const [k,arr] of byModel.entries()){
labels.push(k); values.push(Math.round(arr.reduce((a,b)=>a+b,0)/arr.length));
}
new Chart(document.getElementById('avgChart'),{type:'bar',data:{labels,datasets:[{label:'Середня ціна, $',data:values}]}});


// Мапа з простими маркерами міст (демо)
const map = L.map('map',{scrollWheelZoom:false}).setView([49.0, 31.0], 6);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19}).addTo(map);
const cities = { 'Київ':[50.45,30.52], 'Львів':[49.84,24.03], 'Харків':[49.99,36.23] };
CARS.forEach(c=>{
const coord = cities[c.city];
if(coord) L.marker(coord).addTo(map).bindPopup(`${c.make} ${c.model} ${c.year} – $${c.price_usd}`);
});
})();