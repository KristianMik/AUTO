<?php
// front/api/listings/nearest.php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

require_once __DIR__ . '/../_bootstrap.php';

set_error_handler(function($no, $str, $file, $line) {
  throw new ErrorException($str, 0, $no, $file, $line);
});
set_exception_handler(function(Throwable $e) {
  http_response_code(500);
  echo json_encode([
    'ok'    => false,
    'error' => $e->getMessage(),
  ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
});

$pdo = db();

// ---- поточний користувач ----
$u = function_exists('current_user') ? current_user() : null;
if (!$u && !empty($_SESSION['user_id'])) {
  $u = ['id' => (int)$_SESSION['user_id']];
}
if (!$u || empty($u['id'])) {
  http_response_code(401);
  echo json_encode([
    'ok'    => false,
    'error' => 'Потрібна авторизація',
  ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
$uid = (int)$u['id'];

// ---- карта міст -> координати (можеш доповнювати за потреби) ----
$cityCoords = [
  'Київ'             => [50.450001, 30.523333],
  'Вінниця'          => [49.2331, 28.4682],
  'Дніпро'           => [48.4670, 35.0410],
  'Донецьк'          => [48.0028, 37.8053],
  'Житомир'          => [50.2547, 28.6587],
  'Запоріжжя'        => [47.8388, 35.1396],
  'Івано-Франківськ' => [48.9226, 24.7111],
  'Кропивницький'    => [48.5079, 32.2623],
  'Луганськ'         => [48.5740, 39.3078],
  'Львів'            => [49.842957, 24.031111],
  'Миколаїв'         => [46.9750, 31.9946],
  'Одеса'            => [46.482526, 30.7233095],
  'Полтава'          => [49.5883, 34.5514],
  'Рівне'            => [50.6199, 26.2516],
  'Суми'             => [50.9077, 34.7981],
  'Тернопіль'        => [49.5535, 25.5948],
  'Ужгород'          => [48.6210, 22.2879],
  'Харків'           => [49.9935, 36.2304],
  'Херсон'           => [46.6354, 32.6169],
  'Хмельницький'     => [49.4229, 26.9871],
  'Черкаси'          => [49.4444, 32.0598],
  'Чернівці'         => [48.2915, 25.9403],
  'Чернігів'         => [51.5055, 31.2849],
  'Луцьк'            => [50.7472, 25.3254],
  // можеш додати всі міста з select у кабінеті
];

// ---- координати користувача ----
// 1) спочатку пробуємо GET ?lat=...&lng=... (якщо колись захочеш юзати геолокацію браузера)
// 2) якщо їх немає – беремо city з users.city і мапимо через $cityCoords

$ulat = null;
$ulng = null;

// 1) з GET (опційно)
if (isset($_GET['lat'], $_GET['lng'])) {
  $tmpLat = (float)$_GET['lat'];
  $tmpLng = (float)$_GET['lng'];
  if ($tmpLat >= -90 && $tmpLat <= 90 && $tmpLng >= -180 && $tmpLng <= 180) {
    $ulat = $tmpLat;
    $ulng = $tmpLng;
  }
}

// 2) з профілю (місто)
if ($ulat === null || $ulng === null) {
  $stmt = $pdo->prepare("SELECT city FROM users WHERE id = ? LIMIT 1");
  $stmt->execute([$uid]);
  $profile = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;

  $city = $profile && !empty($profile['city']) ? trim((string)$profile['city']) : '';

  if ($city !== '' && isset($cityCoords[$city])) {
    [$ulat, $ulng] = $cityCoords[$city];
  }
}

if ($ulat === null || $ulng === null) {
  http_response_code(400);
  echo json_encode([
    'ok'    => false,
    'error' => 'У вашому профілі не вказано місто або воно поки не підтримується. Оберіть місто в кабінеті.',
  ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

// ---- ліміт результатів ----
$limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 10;
if ($limit < 1)  $limit = 1;
if ($limit > 50) $limit = 50;

// скільки оголошень беремо з БД для підрахунку (джерельний набір)
$sourceLimit = max($limit * 8, 80);   // чим більше, тим точніше, але повільніше
if ($sourceLimit > 500) {
  $sourceLimit = 500;
}

// ---- тягнемо оголошення, у яких є місто ----
$stmt = $pdo->prepare("
  SELECT
    id,
    title,
    make,
    model,
    year,
    price_usd,
    city,
    region,
    image,
    mileage_km
  FROM listings
  WHERE city IS NOT NULL AND city <> ''
  LIMIT :lim
");
$stmt->bindValue(':lim', $sourceLimit, PDO::PARAM_INT);
$stmt->execute();

$rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

// ---- рахунок відстаней у PHP ----
$results = [];

foreach ($rows as $row) {
  $cityName = trim((string)$row['city']);
  if ($cityName === '' || !isset($cityCoords[$cityName])) {
    // якщо місто не у словнику – пропускаємо
    continue;
  }

  [$lat, $lng] = $cityCoords[$cityName];

  $distKm = haversineDistanceKm($ulat, $ulng, $lat, $lng);

  $row['lat']         = $lat;
  $row['lng']         = $lng;
  $row['distance_km'] = $distKm;

  $results[] = $row;
}

// сортуємо за відстанню
usort($results, function(array $a, array $b) {
  $da = $a['distance_km'] ?? 0;
  $db = $b['distance_km'] ?? 0;
  if ($da == $db) return 0;
  return ($da < $db) ? -1 : 1;
});

// топ N
$items = array_slice($results, 0, $limit);

echo json_encode([
  'ok'            => true,
  'user_location' => ['lat' => $ulat, 'lng' => $ulng],
  'items'         => $items,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);


// ====== Haversine ======
function haversineDistanceKm(float $lat1, float $lon1, float $lat2, float $lon2): float
{
  $R = 6371.0; // радіус Землі, км

  $dLat = deg2rad($lat2 - $lat1);
  $dLon = deg2rad($lon2 - $lon1);

  $a = sin($dLat / 2) ** 2
     + cos(deg2rad($lat1)) * cos(deg2rad($lat2))
     * sin($dLon / 2) ** 2;

  $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

  return $R * $c;
}
