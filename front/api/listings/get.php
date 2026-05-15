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

$id   = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$slug = isset($_GET['slug']) ? trim((string)$_GET['slug']) : '';

if ($id <= 0 && $slug === '') {
  http_response_code(400);
  echo json_encode(['error' => 'Потрібен id або slug'], JSON_UNESCAPED_UNICODE);
  exit;
}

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

function calc_value_score(PDO $pdo, array $item): ?array {
  $id    = (int)($item['id'] ?? 0);
  $make  = trim((string)($item['make'] ?? ''));
  $model = trim((string)($item['model'] ?? ''));
  $year  = isset($item['year']) ? (int)$item['year'] : 0;
  $price = isset($item['price_usd']) ? (float)$item['price_usd'] : 0.0;

  if ($make === '' || $model === '' || $year <= 0 || $price <= 0) {
    return null;
  }

  $yearMin = $year - 2;
  $yearMax = $year + 2;

  $sql = "
    SELECT price_usd
    FROM listings
    WHERE id <> ?
      AND make = ?
      AND model = ?
      AND year BETWEEN ? AND ?
      AND price_usd IS NOT NULL
      AND price_usd > 0
    ORDER BY id DESC
    LIMIT 30
  ";

  $st = $pdo->prepare($sql);
  $st->execute([$id, $make, $model, $yearMin, $yearMax]);
  $prices = array_map('floatval', $st->fetchAll(PDO::FETCH_COLUMN));

  if (count($prices) < 2) {
    return [
      'status'        => 'info',
      'label'         => 'Недостатньо даних',
      'avg_price_usd' => (int)round($price),
      'diff_pct'      => 0,
      'sample_count'  => count($prices),
      'note'          => 'Поки що недостатньо схожих оголошень для точної оцінки'
    ];
  }

  $avg = array_sum($prices) / count($prices);
  if ($avg <= 0) {
    return null;
  }

  $diffPct = (($price - $avg) / $avg) * 100;

  $status = 'market';
  $label  = 'Ринкова ціна';
  $note   = 'Ціна близька до середньої по схожих авто';

  if ($diffPct <= -7) {
    $status = 'good';
    $label  = 'Вигідно';
    $note   = 'Ціна нижча за середню по ринку';
  } elseif ($diffPct >= 7) {
    $status = 'expensive';
    $label  = 'Дорого';
    $note   = 'Ціна вища за середню по ринку';
  }

  return [
    'status'        => $status,
    'label'         => $label,
    'avg_price_usd' => (int)round($avg),
    'diff_pct'      => (int)round($diffPct),
    'sample_count'  => count($prices),
    'note'          => $note,
  ];
}

if ($id > 0) {
  $stmt = $pdo->prepare("SELECT * FROM listings WHERE id = ? LIMIT 1");
  $stmt->execute([$id]);
} else {
  $stmt = $pdo->prepare("SELECT * FROM listings WHERE slug = ? LIMIT 1");
  $stmt->execute([$slug]);
}

$row = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$row) {
  http_response_code(404);
  echo json_encode(['error' => 'Оголошення не знайдено'], JSON_UNESCAPED_UNICODE);
  exit;
}

$imgs = $pdo->prepare("
  SELECT url
  FROM listing_images
  WHERE listing_id = ?
  ORDER BY sort_order ASC, id ASC
");
$imgs->execute([(int)$row['id']]);

$images = array_map(
  fn($r) => (string)$r['url'],
  $imgs->fetchAll(PDO::FETCH_ASSOC)
);

if (!empty($row['image'])) {
  $cover = (string)$row['image'];
  $images = array_values(array_unique(array_merge([$cover], $images)));
}

$images = array_map('abs_url', $images);

if (!empty($row['image'])) {
  $row['image'] = abs_url((string)$row['image']);
}

$features = [];
if (!empty($row['features_json'])) {
  $tmp = json_decode((string)$row['features_json'], true);
  if (is_array($tmp)) $features = $tmp;
}

$bools = [
  'vin_public',
  'customs_cleared',
  'first_reg_ua',
  'service_book',
  'price_negotiable',
  'trade_in_possible',
  'financing_possible'
];

foreach ($bools as $b) {
  if (array_key_exists($b, $row)) {
    $row[$b] = (int)$row[$b];
  }
}

$item = $row;
$item['features'] = $features;
$item['images'] = $images;
$item['value_score'] = calc_value_score($pdo, $item);

echo json_encode(
  ['ok' => true, 'item' => $item],
  JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
);