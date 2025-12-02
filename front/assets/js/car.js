import {CARS, PRICE_HISTORY} from './data.js';
import {$, fmt} from './app.js';


(function(){
const p = new URLSearchParams(location.search);
const id = +(p.get('id')||0);
const car = CARS.find(x=>x.id===id);
if(!car){ $('.container').innerHTML = '<div class="section">Авто не знайдено</div>'; return; }


// заголовки
$('#title').textContent = `${car.make} ${car.model} ${car.year} – ${fmt(car.price_usd)} $`;
$('#desc').textContent = car.description||'';
$('#city').textContent = car.city||'';
$('#fuel').textContent = car.fuel||'';
$('#trans').textContent = car.transmission||'';
$('#mileage').textContent = car.mileage? fmt(car.mileage)+' км':'—';


const img = car.images?.[0] || 'https://via.placeholder.com/800x500?text=No+Image';
$('#hero').setAttribute('src', img);


const dev = car.market_deviation||0;
const devCls = dev < -5 ? 'good' : dev > 5 ? 'warn' : 'info';
$('#market').classList.add(devCls);
$('#market').textContent = `Ринок: ${dev>0?'+':''}${dev}%`;


// графік ціни
const key = `${car.make}|${car.model}|${car.year}`;
const series = PRICE_HISTORY[key] || [];
if(series.length){
new Chart($('#priceChart'),{
type:'line',
data:{
labels:['Бер','Кві','Тра','Чер','Лип','Сер'],
datasets:[{label:'Середня ціна, $', data: series}]
},
options:{plugins:{legend:{display:true}}, scales:{y:{beginAtZero:false}}}
});
}
})();