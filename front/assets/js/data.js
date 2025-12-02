export const CARS = [
{
id: 1, source: 'demo', source_url: '#',
make: 'Volkswagen', model: 'Golf', year: 2015,
price_usd: 8500, mileage: 180000, fuel: 'diesel', transmission: 'manual',
city: 'Львів', region: 'Львів',
images: ['https://images.unsplash.com/photo-1549924231-f129b911e442?w=1200&q=80&auto=format'],
description: 'Доглянуте авто, перший власник.',
market_deviation: -3.5,
scores: { city: 9, highway: 8, badroads: 5, young: 8 }
},
{
id: 2, source: 'demo', source_url: '#',
make: 'Toyota', model: 'Camry', year: 2014,
price_usd: 11000, mileage: 160000, fuel: 'petrol', transmission: 'automatic',
city: 'Київ', region: 'Київ',
images: ['https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1200&q=80&auto=format'],
description: 'Без ДТП, хороша комплектація.',
market_deviation: 2.1,
scores: { city: 8, highway: 9, badroads: 6, young: 7 }
},
{
id: 3, source: 'demo', source_url: '#',
make: 'Skoda', model: 'Octavia', year: 2017,
price_usd: 9800, mileage: 140000, fuel: 'diesel', transmission: 'manual',
city: 'Харків', region: 'Харків',
images: ['https://images.unsplash.com/photo-1589298937943-997f5891d4a4?w=1200&q=80&auto=format'],
description: 'Економна, нова гума.',
market_deviation: -6.2,
scores: { city: 8, highway: 8, badroads: 6, young: 9 }
}
];


export const PRICE_HISTORY = {
'Volkswagen|Golf|2015': [8600, 8650, 8700, 8550, 8700, 8750],
'Toyota|Camry|2014': [10600, 10750, 10850, 10900, 11000, 10950],
'Skoda|Octavia|2017': [9900, 10050, 10000, 10100, 9950, 10050]
};