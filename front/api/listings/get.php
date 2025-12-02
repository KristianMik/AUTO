<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

require_once __DIR__ . '/../_bootstrap.php';

set_error_handler(function($no,$str,$file,$line){ throw new ErrorException($str, 0, $no, $file, $line); });
set_exception_handler(function($e){
  http_response_code(500);
  echo json_encode(['error'=>$e->getMessage()], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
  exit;
});

$pdo = db();

// id має пріоритет над slug
$id   = isset($_GET['id'])   ? (int)$_GET['id'] : 0;
$slug = isset($_GET['slug']) ? trim((string)$_GET['slug']) : '';

if ($id <= 0 && $slug === '') {
  http_response_code(400);
  echo json_encode(['error'=>'Потрібен id або slug'], JSON_UNESCAPED_UNICODE);
  exit;
}

// Абсолютний URL (враховує підкаталог застосунку, працює за проксі)
function abs_url(string $u): string {
  $u = trim($u);
  if ($u === '') return $u;
  if (preg_match('~^https?://~i', $u)) return $u;

  // база застосунку (без /api)
  $appBase = rtrim(dirname(dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/'))), '/'); // "/practic" або ""
  if ($appBase === '/' || $appBase === '\\') $appBase = '';

  if ($u[0] !== '/') $u = '/'.$u;
  if ($appBase && strpos($u, $appBase.'/') !== 0) {
    $u = $appBase . $u;
  }

  $proto = $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? (
             (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http'
           );
  $host  = $_SERVER['HTTP_HOST'] ?? 'localhost';
  return $proto.'://'.$host.$u;
}

// --- сам лістинг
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
  echo json_encode(['error'=>'Оголошення не знайдено'], JSON_UNESCAPED_UNICODE);
  exit;
}

// --- фото
$imgs = $pdo->prepare("SELECT url FROM listing_images WHERE listing_id = ? ORDER BY sort_order ASC, id ASC");
$imgs->execute([(int)$row['id']]);
$images = array_map(fn($r)=> (string)$r['url'], $imgs->fetchAll(PDO::FETCH_ASSOC));

// додати обкладинку першим (і прибрати дубль)
if (!empty($row['image'])) {
  $cover = (string)$row['image'];
  $images = array_values(array_unique(array_merge([$cover], $images)));
}

// перетворити в абсолютні URL
$images = array_map('abs_url', $images);
if (!empty($row['image'])) $row['image'] = abs_url((string)$row['image']);

// features_json -> features[]
$features = [];
if (!empty($row['features_json'])) {
  $tmp = json_decode((string)$row['features_json'], true);
  if (is_array($tmp)) $features = $tmp;
}

// привести bool-поля до 0/1
$bools = ['vin_public','customs_cleared','first_reg_ua','service_book','price_negotiable','trade_in_possible','financing_possible'];
foreach ($bools as $b) {
  if (array_key_exists($b, $row)) $row[$b] = (int)$row[$b];
}

$item = $row;
$item['features'] = $features;
$item['images']   = $images;

echo json_encode(['ok'=>true,'item'=>$item], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
