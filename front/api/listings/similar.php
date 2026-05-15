<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

require_once __DIR__ . '/../_bootstrap.php';

set_error_handler(function($no, $str, $file, $line){
  throw new ErrorException($str, 0, $no, $file, $line);
});

set_exception_handler(function($e){
  http_response_code(500);
  echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
});

$pdo = db();

$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 4;

if ($id <= 0) {
  http_response_code(400);
  echo json_encode(['error' => 'Потрібен id'], JSON_UNESCAPED_UNICODE);
  exit;
}

if ($limit < 1) $limit = 1;
if ($limit > 12) $limit = 12;

function abs_url(string $u): string {
  $u = trim($u);
  if ($u === '') return $u;
  if (preg_match('~^https?://~i', $u)) return $u;

  $appBase = rtrim(dirname(dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/'))), '/');
  if ($appBase === '/' || $appBase === '\\') $appBase = '';

  if ($u[0] !== '/') $u = '/'.$u;
  if ($appBase && strpos($u, $appBase.'/') !== 0) {
    $u = $appBase . $u;
  }

  $proto = $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? (
    (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http'
  );
  $host = $_SERVER['HTTP_HOST'] ?? 'localhost';

  return $proto . '://' . $host . $u;
}

$st = $pdo->prepare("
  SELECT id, make, model, year, price_usd, body, fuel
  FROM listings
  WHERE id = ?
  LIMIT 1
");
$st->execute([$id]);
$base = $st->fetch(PDO::FETCH_ASSOC);

if (!$base) {
  http_response_code(404);
  echo json_encode(['error' => 'Оголошення не знайдено'], JSON_UNESCAPED_UNICODE);
  exit;
}

$make  = trim((string)($base['make'] ?? ''));
$model = trim((string)($base['model'] ?? ''));
$year  = (int)($base['year'] ?? 0);
$price = (float)($base['price_usd'] ?? 0);
$body  = trim((string)($base['body'] ?? ''));
$fuel  = trim((string)($base['fuel'] ?? ''));

if ($make === '' || $model === '' || $year <= 0) {
  echo json_encode(['ok' => true, 'items' => []], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

$yearMin = $year - 2;
$yearMax = $year + 2;

$priceMin = $price > 0 ? (int)floor($price * 0.75) : 0;
$priceMax = $price > 0 ? (int)ceil($price * 1.25) : 0;

$sql = "
  SELECT id, title, make, model, year, mileage_km, price_usd, city, body, fuel, drive, transmission, image
  FROM listings
  WHERE id <> ?
    AND make = ?
    AND model = ?
    AND year BETWEEN ? AND ?
";

$params = [$id, $make, $model, $yearMin, $yearMax];

if ($price > 0) {
  $sql .= " AND price_usd BETWEEN ? AND ?";
  $params[] = $priceMin;
  $params[] = $priceMax;
}

if ($body !== '') {
  $sql .= " AND (body = ? OR body IS NULL OR body = '')";
  $params[] = $body;
}

if ($fuel !== '') {
  $sql .= " AND (fuel = ? OR fuel IS NULL OR fuel = '')";
  $params[] = $fuel;
}

$sql .= "
  ORDER BY
    ABS(year - ?) ASC,
    ABS(price_usd - ?) ASC,
    id DESC
  LIMIT $limit
";

$params[] = $year;
$params[] = $price;

$st2 = $pdo->prepare($sql);
$st2->execute($params);
$items = $st2->fetchAll(PDO::FETCH_ASSOC);

foreach ($items as &$item) {
  if (!empty($item['image'])) {
    $item['image'] = abs_url((string)$item['image']);
  }
}
unset($item);

echo json_encode([
  'ok' => true,
  'items' => $items
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);